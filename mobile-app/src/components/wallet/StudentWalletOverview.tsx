import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useAccount, useProvider } from '@reown/appkit-react-native';
import { BrowserProvider, Contract, formatEther, formatUnits, isAddress, ZeroAddress } from 'ethers';
import { ExternalLink, History, RefreshCw, WalletCards } from 'lucide-react-native';
import { studentContractsApi, type AgreementSummary } from '../../api/studentContracts';
import { useAuth } from '../../auth/AuthProvider';
import { ERC20_ABI } from '../../contracts/escrow';
import { base } from '../../theme/tokens';
import { formatUsdc } from '../../contracts/contractPresentation';
import { eip155ChainReference, sameWalletAddress, walletErrorMessage } from '../../wallet/identity';
import { EVM_NAMESPACE, SEPOLIA_CHAIN_ID } from '../../wallet/operationGuard';
import { buildStudentWalletLedger, studentWalletTotals, type WalletLedgerKind } from '../../wallet/walletLedger';

type Filter = 'ALL' | WalletLedgerKind;
const USDC_ADDRESS = process.env.EXPO_PUBLIC_USDC_CONTRACT_ADDRESS?.trim() || '';
const filters: Array<{ key: Filter; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'FUND', label: 'Ký quỹ' },
  { key: 'SETTLEMENT', label: 'Quyết toán' },
  { key: 'REFUND', label: 'Hoàn tiền' },
  { key: 'OTHER', label: 'Khác' },
];

export function StudentWalletOverview() {
  const { user } = useAuth();
  const { address, chainId, isConnected, namespace } = useAccount();
  const { provider, providerType } = useProvider();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [limit, setLimit] = useState(20);
  const [balances, setBalances] = useState<{ eth: string; usdc: string } | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [refreshingBalances, setRefreshingBalances] = useState(false);
  const numericChainId = chainId == null ? null : Number(String(chainId).split(':').at(-1));
  const connectedAddress = isConnected && address ? address : null;
  const addressMatchesProfile = sameWalletAddress(connectedAddress, user?.walletAddress);

  const financials = useQuery({
    queryKey: ['studentWalletFinancials', user?.id],
    enabled: user?.activeRole === 'STUDENT',
    refetchInterval: 30_000,
    queryFn: async () => {
      const agreements: AgreementSummary[] = [];
      for (let pageNumber = 0; ; pageNumber += 1) {
        const page = await studentContractsApi.list(pageNumber, 100);
        agreements.push(...(page.content || []));
        if (page.last || pageNumber + 1 >= page.totalPages) break;
      }
      const [data, terminationCases] = await Promise.all([
        Promise.all(agreements.map(async agreement => {
          const [transactions, settlements] = await Promise.all([
            studentContractsApi.transactions(agreement.id),
            studentContractsApi.settlements(agreement.id),
          ]);
          return { agreement, transactions, settlements };
        })),
        studentContractsApi.terminationRefunds(),
      ]);
      return { data, terminationCases };
    },
  });

  const ledger = useMemo(() => financials.data
    ? buildStudentWalletLedger(financials.data.data, financials.data.terminationCases)
    : [], [financials.data]);
  const totals = useMemo(() => financials.data
    ? studentWalletTotals(financials.data.data, ledger)
    : { deposited: 0, locked: 0, released: 0, refunded: 0 }, [financials.data, ledger]);
  const filtered = useMemo(() => ledger.filter(item => filter === 'ALL' || item.kind === filter), [filter, ledger]);
  const visible = filtered.slice(0, limit);

  const loadBalances = useCallback(async () => {
    setBalances(null);
    setBalanceError(null);
    if (!connectedAddress) return;
    if (namespace !== EVM_NAMESPACE || providerType !== EVM_NAMESPACE || !provider) {
      setBalanceError('Phiên MetaMask EVM chưa sẵn sàng. Hãy ngắt và kết nối lại ví.');
      return;
    }
    if (numericChainId !== SEPOLIA_CHAIN_ID) {
      setBalanceError(`Hãy chuyển MetaMask sang Sepolia (chain ${SEPOLIA_CHAIN_ID}) để đọc đúng ETH và USDC.`);
      return;
    }
    if (!isAddress(USDC_ADDRESS) || USDC_ADDRESS === ZeroAddress) {
      setBalanceError('Ứng dụng chưa cấu hình địa chỉ USDC Sepolia nên không thể hiển thị số dư an toàn.');
      return;
    }
    setRefreshingBalances(true);
    try {
      const caipChain = eip155ChainReference(SEPOLIA_CHAIN_ID);
      const browserProvider = new BrowserProvider({
        request: ({ method, params }: { method: string; params?: unknown[] | Record<string, unknown> }) => provider.request({ method, params }, caipChain),
      });
      const token = new Contract(USDC_ADDRESS, ERC20_ABI, browserProvider);
      const [eth, usdc] = await Promise.all([
        browserProvider.getBalance(connectedAddress),
        token.balanceOf(connectedAddress) as Promise<bigint>,
      ]);
      setBalances({ eth: formatEther(eth), usdc: formatUnits(usdc, 6) });
    } catch (cause) {
      setBalanceError(walletErrorMessage(cause));
    } finally {
      setRefreshingBalances(false);
    }
  }, [connectedAddress, namespace, numericChainId, provider, providerType]);

  useEffect(() => { void loadBalances(); }, [loadBalances]);
  useEffect(() => { setLimit(20); }, [filter]);

  if (user?.activeRole !== 'STUDENT') return null;

  async function refreshAll() {
    await Promise.all([financials.refetch(), loadBalances()]);
  }

  return <View style={styles.card}>
    <View style={styles.heading}><View style={styles.icon}><WalletCards size={21} color="#2463ae" /></View><View style={{ flex: 1 }}><Text style={styles.title}>Ví của tôi</Text><Text style={styles.caption}>Số dư đọc trực tiếp từ MetaMask/Sepolia; hợp đồng và lịch sử giao dịch đọc từ Contract Service và DB EduConnect.</Text></View><Pressable accessibilityLabel="Làm mới ví" onPress={() => void refreshAll()} style={styles.refresh}><RefreshCw size={17} color="#2463ae" /></Pressable></View>

    <View style={styles.balanceGrid}>
      <Balance label="Sepolia ETH · phí gas" value={balances ? trimBalance(balances.eth, 6) : '—'} />
      <Balance label="USDC · tài sản thanh toán" value={balances ? trimBalance(balances.usdc, 6) : '—'} />
    </View>
    {refreshingBalances ? <View style={styles.loadingRow}><ActivityIndicator color="#2463ae" /><Text style={styles.muted}>Đang đọc số dư hiện tại…</Text></View> : null}
    {connectedAddress ? <><Text selectable style={styles.walletAddress}>Ví đang đọc: {connectedAddress}</Text><Pressable onPress={() => void Linking.openURL(`https://sepolia.etherscan.io/address/${connectedAddress}`)} style={styles.addressLink}><Text style={styles.addressLinkText}>Xem ví trên Etherscan</Text><ExternalLink size={13} color="#2463ae" /></Pressable></> : <Text style={styles.warning}>Kết nối MetaMask ở phía trên để xem số dư hiện tại.</Text>}
    {connectedAddress && !addressMatchesProfile ? <Text style={styles.danger}>Ví đang chọn không trùng ví hồ sơ. Số dư phía trên thuộc ví đang chọn; mọi thao tác gửi yêu cầu, ký và thanh toán vẫn bị khóa.</Text> : null}
    {balanceError ? <Text style={styles.warning}>{balanceError}</Text> : null}

    <Text style={styles.section}>Tổng hợp escrow từ backend</Text>
    <View style={styles.summaryGrid}>
      <Summary label="Đã ký quỹ" value={totals.deposited} />
      <Summary label="Còn khóa" value={totals.locked} />
      <Summary label="Đã quyết toán" value={totals.released} />
      <Summary label="Đã hoàn" value={totals.refunded} />
    </View>

    <View style={styles.sectionRow}><View style={{ flex: 1 }}><Text style={styles.section}>Lịch sử giao dịch</Text><Text style={styles.small}>Chỉ trạng thái/event backend đã đối soát mới được trình bày là hoàn tất.</Text></View><History size={18} color={base.muted} /></View>
    <View style={styles.filters}>{filters.map(item => <Pressable key={item.key} onPress={() => setFilter(item.key)} style={[styles.filter, filter === item.key && styles.filterActive]}><Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text></Pressable>)}</View>
    {financials.isPending ? <View style={styles.loadingRow}><ActivityIndicator color="#2463ae" /><Text style={styles.muted}>Đang đồng bộ giao dịch…</Text></View> : null}
    {financials.isError ? <View style={styles.errorBox}><Text style={styles.danger}>Không thể tải đầy đủ lịch sử từ backend. EduConnect không hiển thị dữ liệu một phần để tránh gây hiểu nhầm.</Text><Text style={styles.small}>{financials.error instanceof Error ? financials.error.message : 'Vui lòng thử lại.'}</Text></View> : null}
    {!financials.isPending && !financials.isError && !visible.length ? <Text style={styles.empty}>Chưa có giao dịch trong nhóm này.</Text> : null}
    {visible.map(item => <View key={item.id} style={styles.ledgerItem}>
      <View style={styles.ledgerTop}><View style={{ flex: 1 }}><Text style={styles.ledgerTitle}>{item.title}</Text><Text style={styles.small}>{item.className}</Text></View>{item.amountUsdc != null ? <Text style={[styles.amount, item.direction === 'IN' ? styles.incoming : item.direction === 'OUT' ? styles.outgoing : null]}>{item.direction === 'IN' ? '+' : item.direction === 'OUT' ? '−' : ''}{formatUsdc(item.amountUsdc)}</Text> : null}</View>
      <View style={styles.metaRow}><Text style={styles.status}>{statusLabel(item.status)}</Text><Text style={styles.small}>{formatDateTime(item.createdAt)}</Text></View>
      {item.detail ? <Text style={styles.detail}>{item.detail}</Text> : null}
      {item.transactionHash ? <Pressable onPress={() => void Linking.openURL(`https://sepolia.etherscan.io/tx/${item.transactionHash}`)} style={styles.txLink}><Text numberOfLines={1} style={styles.txHash}>{shortHash(item.transactionHash)}</Text><ExternalLink size={14} color="#2463ae" /></Pressable> : <Text style={styles.noHash}>Chưa có transaction hash đã xác nhận</Text>}
    </View>)}
    {visible.length < filtered.length ? <Pressable onPress={() => setLimit(current => current + 20)} style={styles.more}><Text style={styles.moreText}>Xem thêm {Math.min(20, filtered.length - visible.length)} giao dịch</Text></Pressable> : null}
  </View>;
}

function Balance({ label, value }: { label: string; value: string }) { return <View style={styles.balance}><Text style={styles.balanceLabel}>{label}</Text><Text selectable style={styles.balanceValue}>{value}</Text></View>; }
function Summary({ label, value }: { label: string; value: number }) { return <View style={styles.summary}><Text style={styles.small}>{label}</Text><Text style={styles.summaryValue}>{formatUsdc(value)}</Text></View>; }
function trimBalance(value: string, decimals: number) { const number = Number(value); return Number.isFinite(number) ? number.toLocaleString('vi-VN', { maximumFractionDigits: decimals }) : value; }
function shortHash(value: string) { return value.length > 18 ? `${value.slice(0, 10)}…${value.slice(-8)}` : value; }
function formatDateTime(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN'); }
function statusLabel(status: string) {
  const labels: Record<string, string> = { CONFIRMED: 'Đã xác nhận', SETTLED: 'Đã quyết toán', REFUNDED: 'Đã hoàn tiền', COMPLETED: 'Hoàn tất', PROPOSED: 'Chờ 24 giờ', FINALIZE_PENDING: 'Đang giải ngân', DISPUTED: 'Đang khiếu nại', DISPUTE_OPENING: 'Đang mở khiếu nại', FAILED: 'Thất bại', FAILED_RETRYABLE: 'Đang thử lại', SUBMITTED: 'Đã gửi lên chain', CREATED: 'Đang chuẩn bị' };
  return labels[status] || status;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 17, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 }, icon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#e8f1fb', alignItems: 'center', justifyContent: 'center' }, title: { color: base.ink, fontSize: 17, fontWeight: '900' }, caption: { color: base.muted, fontSize: 11, lineHeight: 17, marginTop: 3 }, refresh: { padding: 9, borderRadius: 8, backgroundColor: '#e8f1fb' },
  balanceGrid: { flexDirection: 'row', gap: 9 }, balance: { flex: 1, minHeight: 82, borderRadius: 9, backgroundColor: '#eff6ff', padding: 12, justifyContent: 'space-between' }, balanceLabel: { color: '#50657f', fontSize: 10, lineHeight: 15 }, balanceValue: { color: '#174f8c', fontSize: 18, fontWeight: '900' },
  walletAddress: { color: base.muted, fontFamily: 'monospace', fontSize: 10, lineHeight: 16 }, addressLink: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' }, addressLinkText: { color: '#2463ae', fontSize: 10, fontWeight: '800' }, warning: { color: '#8b5a15', backgroundColor: '#fff6e6', borderRadius: 7, padding: 9, fontSize: 11, lineHeight: 17 }, danger: { color: base.danger, fontSize: 11, lineHeight: 17 }, muted: { color: base.muted, fontSize: 11 },
  section: { color: base.ink, fontSize: 14, fontWeight: '900', marginTop: 3 }, sectionRow: { flexDirection: 'row', gap: 8, alignItems: 'center', borderTopWidth: 1, borderTopColor: base.line, paddingTop: 12 }, summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, summary: { width: '48%', flexGrow: 1, borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 10 }, summaryValue: { color: base.ink, fontWeight: '900', marginTop: 4 }, small: { color: base.muted, fontSize: 10, lineHeight: 15 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, filter: { borderWidth: 1, borderColor: base.line, borderRadius: 15, paddingHorizontal: 9, paddingVertical: 6 }, filterActive: { backgroundColor: '#2463ae', borderColor: '#2463ae' }, filterText: { color: base.muted, fontSize: 10, fontWeight: '800' }, filterTextActive: { color: '#fff' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }, errorBox: { backgroundColor: '#fff0f2', borderRadius: 8, padding: 10, gap: 4 }, empty: { color: base.muted, textAlign: 'center', padding: 15 }, ledgerItem: { borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 11, gap: 7 }, ledgerTop: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' }, ledgerTitle: { color: base.ink, fontSize: 12, lineHeight: 17, fontWeight: '900' }, amount: { color: base.ink, fontSize: 12, fontWeight: '900' }, incoming: { color: base.success }, outgoing: { color: base.danger }, metaRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, status: { color: '#2463ae', fontSize: 10, fontWeight: '900' }, detail: { color: base.muted, fontSize: 10, lineHeight: 16 }, txLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#e8f1fb', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 6 }, txHash: { color: '#2463ae', fontFamily: 'monospace', fontSize: 10, maxWidth: 220 }, noHash: { color: base.muted, fontSize: 9, fontStyle: 'italic' }, more: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#9bbde4', borderRadius: 8 }, moreText: { color: '#2463ae', fontSize: 11, fontWeight: '900' },
});
