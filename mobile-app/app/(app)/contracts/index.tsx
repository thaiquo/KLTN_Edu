import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, FileSignature, RefreshCw, Scale } from 'lucide-react-native';
import { useAuth } from '../../../src/auth/AuthProvider';
import { studentContractsApi, type AgreementSummary } from '../../../src/api/studentContracts';
import { AppShell } from '../../../src/components/AppShell';
import { base } from '../../../src/theme/tokens';
import { contractStatusLabel, contractStatusTone, filterContracts, formatUsdc, type ContractFilter } from '../../../src/contracts/contractPresentation';

const filters: Array<{ key: ContractFilter; label: string }> = [
  { key: 'ACTION', label: 'Đang xử lý' }, { key: 'ACTIVE', label: 'Đang hiệu lực' },
  { key: 'COMPLETED', label: 'Hoàn thành' }, { key: 'ALL', label: 'Tất cả' },
];

export default function StudentContracts() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<ContractFilter>('ACTION');
  const query = useQuery({
    queryKey: ['studentContracts'],
    queryFn: () => studentContractsApi.list(),
    enabled: user?.activeRole === 'STUDENT',
    refetchInterval: current => current.state.data?.content.some(item => isPendingContract(item.status)) ? 10_000 : false,
  });
  const visible = useMemo(() => filterContracts(query.data?.content || [], filter), [query.data?.content, filter]);
  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;
  return <AppShell active="contracts" title="Hợp đồng" role="STUDENT">
    <FlatList
      data={visible}
      keyExtractor={item => item.id}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      contentContainerStyle={styles.content}
      ListHeaderComponent={<>
        <Text style={styles.eyebrow}>HỢP ĐỒNG HỌC TẬP</Text>
        <Text style={styles.title}>Hợp đồng của tôi</Text>
        <Text style={styles.intro}>Dữ liệu được đọc trực tiếp từ hệ thống hợp đồng EduConnect. Mobile không tự thay đổi trạng thái hợp đồng.</Text>
        <Pressable onPress={() => router.push('/(app)/disputes')} style={styles.disputeShortcut}><Scale size={19} color="#8d3948" /><View style={{ flex: 1 }}><Text style={styles.disputeTitle}>Khiếu nại buổi học</Text><Text style={styles.disputeText}>Xem buổi còn hạn, gửi minh chứng và theo dõi phán quyết</Text></View><ChevronRight size={18} color="#8d3948" /></Pressable>
        <View style={styles.filters}>{filters.map(item => <Pressable key={item.key} onPress={() => setFilter(item.key)} style={[styles.filter, filter === item.key && styles.filterActive]}><Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text></Pressable>)}</View>
      </>}
      renderItem={({ item }) => <ContractCard item={item} />}
      ListEmptyComponent={query.isPending
        ? <View style={styles.state}><ActivityIndicator color="#2463ae" /><Text style={styles.stateText}>Đang tải hợp đồng…</Text></View>
        : query.isError
          ? <View style={styles.state}><Text style={styles.errorTitle}>Chưa tải được hợp đồng</Text><Text style={styles.stateText}>{query.error instanceof Error ? query.error.message : 'Vui lòng thử lại.'}</Text><Pressable onPress={() => void query.refetch()} style={styles.retry}><RefreshCw size={16} color="#fff" /><Text style={styles.retryText}>Thử lại</Text></Pressable></View>
          : <View style={styles.state}><FileSignature size={34} color={base.muted} /><Text style={styles.emptyTitle}>Chưa có hợp đồng trong nhóm này</Text><Text style={styles.stateText}>Bạn có thể chọn “Tất cả” để xem toàn bộ lịch sử.</Text></View>}
    />
  </AppShell>;
}

function ContractCard({ item }: { item: AgreementSummary }) {
  const tone = contractStatusTone(item.status);
  return <Pressable onPress={() => router.push({ pathname: '/(app)/contracts/[agreementId]', params: { agreementId: item.id } })} style={styles.card}>
    <View style={styles.cardTop}><View style={[styles.icon, { backgroundColor: tone.background }]}><FileSignature size={22} color={tone.foreground} /></View><View style={styles.cardHeading}><Text numberOfLines={2} style={styles.cardTitle}>{item.className || `Lớp học #${item.classroomId}`}</Text><Text style={styles.tutor}>{item.tutorName || item.tutorEmail || 'Gia sư chưa cập nhật tên'}</Text></View><ChevronRight size={19} color={base.muted} /></View>
    <View style={styles.meta}><View style={[styles.badge, { backgroundColor: tone.background }]}><Text style={[styles.badgeText, { color: tone.foreground }]}>{contractStatusLabel(item.status)}</Text></View>{item.terminationPending ? <Text style={styles.pending}>Đang chờ kết thúc</Text> : null}</View>
    <View style={styles.amountRow}><Text style={styles.amount}>{formatUsdc(item.totalAmountUsdc, item.tokenSymbol)}</Text><Text style={styles.sessions}>{item.settledSessions}/{item.totalSessions} buổi đã quyết toán</Text></View>
  </Pressable>;
}

function isPendingContract(status: string) {
  return ['DRAFT', 'PENDING_TUTOR_ACCEPTANCE', 'PENDING_STUDENT_ACCEPTANCE', 'PREPARING_BLOCKCHAIN', 'WAITING_PAYMENT', 'PAYMENT_CONFIRMING'].includes(status);
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 18, paddingBottom: 42 },
  eyebrow: { color: '#2463ae', fontSize: 11, fontWeight: '900', marginTop: 7 }, title: { color: base.ink, fontSize: 29, fontWeight: '900', marginTop: 7 }, intro: { color: base.muted, lineHeight: 20, marginTop: 8, marginBottom: 17 },
  disputeShortcut: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff0f2', borderWidth: 1, borderColor: '#efb7c0', borderRadius: 10, padding: 13, marginBottom: 15 }, disputeTitle: { color: '#8d3948', fontWeight: '900', fontSize: 13 }, disputeText: { color: '#9c5b66', fontSize: 10, lineHeight: 15, marginTop: 2 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }, filter: { borderWidth: 1, borderColor: base.line, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18 }, filterActive: { backgroundColor: '#2463ae', borderColor: '#2463ae' }, filterText: { color: base.muted, fontSize: 12, fontWeight: '800' }, filterTextActive: { color: '#fff' },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 15, marginBottom: 11 }, cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 }, icon: { width: 43, height: 43, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, cardHeading: { flex: 1 }, cardTitle: { color: base.ink, fontSize: 15, lineHeight: 20, fontWeight: '900' }, tutor: { color: base.muted, fontSize: 12, marginTop: 4 }, meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }, badge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12 }, badgeText: { fontSize: 11, fontWeight: '900' }, pending: { color: '#8b5a15', fontSize: 11, fontWeight: '800' }, amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10, borderTopWidth: 1, borderTopColor: base.line, marginTop: 13, paddingTop: 12 }, amount: { color: base.ink, fontWeight: '900' }, sessions: { color: base.muted, fontSize: 11, textAlign: 'right' },
  state: { alignItems: 'center', padding: 30, gap: 9 }, stateText: { color: base.muted, textAlign: 'center', lineHeight: 19 }, emptyTitle: { color: base.ink, fontWeight: '900', fontSize: 16 }, errorTitle: { color: base.danger, fontWeight: '900', fontSize: 16 }, retry: { marginTop: 6, flexDirection: 'row', gap: 7, alignItems: 'center', backgroundColor: '#2463ae', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 }, retryText: { color: '#fff', fontWeight: '900' },
});
