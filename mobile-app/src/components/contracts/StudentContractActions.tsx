import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAccount, useProvider } from '@reown/appkit-react-native';
import { BrowserProvider, Contract, formatEther, formatUnits, isAddress, parseUnits, ZeroAddress } from 'ethers';
import { CheckCircle2, FileSignature, RefreshCw, ShieldAlert, WalletCards } from 'lucide-react-native';
import type { AgreementDetail, ContractDocumentView } from '../../api/studentContracts';
import { studentContractsApi } from '../../api/studentContracts';
import { base } from '../../theme/tokens';
import { buildStudentAgreementTypedData } from '../../contracts/eip712';
import { assertExpectedFundTransaction, ERC20_ABI, ESCROW_ABI, formatEscrowBytes32Id } from '../../contracts/escrow';
import { eip155ChainReference, sameWalletAddress, walletErrorMessage } from '../../wallet/identity';
import type { WalletOperationGate } from '../../wallet/operationGuard';
import { EVM_NAMESPACE } from '../../wallet/operationGuard';
import { pendingOperationStore } from '../../wallet/pendingOperation';

type BusyAction = 'balances' | 'sign' | 'approve' | 'fund' | null;

export function StudentContractActions({
  userId, detail, document, walletGate, onChanged,
}: {
  userId: number;
  detail: AgreementDetail;
  document?: ContractDocumentView;
  walletGate: WalletOperationGate;
  onChanged(): Promise<unknown>;
}) {
  const agreement = detail.summary;
  const { address, chainId, namespace } = useAccount();
  const { provider, providerType } = useProvider();
  const [busy, setBusy] = useState<BusyAction>(null);
  const transactionInFlight = useRef(false);
  const [balances, setBalances] = useState<{ usdc: bigint; allowance: bigint; gas: bigint } | null>(null);
  const [pendingApprovalHash, setPendingApprovalHash] = useState<string | null>(null);
  const [pendingFundingHash, setPendingFundingHash] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const requiredChainId = Number(agreement.chainId);
  const escrowAddress = document?.platform.escrowContractAddress || agreement.escrowContractAddress || '';
  const tokenAddress = document?.platform.tokenAddress || '';
  const tokenDecimals = Number(document?.financialTerms.tokenDecimals ?? 6);
  const amountUnits = useMemo(() => {
    try { return document ? parseUnits(document.financialTerms.totalAmountUsdc, tokenDecimals) : null; }
    catch { return null; }
  }, [document, tokenDecimals]);

  const snapshotError = useMemo(() => {
    if (!document) return 'Chưa tải được snapshot hợp đồng nên chưa thể ký hoặc thanh toán.';
    if (document.agreementId !== agreement.id) return 'Mã snapshot không khớp hợp đồng.';
    if (!sameWalletAddress(document.student.walletAddress, agreement.studentWallet)) return 'Ví học viên trong snapshot không khớp hợp đồng.';
    if (!sameWalletAddress(document.tutor.walletAddress, agreement.tutorWallet)) return 'Ví gia sư trong snapshot không khớp hợp đồng.';
    if (Number(document.platform.chainId) !== requiredChainId) return 'Chain ID trong snapshot không khớp hợp đồng.';
    if (!sameWalletAddress(document.platform.escrowContractAddress, agreement.escrowContractAddress)) return 'Địa chỉ Escrow trong snapshot không khớp hợp đồng.';
    if (document.termsHash.toLowerCase() !== detail.termsHash.toLowerCase()) return 'Terms hash trong snapshot không khớp hợp đồng.';
    if ((document.onchainAgreementId || null) !== (agreement.onchainAgreementId || null)) return 'Mã hợp đồng on-chain trong snapshot không khớp hợp đồng.';
    if (agreement.status === 'PENDING_STUDENT_ACCEPTANCE' && document.tutorSignature?.signed !== true) return 'Chưa có bằng chứng chữ ký của gia sư trong snapshot hợp đồng.';
    if (document.financialTerms.tokenSymbol !== 'USDC' || tokenDecimals !== 6) return 'Hợp đồng không sử dụng USDC 6 decimals theo cấu hình được hỗ trợ.';
    if (!isAddress(escrowAddress) || escrowAddress === ZeroAddress) return 'Hợp đồng chưa có địa chỉ Escrow hợp lệ.';
    if (!isAddress(tokenAddress) || tokenAddress === ZeroAddress) return 'Hợp đồng chưa có địa chỉ token thanh toán hợp lệ.';
    if (!amountUnits || amountUnits <= 0n) return 'Số tiền thanh toán trong snapshot không hợp lệ.';
    if (agreement.legacyUnreconciled) return 'Hợp đồng legacy chưa đối soát không được phép giao dịch trên Mobile.';
    return null;
  }, [agreement, amountUnits, detail.termsHash, document, escrowAddress, requiredChainId, tokenAddress]);

  const makeEthersProvider = useCallback(() => {
    if (!provider || providerType !== EVM_NAMESPACE || namespace !== EVM_NAMESPACE) throw new Error('Phiên MetaMask EVM chưa sẵn sàng.');
    const caipChain = eip155ChainReference(requiredChainId);
    return new BrowserProvider({
      request: ({ method, params }: { method: string; params?: unknown[] | Record<string, unknown> }) => provider.request({ method, params }, caipChain),
    });
  }, [namespace, provider, providerType, requiredChainId]);

  const loadBalances = useCallback(async () => {
    if (agreement.status !== 'WAITING_PAYMENT' || !walletGate.ready || snapshotError || !address || !amountUnits) return;
    setBusy(current => current || 'balances');
    try {
      const browserProvider = makeEthersProvider();
      const token = new Contract(tokenAddress, ERC20_ABI, browserProvider);
      const [usdc, allowance, gas] = await Promise.all([
        token.balanceOf(address) as Promise<bigint>,
        token.allowance(address, escrowAddress) as Promise<bigint>,
        browserProvider.getBalance(address),
      ]);
      setBalances({ usdc, allowance, gas });
      if (allowance >= amountUnits) {
        await pendingOperationStore.clearOperation(userId, agreement.id, 'APPROVE_USDC');
        setPendingApprovalHash(null);
      }
      setMessage(null);
    } catch (cause) {
      setMessage({ tone: 'error', text: walletErrorMessage(cause) });
    } finally { setBusy(current => current === 'balances' ? null : current); }
  }, [address, agreement.id, agreement.status, amountUnits, escrowAddress, makeEthersProvider, snapshotError, tokenAddress, userId, walletGate.ready]);

  const recoverPendingApproval = useCallback(async () => {
    if (!walletGate.ready || snapshotError || agreement.status !== 'WAITING_PAYMENT') return;
    try {
      const pending = (await pendingOperationStore.list(userId)).find(item => item.agreementId === agreement.id && item.operation === 'APPROVE_USDC' && item.transactionHash);
      if (!pending?.transactionHash) { setPendingApprovalHash(null); return; }
      setPendingApprovalHash(pending.transactionHash);
      const receipt = await makeEthersProvider().getTransactionReceipt(pending.transactionHash);
      if (!receipt) {
        setMessage({ tone: 'info', text: 'Giao dịch Approve USDC đang chờ xác nhận. Không gửi lại giao dịch.' });
        return;
      }
      await pendingOperationStore.clearOperation(userId, agreement.id, 'APPROVE_USDC');
      setPendingApprovalHash(null);
      if (receipt.status !== 1) {
        setMessage({ tone: 'error', text: 'Giao dịch Approve USDC trước đã thất bại. Bạn có thể kiểm tra và thử lại.' });
        return;
      }
      await loadBalances();
    } catch (cause) {
      setMessage({ tone: 'error', text: `Chưa thể kiểm tra giao dịch Approve đang chờ: ${walletErrorMessage(cause)}` });
    }
  }, [agreement.id, agreement.status, loadBalances, makeEthersProvider, snapshotError, userId, walletGate.ready]);

  const recoverPendingFunding = useCallback(async () => {
    if (!walletGate.ready || snapshotError || !['WAITING_PAYMENT', 'PAYMENT_CONFIRMING'].includes(agreement.status)) return;
    try {
      const pending = (await pendingOperationStore.list(userId)).find(item => item.agreementId === agreement.id && item.operation === 'FUND_AGREEMENT' && item.transactionHash);
      if (!pending?.transactionHash) { setPendingFundingHash(null); return; }
      setPendingFundingHash(pending.transactionHash);
      const receipt = await makeEthersProvider().getTransactionReceipt(pending.transactionHash);
      if (!receipt) {
        setMessage({ tone: 'info', text: `Giao dịch ${pending.transactionHash} vẫn đang chờ xác nhận trên Sepolia. Không gửi giao dịch lần hai.` });
        return;
      }
      if (receipt.status !== 1) {
        await pendingOperationStore.clearOperation(userId, agreement.id, 'FUND_AGREEMENT');
        setPendingFundingHash(null);
        setMessage({ tone: 'error', text: 'Giao dịch ký quỹ trước đã thất bại on-chain. Không có khoản thanh toán nào được báo về backend; bạn có thể kiểm tra và thử lại.' });
        return;
      }
      await studentContractsApi.paymentSubmitted(agreement.id, pending.transactionHash);
      setMessage({ tone: 'success', text: 'Đã khôi phục giao dịch ký quỹ thành công và gửi receipt đã xác nhận cho backend đối soát.' });
      await onChanged();
    } catch (cause) {
      setMessage({ tone: 'error', text: `Chưa thể đối soát giao dịch đang chờ: ${walletErrorMessage(cause)}` });
    }
  }, [agreement.id, agreement.status, makeEthersProvider, onChanged, snapshotError, userId, walletGate.ready]);

  useEffect(() => { void loadBalances(); }, [loadBalances]);
  useEffect(() => { void recoverPendingApproval(); }, [recoverPendingApproval]);
  useEffect(() => { void recoverPendingFunding(); }, [recoverPendingFunding]);
  useEffect(() => {
    if (!['ACTIVE', 'COMPLETED'].includes(agreement.status)) return;
    setPendingFundingHash(null);
    setMessage({ tone: 'success', text: 'Thanh toán đã được xác nhận. Hợp đồng đã kích hoạt và dữ liệu lớp học đang được đồng bộ.' });
    void pendingOperationStore.clearOperation(userId, agreement.id, 'FUND_AGREEMENT');
  }, [agreement.id, agreement.status, userId]);

  async function signAgreement() {
    if (transactionInFlight.current || agreement.status !== 'PENDING_STUDENT_ACCEPTANCE' || !walletGate.ready || snapshotError || !document || !address) return;
    transactionInFlight.current = true;
    setBusy('sign'); setMessage(null);
    try {
      if (!provider || providerType !== EVM_NAMESPACE || namespace !== EVM_NAMESPACE) throw new Error('Phiên MetaMask EVM chưa sẵn sàng.');
      const typedData = buildStudentAgreementTypedData({
        id: agreement.id,
        tutorWallet: agreement.tutorWallet!, studentWallet: agreement.studentWallet!,
        totalAmountUsdc: document.financialTerms.totalAmountUsdc,
        tokenDecimals, termsHash: detail.termsHash, createdAt: agreement.createdAt,
        chainId: requiredChainId, escrowContractAddress: escrowAddress,
      });
      const signature = await provider.request<string>({
        method: 'eth_signTypedData_v4', params: [address, JSON.stringify(typedData)],
      }, eip155ChainReference(requiredChainId));
      if (!/^0x[0-9a-fA-F]{130}$/.test(signature || '')) throw new Error('MetaMask không trả về chữ ký EIP-712 hợp lệ.');
      await studentContractsApi.sign(agreement.id, { walletAddress: address, signature });
      setMessage({ tone: 'success', text: 'Đã ký hợp đồng. Backend đang đăng ký hợp đồng lên blockchain; chỉ khi xác nhận xong trạng thái mới chuyển sang chờ thanh toán.' });
      await onChanged();
    } catch (cause) { setMessage({ tone: 'error', text: walletErrorMessage(cause) }); }
    finally { transactionInFlight.current = false; setBusy(null); }
  }

  async function approveUsdc() {
    if (transactionInFlight.current || pendingApprovalHash || agreement.status !== 'WAITING_PAYMENT' || !walletGate.ready || snapshotError || !address || !amountUnits) return;
    transactionInFlight.current = true;
    setBusy('approve'); setMessage(null);
    try {
      if (isDeadlineExpired(agreement.paymentDeadline)) throw new Error('Hạn thanh toán của hợp đồng đã hết.');
      const browserProvider = makeEthersProvider();
      if (await browserProvider.getBalance(address) <= 0n) throw new Error('Ví không có Sepolia ETH để trả gas.');
      const signer = await browserProvider.getSigner();
      if (!sameWalletAddress(await signer.getAddress(), agreement.studentWallet)) throw new Error('Ví ký giao dịch không khớp ví học viên trong hợp đồng.');
      const token = new Contract(tokenAddress, ERC20_ABI, signer);
      const transaction = await token.approve(escrowAddress, amountUnits);
      await pendingOperationStore.save({ userId, agreementId: agreement.id, operation: 'APPROVE_USDC', chainId: requiredChainId, contractAddress: escrowAddress, transactionHash: transaction.hash, createdAt: new Date().toISOString() });
      setPendingApprovalHash(transaction.hash);
      const receipt = await transaction.wait(1);
      if (!receipt || receipt.status !== 1) {
        await pendingOperationStore.clearOperation(userId, agreement.id, 'APPROVE_USDC');
        setPendingApprovalHash(null);
        throw new Error('Giao dịch Approve USDC thất bại trên blockchain.');
      }
      await pendingOperationStore.clearOperation(userId, agreement.id, 'APPROVE_USDC');
      setPendingApprovalHash(null);
      setMessage({ tone: 'success', text: `Đã Approve đúng số USDC cho Escrow. Tx: ${transaction.hash}. Bước tiếp theo vẫn cần bạn xác nhận giao dịch ký quỹ trong MetaMask.` });
      await loadBalances();
    } catch (cause) { setMessage({ tone: 'error', text: walletErrorMessage(cause) }); }
    finally { transactionInFlight.current = false; setBusy(null); }
  }

  async function fundAgreement() {
    if (transactionInFlight.current || pendingFundingHash || agreement.status !== 'WAITING_PAYMENT' || !walletGate.ready || snapshotError || !address || !amountUnits || !document?.onchainAgreementId) return;
    transactionInFlight.current = true;
    setBusy('fund'); setMessage(null);
    try {
      if (isDeadlineExpired(agreement.paymentDeadline)) throw new Error('Hạn thanh toán của hợp đồng đã hết.');
      const browserProvider = makeEthersProvider();
      const signer = await browserProvider.getSigner();
      if (!sameWalletAddress(await signer.getAddress(), agreement.studentWallet)) throw new Error('Ví ký giao dịch không khớp ví học viên trong hợp đồng.');
      const token = new Contract(tokenAddress, ERC20_ABI, browserProvider);
      const [balance, allowance, gas] = await Promise.all([
        token.balanceOf(address) as Promise<bigint>, token.allowance(address, escrowAddress) as Promise<bigint>, browserProvider.getBalance(address),
      ]);
      if (balance < amountUnits) throw new Error(`Số dư ${document.financialTerms.tokenSymbol} không đủ để ký quỹ.`);
      if (allowance < amountUnits) throw new Error('Allowance chưa đủ. Hãy Approve USDC trước.');
      if (gas <= 0n) throw new Error('Ví không có Sepolia ETH để trả gas.');
      const escrow = new Contract(escrowAddress, ESCROW_ABI, signer);
      const onchainId = formatEscrowBytes32Id(document.onchainAgreementId);
      await escrow.getFunction('fundAgreement').staticCall(onchainId);
      const transactionRequest = await escrow.getFunction('fundAgreement').populateTransaction(onchainId);
      assertExpectedFundTransaction(transactionRequest, escrowAddress);
      const transaction = await signer.sendTransaction(transactionRequest);
      await pendingOperationStore.save({ userId, agreementId: agreement.id, operation: 'FUND_AGREEMENT', chainId: requiredChainId, contractAddress: escrowAddress, transactionHash: transaction.hash, createdAt: new Date().toISOString() });
      setPendingFundingHash(transaction.hash);
      const receipt = await transaction.wait(1);
      if (!receipt || receipt.status !== 1) {
        await pendingOperationStore.clearOperation(userId, agreement.id, 'FUND_AGREEMENT');
        setPendingFundingHash(null);
        throw new Error('Giao dịch ký quỹ thất bại trên blockchain.');
      }
      await studentContractsApi.paymentSubmitted(agreement.id, transaction.hash);
      setMessage({ tone: 'success', text: `Đã gửi giao dịch ký quỹ ${transaction.hash}. Backend đang đối soát event on-chain; hợp đồng sẽ tự chuyển sang hoạt động sau khi xác nhận.` });
      await onChanged();
    } catch (cause) { setMessage({ tone: 'error', text: walletErrorMessage(cause) }); }
    finally { transactionInFlight.current = false; setBusy(null); }
  }

  const deadlineExpired = isDeadlineExpired(agreement.paymentDeadline);
  const approved = Boolean(amountUnits && balances && balances.allowance >= amountUnits);
  const enoughBalance = Boolean(amountUnits && balances && balances.usdc >= amountUnits);
  const enoughGas = Boolean(balances && balances.gas > 0n);

  return <View style={styles.card}>
    <Text style={styles.title}>Ký và thanh toán trên Mobile</Text>
    <Step done={document?.studentSignature?.signed === true} title="1. Ký xác nhận EIP-712" text={agreement.status === 'PENDING_STUDENT_ACCEPTANCE' ? 'Đọc kỹ hợp đồng rồi ký bằng đúng ví học viên. Bước này không tốn gas.' : document?.studentSignature?.signed ? 'Backend đã lưu bằng chứng chữ ký học viên.' : 'Hợp đồng hiện không ở trạng thái chờ học viên ký.'} />
    <Step done={['WAITING_PAYMENT', 'PAYMENT_CONFIRMING', 'ACTIVE', 'COMPLETED'].includes(agreement.status)} title="2. Backend đăng ký hợp đồng on-chain" text={agreement.status === 'PREPARING_BLOCKCHAIN' ? 'Đang chờ backend đăng ký và xác nhận event AgreementRegistered.' : 'Thanh toán chỉ mở sau khi bước này hoàn tất.'} />
    <Step done={['PAYMENT_CONFIRMING', 'ACTIVE', 'COMPLETED'].includes(agreement.status)} title="3. Approve USDC và ký quỹ" text="Hai lần xác nhận riêng trong MetaMask. EduConnect không tự chuyển tiền và không dùng raw transfer." />
    {snapshotError ? <Notice tone="error" text={snapshotError} /> : null}
    {!walletGate.ready ? <Notice tone="error" text={walletGate.message} /> : null}
    {deadlineExpired && agreement.status === 'WAITING_PAYMENT' ? <Notice tone="error" text="Hạn thanh toán đã hết. Mobile đã khóa gửi giao dịch." /> : null}
    {message ? <Notice tone={message.tone} text={message.text} /> : null}

    {agreement.status === 'PENDING_STUDENT_ACCEPTANCE' ? <Pressable disabled={Boolean(busy) || !walletGate.ready || Boolean(snapshotError)} onPress={() => confirm('Ký hợp đồng?', 'MetaMask sẽ hiển thị dữ liệu EIP-712. Hãy kiểm tra đúng ví, số tiền và địa chỉ hợp đồng trước khi ký.', 'Mở MetaMask để ký', signAgreement)} style={[styles.primary, (busy || !walletGate.ready || snapshotError) && styles.disabled]}>{busy === 'sign' ? <ActivityIndicator color="#fff" /> : <FileSignature size={18} color="#fff" />}<Text style={styles.primaryText}>Ký hợp đồng bằng MetaMask</Text></Pressable> : null}

    {agreement.status === 'PREPARING_BLOCKCHAIN' ? <View style={styles.waiting}><ActivityIndicator color="#2463ae" /><Text style={styles.waitingText}>Đang chờ xác nhận đăng ký on-chain. Kéo để làm mới hoặc quay lại sau; chưa cần Approve USDC.</Text></View> : null}

    {agreement.status === 'WAITING_PAYMENT' && !snapshotError ? <>
      <View style={styles.balanceBox}><Row label="Số tiền cần ký quỹ" value={`${document?.financialTerms.totalAmountUsdc} ${document?.financialTerms.tokenSymbol}`} /><Row label="Số dư ví" value={balances ? `${formatUnits(balances.usdc, tokenDecimals)} ${document?.financialTerms.tokenSymbol}` : 'Đang kiểm tra...'} /><Row label="Allowance cho Escrow" value={balances ? `${formatUnits(balances.allowance, tokenDecimals)} ${document?.financialTerms.tokenSymbol}` : 'Đang kiểm tra...'} /><Row label="Sepolia ETH trả gas" value={balances ? formatEther(balances.gas) : 'Đang kiểm tra...'} /></View>
      {!enoughBalance && balances ? <Notice tone="error" text={`Ví không đủ ${document?.financialTerms.tokenSymbol}. Không gửi Approve/Fund cho đến khi có đủ số dư.`} /> : null}
      {!enoughGas && balances ? <Notice tone="error" text="Ví không có Sepolia ETH để trả phí gas." /> : null}
      {!approved ? <Pressable disabled={Boolean(busy) || Boolean(pendingApprovalHash) || !walletGate.ready || deadlineExpired || !enoughBalance || !enoughGas} onPress={() => confirm('Approve USDC?', `Chỉ cấp quyền đúng ${document?.financialTerms.totalAmountUsdc} ${document?.financialTerms.tokenSymbol} cho Escrow ${escrowAddress}.`, 'Approve trong MetaMask', approveUsdc)} style={[styles.primary, (busy || pendingApprovalHash || !walletGate.ready || deadlineExpired || !enoughBalance || !enoughGas) && styles.disabled]}>{busy === 'approve' || pendingApprovalHash ? <ActivityIndicator color="#fff" /> : <WalletCards size={18} color="#fff" />}<Text style={styles.primaryText}>{pendingApprovalHash ? 'Approve đang xác nhận…' : 'Approve đúng số USDC'}</Text></Pressable> : <Pressable disabled={Boolean(busy) || Boolean(pendingFundingHash) || !walletGate.ready || deadlineExpired || !enoughBalance || !enoughGas || !document?.onchainAgreementId} onPress={() => confirm('Ký quỹ hợp đồng?', `Gửi đúng ${document?.financialTerms.totalAmountUsdc} ${document?.financialTerms.tokenSymbol} vào Escrow. Giao dịch blockchain không thể hoàn tác sau khi xác nhận.`, 'Xác nhận ký quỹ', fundAgreement)} style={[styles.fund, (busy || pendingFundingHash || !walletGate.ready || deadlineExpired || !enoughBalance || !enoughGas || !document?.onchainAgreementId) && styles.disabled]}>{busy === 'fund' || pendingFundingHash ? <ActivityIndicator color="#fff" /> : <CheckCircle2 size={18} color="#fff" />}<Text style={styles.primaryText}>{pendingFundingHash ? 'Thanh toán đang xác nhận…' : 'Ký quỹ qua fundAgreement'}</Text></Pressable>}
      <Pressable disabled={Boolean(busy)} onPress={() => void loadBalances()} style={styles.refresh}>{busy === 'balances' ? <ActivityIndicator color="#2463ae" /> : <RefreshCw size={16} color="#2463ae" />}<Text style={styles.refreshText}>Kiểm tra lại số dư và allowance</Text></Pressable>
    </> : null}

    {agreement.status === 'PAYMENT_CONFIRMING' ? <Notice tone="info" text="Giao dịch đã gửi. Backend đang xác nhận receipt/event on-chain; không gửi thêm giao dịch lần hai." /> : null}
    <View style={styles.security}><ShieldAlert size={16} color="#596579" /><Text style={styles.securityText}>Địa chỉ token và Escrow được đọc từ snapshot bất biến của hợp đồng, không dùng địa chỉ mặc định. Mỗi thao tác đều kiểm tra lại ví, chain, trạng thái và hạn thanh toán.</Text></View>
  </View>;
}

function confirm(title: string, message: string, actionText: string, action: () => Promise<void>) {
  Alert.alert(title, message, [{ text: 'Hủy', style: 'cancel' }, { text: actionText, onPress: () => void action() }]);
}
function isDeadlineExpired(value?: string | null) { if (!value) return false; const time = new Date(value).getTime(); return Number.isFinite(time) && time <= Date.now(); }
function Notice({ tone, text }: { tone: 'success' | 'error' | 'info'; text: string }) { return <View style={[styles.notice, tone === 'error' ? styles.noticeError : tone === 'success' ? styles.noticeSuccess : styles.noticeInfo]}><Text style={tone === 'error' ? styles.errorText : tone === 'success' ? styles.successText : styles.infoText}>{text}</Text></View>; }
function Step({ done, title, text }: { done: boolean; title: string; text: string }) { return <View style={styles.step}><View style={[styles.dot, done && styles.dotDone]}><Text style={styles.dotText}>{done ? '✓' : '•'}</Text></View><View style={{ flex: 1 }}><Text style={styles.stepTitle}>{title}</Text><Text style={styles.stepText}>{text}</Text></View></View>; }
function Row({ label, value }: { label: string; value: string }) { return <View style={styles.row}><Text style={styles.rowLabel}>{label}</Text><Text style={styles.rowValue}>{value}</Text></View>; }

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 16, marginTop: 12, gap: 11 }, title: { color: base.ink, fontSize: 17, fontWeight: '900' },
  step: { flexDirection: 'row', gap: 9, alignItems: 'flex-start' }, dot: { width: 23, height: 23, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#dfe5ed' }, dotDone: { backgroundColor: '#237d76' }, dotText: { color: '#fff', fontWeight: '900' }, stepTitle: { color: base.ink, fontSize: 12, fontWeight: '900' }, stepText: { color: base.muted, fontSize: 11, lineHeight: 17, marginTop: 2 },
  notice: { borderRadius: 8, padding: 11 }, noticeError: { backgroundColor: '#fff0f2' }, noticeSuccess: { backgroundColor: '#e7f8f1' }, noticeInfo: { backgroundColor: '#e8f1fb' }, errorText: { color: base.danger, fontSize: 12, lineHeight: 18 }, successText: { color: base.success, fontSize: 12, lineHeight: 18 }, infoText: { color: '#2463ae', fontSize: 12, lineHeight: 18 },
  waiting: { flexDirection: 'row', gap: 9, alignItems: 'center', padding: 11, borderRadius: 8, backgroundColor: '#e8f1fb' }, waitingText: { color: '#2463ae', flex: 1, fontSize: 12, lineHeight: 18 },
  balanceBox: { borderWidth: 1, borderColor: base.line, borderRadius: 8, paddingHorizontal: 11 }, row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: base.line }, rowLabel: { color: base.muted, fontSize: 11 }, rowValue: { color: base.ink, fontSize: 11, fontWeight: '800', textAlign: 'right', flex: 1 },
  primary: { minHeight: 49, borderRadius: 8, backgroundColor: '#2463ae', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }, fund: { minHeight: 49, borderRadius: 8, backgroundColor: '#237d76', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }, primaryText: { color: '#fff', fontWeight: '900', fontSize: 12 }, disabled: { opacity: 0.45 },
  refresh: { minHeight: 42, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center' }, refreshText: { color: '#2463ae', fontWeight: '800', fontSize: 11 }, security: { borderTopWidth: 1, borderTopColor: base.line, paddingTop: 11, flexDirection: 'row', gap: 8 }, securityText: { color: '#596579', fontSize: 11, lineHeight: 17, flex: 1 },
});
