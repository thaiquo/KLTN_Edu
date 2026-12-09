import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAccount } from '@reown/appkit-react-native';
import { AlertTriangle, Download, Eye, FileSignature, ShieldCheck } from 'lucide-react-native';
import { useAuth } from '../../../src/auth/AuthProvider';
import { studentContractsApi } from '../../../src/api/studentContracts';
import { AppShell } from '../../../src/components/AppShell';
import { StudentContractActions } from '../../../src/components/contracts/StudentContractActions';
import { base } from '../../../src/theme/tokens';
import { contractStatusLabel, contractStatusTone, formatUsdc } from '../../../src/contracts/contractPresentation';
import { previewContractPdf, saveContractPdf } from '../../../src/contracts/downloadContract';
import { evaluateWalletOperation, SEPOLIA_CHAIN_ID } from '../../../src/wallet/operationGuard';

export default function ContractDetail() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { address, chainId, isConnected, namespace } = useAccount();
  const { agreementId } = useLocalSearchParams<{ agreementId: string }>();
  const [busy, setBusy] = useState<'preview' | 'download' | null>(null);
  const enabled = Boolean(agreementId && user?.activeRole === 'STUDENT');
  const detail = useQuery({
    queryKey: ['studentContract', agreementId], queryFn: () => studentContractsApi.detail(agreementId), enabled,
    refetchInterval: query => isContractTransitioning(query.state.data?.summary.status) ? 5000 : false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  const document = useQuery({
    queryKey: ['studentContractDocument', agreementId], queryFn: () => studentContractsApi.documentView(agreementId), enabled, retry: false,
    refetchInterval: () => isContractTransitioning(detail.data?.summary.status) ? 5000 : false,
    refetchOnWindowFocus: 'always',
  });
  const artifact = useQuery({
    queryKey: ['studentContractArtifact', agreementId], queryFn: () => studentContractsApi.artifact(agreementId), enabled, retry: false,
    refetchInterval: query => shouldPollArtifact(detail.data?.summary.status, query.state.data?.status) ? 5000 : false,
    refetchOnWindowFocus: 'always',
  });
  const refreshAgreement = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['studentContract', agreementId] }),
      queryClient.invalidateQueries({ queryKey: ['studentContractDocument', agreementId] }),
      queryClient.invalidateQueries({ queryKey: ['studentContractArtifact', agreementId] }),
      queryClient.invalidateQueries({ queryKey: ['studentContracts'] }),
      queryClient.invalidateQueries({ queryKey: ['studentWalletFinancials', user?.id] }),
    ]);
  }, [agreementId, queryClient, user?.id]);
  const agreementStatus = detail.data?.summary.status;
  useEffect(() => {
    if (agreementStatus !== 'ACTIVE') return;
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ['studentContractArtifact', agreementId] }),
      queryClient.invalidateQueries({ queryKey: ['studentContracts'] }),
      queryClient.invalidateQueries({ queryKey: ['studentWalletFinancials', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['myEnrollmentRequests'] }),
      queryClient.invalidateQueries({ queryKey: ['studentClasses'] }),
      queryClient.invalidateQueries({ queryKey: ['studentSchedule'] }),
    ]);
  }, [agreementId, agreementStatus, queryClient, user?.id]);
  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;

  const runFileAction = async (action: 'preview' | 'download') => {
    try { setBusy(action); await (action === 'preview' ? previewContractPdf(agreementId) : saveContractPdf(agreementId)); }
    catch (error) { Alert.alert(action === 'preview' ? 'Chưa mở được PDF' : 'Chưa tải được PDF', error instanceof Error ? error.message : 'Vui lòng thử lại.'); }
    finally { setBusy(null); }
  };
  const item = detail.data?.summary;
  const tone = item ? contractStatusTone(item.status) : null;
  const fileReady = artifact.data?.status === 'READY' && artifact.data.pdfAvailable;
  const requiredChainId = item?.chainId || SEPOLIA_CHAIN_ID;
  const walletGate = item ? evaluateWalletOperation({
    connectedAddress: isConnected ? address : null,
    expectedAgreementWallet: item.studentWallet,
    chainId, expectedChainId: requiredChainId, namespace,
  }) : null;

  return <AppShell active="contracts" title="Chi tiết hợp đồng" role="STUDENT"><ScrollView contentContainerStyle={styles.content}>
    {detail.isPending ? <View style={styles.state}><ActivityIndicator color="#2463ae" /><Text style={styles.muted}>Đang tải chi tiết…</Text></View> : null}
    {detail.isError ? <View style={styles.state}><Text style={styles.error}>Không thể tải hợp đồng</Text><Text style={styles.muted}>{detail.error instanceof Error ? detail.error.message : 'Vui lòng thử lại.'}</Text></View> : null}
    {item && detail.data ? <>
      <View style={styles.hero}><View style={styles.heroIcon}><FileSignature size={27} color="#2463ae" /></View><Text style={styles.eyebrow}>HỢP ĐỒNG HỌC TẬP</Text><Text style={styles.title}>{item.className || `Lớp học #${item.classroomId}`}</Text><View style={[styles.badge, { backgroundColor: tone?.background }]}><Text style={[styles.badgeText, { color: tone?.foreground }]}>{contractStatusLabel(item.status)}</Text></View></View>
      <View style={styles.card}><Text style={styles.section}>Thông tin chính</Text><Line label="Gia sư" value={item.tutorName || item.tutorEmail || 'Chưa cập nhật'} /><Line label="Tổng giá trị" value={formatUsdc(item.totalAmountUsdc, item.tokenSymbol)} /><Line label="Mỗi buổi" value={formatUsdc(item.pricePerSessionUsdc, item.tokenSymbol)} /><Line label="Tiến độ" value={`${item.settledSessions}/${item.totalSessions} buổi đã quyết toán`} /><Line label="Ngày tạo" value={formatDate(item.createdAt)} /><Line label="Phiên bản" value={String(detail.data.contractVersion || 1)} /></View>
      <View style={styles.card}><Text style={styles.section}>Kiểm tra ví cho hợp đồng</Text><Text style={styles.muted}>Ví trong hợp đồng là snapshot bất biến. Đổi ví hồ sơ không thay địa chỉ phải dùng để ký và ký quỹ hợp đồng này.</Text><Line label="Ví học viên trong hợp đồng" value={item.studentWallet || 'Chưa có ví hợp lệ'} /><Line label="Ví MetaMask đang chọn" value={isConnected && address ? address : 'Chưa kết nối'} /><Line label="Mạng yêu cầu" value={`Sepolia · Chain ${requiredChainId}`} />{walletGate ? <View style={[styles.walletGate, walletGate.ready ? styles.walletGateReady : styles.walletGateBlocked]}>{walletGate.ready ? <ShieldCheck size={18} color={base.success} /> : <AlertTriangle size={18} color={base.danger} />}<View style={{ flex: 1 }}><Text style={[styles.walletGateTitle, { color: walletGate.ready ? base.success : base.danger }]}>{walletGate.ready ? 'Sẵn sàng cho bước ký/giao dịch' : 'Đang khóa ký và giao dịch'}</Text><Text style={[styles.walletGateText, { color: walletGate.ready ? base.success : base.danger }]}>{walletGate.message}</Text></View></View> : null}</View>
      {document.isPending ? <View style={styles.actionLoading}><ActivityIndicator color="#2463ae" /><Text style={styles.muted}>Đang kiểm tra snapshot blockchain…</Text></View> : walletGate ? <StudentContractActions userId={user.id} detail={detail.data} document={document.data} walletGate={walletGate} onChanged={refreshAgreement} /> : null}
      <View style={styles.card}><Text style={styles.section}>Tài liệu hợp đồng</Text><Text style={artifact.data?.status === 'FAILED' ? styles.error : styles.muted}>{contractArtifactMessage(agreementStatus, artifact.data, artifact.isPending, fileReady)}</Text><View style={styles.actions}><Action icon={Eye} label="Xem PDF" loading={busy === 'preview'} disabled={!fileReady || Boolean(busy)} onPress={() => void runFileAction('preview')} /><Action icon={Download} label="Tải về" loading={busy === 'download'} disabled={!fileReady || Boolean(busy)} onPress={() => void runFileAction('download')} /></View></View>
      <View style={styles.note}><Text style={styles.noteTitle}>Nguyên tắc an toàn</Text><Text style={styles.noteText}>Mobile chỉ mở đúng thao tác theo trạng thái backend. Ký EIP-712 không tốn gas; Approve USDC và fundAgreement là hai giao dịch riêng, đều cần bạn xác nhận trong MetaMask.</Text></View>
    </> : null}
  </ScrollView></AppShell>;
}

function Line({ label, value }: { label: string; value: string }) { return <View style={styles.line}><Text style={styles.lineLabel}>{label}</Text><Text selectable style={styles.lineValue}>{value}</Text></View>; }
function Action({ icon: Icon, label, loading, disabled, onPress }: { icon: typeof Eye; label: string; loading: boolean; disabled: boolean; onPress: () => void }) { return <Pressable disabled={disabled} onPress={onPress} style={[styles.action, disabled && styles.disabled]}>{loading ? <ActivityIndicator color="#fff" /> : <Icon size={18} color="#fff" />}<Text style={styles.actionText}>{label}</Text></Pressable>; }
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('vi-VN'); }
function formatBytes(value: number) { return value > 1024 * 1024 ? `${(value / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(value / 1024)} KB`; }
function isContractTransitioning(status?: string) { return Boolean(status && ['DRAFT', 'PENDING_TUTOR_ACCEPTANCE', 'PENDING_STUDENT_ACCEPTANCE', 'PREPARING_BLOCKCHAIN', 'WAITING_PAYMENT', 'PAYMENT_CONFIRMING'].includes(status)); }
function shouldPollArtifact(agreementStatus?: string, artifactStatus?: string) { return ['PAYMENT_CONFIRMING', 'ACTIVE'].includes(agreementStatus || '') && artifactStatus !== 'READY' && artifactStatus !== 'FAILED'; }
function contractArtifactMessage(status: string | undefined, artifact: { status: string; pdfSize: number | null; failureMessage: string | null } | undefined, pending: boolean, ready: boolean) {
  if (ready) return `PDF sẵn sàng${artifact?.pdfSize ? ` · ${formatBytes(artifact.pdfSize)}` : ''}`;
  if (artifact?.status === 'FAILED') return artifact.failureMessage || 'Không thể tạo PDF chính thức. Vui lòng thử lại sau.';
  if (status === 'ACTIVE' || status === 'PAYMENT_CONFIRMING' || artifact?.status === 'GENERATING') return 'Đang hoàn tất và tạo PDF chính thức… Màn hình sẽ tự cập nhật.';
  return pending ? 'Đang kiểm tra file PDF…' : 'PDF chính thức sẽ được tạo sau khi ký quỹ được xác nhận.';
}
const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 18, paddingBottom: 42 }, state: { alignItems: 'center', padding: 34, gap: 10 }, error: { color: base.danger, fontSize: 16, fontWeight: '900' }, muted: { color: base.muted, lineHeight: 20 },
  hero: { alignItems: 'center', paddingVertical: 16 }, heroIcon: { width: 55, height: 55, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e8f1fb' }, eyebrow: { color: '#2463ae', fontSize: 10, fontWeight: '900', marginTop: 12 }, title: { color: base.ink, fontSize: 23, lineHeight: 29, fontWeight: '900', textAlign: 'center', marginTop: 5 }, badge: { marginTop: 11, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 15 }, badgeText: { fontSize: 12, fontWeight: '900' },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 16, marginTop: 12 }, section: { color: base.ink, fontSize: 17, fontWeight: '900', marginBottom: 10 }, line: { flexDirection: 'row', justifyContent: 'space-between', gap: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: base.line }, lineLabel: { color: base.muted, fontSize: 12 }, lineValue: { color: base.ink, fontSize: 12, fontWeight: '800', textAlign: 'right', flex: 1 }, actions: { flexDirection: 'row', gap: 9, marginTop: 15 }, action: { flex: 1, minHeight: 46, borderRadius: 8, backgroundColor: '#2463ae', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, disabled: { opacity: 0.45 }, actionText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  walletGate: { marginTop: 12, borderRadius: 8, borderWidth: 1, padding: 11, flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, walletGateReady: { backgroundColor: '#e7f8f1', borderColor: '#9edbc7' }, walletGateBlocked: { backgroundColor: '#fff0f2', borderColor: '#efb7c0' }, walletGateTitle: { fontSize: 12, fontWeight: '900' }, walletGateText: { fontSize: 11, lineHeight: 17, marginTop: 3 }, actionLoading: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9, padding: 16, marginTop: 12, borderRadius: 10, backgroundColor: '#fff' },
  note: { backgroundColor: '#eef6f5', borderLeftWidth: 4, borderLeftColor: '#237d76', borderRadius: 8, padding: 14, marginTop: 13 }, noteTitle: { color: '#195f5a', fontWeight: '900' }, noteText: { color: '#366d69', fontSize: 12, lineHeight: 18, marginTop: 4 },
});
