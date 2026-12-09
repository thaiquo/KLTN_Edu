import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock3, ExternalLink, FileText, Scale, ShieldCheck } from 'lucide-react-native';
import { useAuth } from '../../../src/auth/AuthProvider';
import { studentDisputesApi } from '../../../src/api/studentDisputes';
import { AppShell } from '../../../src/components/AppShell';
import { base } from '../../../src/theme/tokens';
import { disputeStatus, evidenceName, formatDisputeTime } from '../../../src/disputes/presentation';
import { openDisputeEvidence } from '../../../src/disputes/openEvidence';

export default function StudentDisputeDetail() {
  const { user } = useAuth();
  const { disputeId } = useLocalSearchParams<{ disputeId: string }>();
  const [openingEvidence, setOpeningEvidence] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ['studentDispute', disputeId],
    queryFn: () => studentDisputesApi.detail(disputeId),
    enabled: Boolean(disputeId && user?.activeRole === 'STUDENT'),
    refetchInterval: result => ['OPENING', 'RESOLUTION_PENDING'].includes(result.state.data?.status || '') ? 5000 : false,
  });
  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;

  async function openEvidence(id: string, objectKey: string) {
    try {
      setOpeningEvidence(id);
      await openDisputeEvidence(disputeId, id, evidenceName(objectKey));
    } catch (cause) {
      Alert.alert('Chưa mở được minh chứng', cause instanceof Error ? cause.message : 'Vui lòng thử lại.');
    } finally {
      setOpeningEvidence(null);
    }
  }

  const item = query.data;
  const tone = item ? disputeStatus(item.status) : null;
  return <AppShell active="contracts" title="Chi tiết khiếu nại" role="STUDENT"><ScrollView contentContainerStyle={styles.content}>
    {query.isPending ? <View style={styles.state}><ActivityIndicator color="#2463ae" /><Text style={styles.muted}>Đang tải tiến trình khiếu nại…</Text></View> : null}
    {query.isError ? <View style={styles.state}><AlertTriangle size={30} color={base.danger} /><Text style={styles.error}>Không thể tải khiếu nại</Text><Text style={styles.muted}>{query.error instanceof Error ? query.error.message : 'Vui lòng thử lại.'}</Text></View> : null}
    {item && tone ? <>
      <View style={styles.hero}><View style={[styles.heroIcon, { backgroundColor: tone.background }]}><Scale size={27} color={tone.foreground} /></View><Text style={styles.eyebrow}>KHIẾU NẠI BUỔI HỌC</Text><Text style={styles.title}>{item.className || `Lớp học #${item.classroomId || '—'}`} · Buổi #{item.sessionId}</Text><View style={[styles.badge, { backgroundColor: tone.background }]}><Text style={[styles.badgeText, { color: tone.foreground }]}>{tone.label}</Text></View></View>
      <View style={styles.card}><Text style={styles.section}>Nội dung học viên đã gửi</Text><Text style={styles.reason}>{item.reason}</Text><Line label="Gửi lúc" value={formatDisputeTime(item.submittedAt)} /><Line label="Mã đơn" value={item.id} /><Line label="Hợp đồng" value={item.agreementId} /></View>
      <View style={styles.card}><Text style={styles.section}>Tiến trình xử lý</Text><Step done title="EduConnect đã tiếp nhận" text="Lý do và mã băm bằng chứng đã được khóa theo đơn." /><Step done={item.status !== 'OPENING' && item.status !== 'FAILED_RETRYABLE'} title="Xác nhận mở tranh chấp on-chain" text={item.openTxHash ? `Tx ${shortHash(item.openTxHash)}` : 'Đang chờ pipeline blockchain xác nhận.'} /><Step done={['UNDER_REVIEW', 'RESOLUTION_PENDING', 'APPROVED', 'REJECTED'].includes(item.status) || item.readyForResolution} title="Giải trình và thẩm định" text={item.tutorResponseDeadline ? `Hạn phản hồi của gia sư: ${formatDisputeTime(item.tutorResponseDeadline)}` : 'Staff/Admin theo dõi và thẩm định theo quy trình.'} /><Step done={['APPROVED', 'REJECTED'].includes(item.status)} title="Phán quyết cuối cùng" text={item.resolutionReason || 'Chưa có phán quyết cuối cùng.'} last /></View>
      {item.evidenceItems.length ? <View style={styles.card}><Text style={styles.section}>Minh chứng của bạn</Text>{item.evidenceItems.map(evidence => <Pressable key={evidence.id} disabled={openingEvidence === evidence.id} onPress={() => void openEvidence(evidence.id, evidence.objectKey)} style={styles.evidence}>{openingEvidence === evidence.id ? <ActivityIndicator color="#2463ae" /> : <FileText size={19} color="#2463ae" />}<View style={{ flex: 1 }}><Text numberOfLines={1} style={styles.evidenceName}>{evidenceName(evidence.objectKey)}</Text><Text style={styles.evidenceMeta}>{evidence.contentType || 'Tệp minh chứng'} · {formatDisputeTime(evidence.createdAt)}</Text></View><ExternalLink size={16} color={base.muted} /></Pressable>)}</View> : null}
      {item.resolution ? <View style={[styles.result, item.status === 'APPROVED' ? styles.approved : styles.rejected]}><ShieldCheck size={21} color={item.status === 'APPROVED' ? base.success : base.danger} /><View style={{ flex: 1 }}><Text style={[styles.resultTitle, { color: item.status === 'APPROVED' ? base.success : base.danger }]}>{item.status === 'APPROVED' ? 'Khiếu nại được chấp thuận' : 'Khiếu nại bị bác bỏ'}</Text><Text style={styles.resultText}>{item.resolutionReason || 'Hệ thống đã ghi nhận phán quyết cuối cùng.'}</Text><Text style={styles.resultMeta}>Giải quyết lúc {formatDisputeTime(item.resolvedAt)}</Text></View></View> : null}
      <View style={styles.note}><Text style={styles.noteTitle}>Phạm vi giữ tiền</Text><Text style={styles.noteText}>Khiếu nại chỉ giữ khoản quyết toán của chính hợp đồng học viên này trong Buổi #{item.sessionId}; không khóa tiền của học viên khác hay toàn bộ lớp. Trạng thái tài chính chỉ hoàn tất sau khi backend nhận event blockchain xác nhận.</Text></View>
    </> : null}
  </ScrollView></AppShell>;
}

function Line({ label, value }: { label: string; value: string }) { return <View style={styles.line}><Text style={styles.lineLabel}>{label}</Text><Text selectable numberOfLines={2} style={styles.lineValue}>{value}</Text></View>; }
function Step({ done, title, text, last }: { done: boolean; title: string; text: string; last?: boolean }) { return <View style={styles.step}><View style={styles.stepRail}>{done ? <CheckCircle2 size={20} color={base.success} /> : <Clock3 size={20} color="#9a6a22" />}{!last ? <View style={[styles.connector, done && { backgroundColor: '#9edbc7' }]} /> : null}</View><View style={styles.stepBody}><Text style={styles.stepTitle}>{title}</Text><Text style={styles.stepText}>{text}</Text></View></View>; }
function shortHash(value: string) { return value.length > 18 ? `${value.slice(0, 10)}…${value.slice(-6)}` : value; }

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 18, paddingBottom: 42 }, state: { alignItems: 'center', padding: 34, gap: 10 }, muted: { color: base.muted, textAlign: 'center', lineHeight: 19 }, error: { color: base.danger, fontWeight: '900', fontSize: 16 }, hero: { alignItems: 'center', paddingVertical: 14 }, heroIcon: { width: 55, height: 55, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, eyebrow: { color: '#2463ae', fontSize: 10, fontWeight: '900', marginTop: 11 }, title: { color: base.ink, fontSize: 21, lineHeight: 28, fontWeight: '900', textAlign: 'center', marginTop: 5 }, badge: { marginTop: 10, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 14 }, badgeText: { fontSize: 11, fontWeight: '900' }, card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 16, marginTop: 12 }, section: { color: base.ink, fontSize: 16, fontWeight: '900', marginBottom: 10 }, reason: { color: base.ink, lineHeight: 21, backgroundColor: base.background, borderRadius: 8, padding: 12, marginBottom: 8 }, line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: base.line }, lineLabel: { color: base.muted, fontSize: 11 }, lineValue: { color: base.ink, flex: 1, textAlign: 'right', fontSize: 11, fontWeight: '800' }, step: { flexDirection: 'row', gap: 10 }, stepRail: { width: 22, alignItems: 'center' }, connector: { width: 2, flex: 1, minHeight: 34, backgroundColor: base.line, marginVertical: 3 }, stepBody: { flex: 1, paddingBottom: 17 }, stepTitle: { color: base.ink, fontWeight: '900', fontSize: 13 }, stepText: { color: base.muted, fontSize: 11, lineHeight: 17, marginTop: 3 }, evidence: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: base.line }, evidenceName: { color: base.ink, fontSize: 12, fontWeight: '800' }, evidenceMeta: { color: base.muted, fontSize: 10, marginTop: 3 }, result: { marginTop: 12, borderRadius: 9, borderWidth: 1, padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, approved: { backgroundColor: '#e7f8f1', borderColor: '#9edbc7' }, rejected: { backgroundColor: '#fff0f2', borderColor: '#efb7c0' }, resultTitle: { fontWeight: '900' }, resultText: { color: base.ink, fontSize: 12, lineHeight: 18, marginTop: 4 }, resultMeta: { color: base.muted, fontSize: 10, marginTop: 5 }, note: { backgroundColor: '#eef6f5', borderLeftWidth: 4, borderLeftColor: '#237d76', borderRadius: 8, padding: 14, marginTop: 12 }, noteTitle: { color: '#195f5a', fontWeight: '900' }, noteText: { color: '#366d69', fontSize: 11, lineHeight: 18, marginTop: 4 },
});
