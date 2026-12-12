import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { BookOpen, CalendarDays, ChevronRight, ExternalLink, MapPin, Users } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../src/auth/AuthProvider';
import { tutorLearningApi, type TutorClass } from '../../src/api/tutorLearning';
import { AppShell } from '../../src/components/AppShell';
import { base, themeForRole } from '../../src/theme/tokens';
import { dateText, scheduleText, statusLabel } from '../../src/utils/studentFormat';
import { publicWebUrl } from '../../src/config/runtime';

const filters = ['ALL', 'ACTIVE', 'PUBLISHED', 'LOCKED', 'COMPLETED'] as const;

export default function TutorTeaching() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<(typeof filters)[number]>('ALL');
  const query = useQuery({ queryKey: ['tutorClasses'], queryFn: tutorLearningApi.classes, enabled: user?.activeRole === 'TUTOR' });
  const items = useMemo(() => (query.data || []).filter(item => filter === 'ALL' || item.status === filter), [filter, query.data]);
  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'TUTOR') return <Redirect href="/(app)" />;
  const theme = themeForRole('TUTOR');
  return <AppShell active="teaching" title="Lớp giảng dạy" role="TUTOR"><FlatList
    data={items}
    keyExtractor={item => String(item.id)}
    refreshing={query.isRefetching}
    onRefresh={() => void query.refetch()}
    contentContainerStyle={styles.content}
    ListHeaderComponent={<>
      <Text style={[styles.eyebrow, { color: theme.primary }]}>KHÔNG GIAN GIA SƯ</Text>
      <Text style={styles.heading}>Lớp giảng dạy</Text>
      <Text style={styles.intro}>Điểm danh, giao bài bằng ảnh hoặc file và chấm bài trên cùng dữ liệu với Web.</Text>
      <View style={styles.webNote}><Text style={styles.webNoteTitle}>Mobile dành cho thao tác dạy học cơ bản</Text><Text style={styles.webNoteText}>Quản lý giáo trình, tài liệu nâng cao, bảng điểm toàn lớp, AI gợi ý nhận xét và cấu hình lớp chi tiết được thực hiện trên Web.</Text>{publicWebUrl ? <Pressable onPress={() => void Linking.openURL(`${publicWebUrl}/dashboard?tab=homework`)} style={styles.webButton}><ExternalLink size={15} color="#0f766e" /><Text style={styles.webButtonText}>Mở quản lý nâng cao trên Web</Text></Pressable> : null}</View>
      <View style={styles.filters}>{filters.map(value => <Pressable key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && { backgroundColor: theme.primary, borderColor: theme.primary }]}><Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{filterLabel(value)}</Text></Pressable>)}</View>
      {query.isPending ? <ActivityIndicator color={theme.primary} style={{ margin: 26 }} /> : null}
      {query.isError ? <View style={styles.errorBox}><Text style={styles.error}>{query.error.message}</Text><Pressable onPress={() => void query.refetch()}><Text style={[styles.retry, { color: theme.primary }]}>Thử lại</Text></Pressable></View> : null}
    </>}
    ListEmptyComponent={!query.isPending && !query.isError ? <View style={styles.empty}><BookOpen size={28} color={base.muted} /><Text style={styles.emptyTitle}>Chưa có lớp phù hợp</Text><Text style={styles.meta}>Kéo xuống để làm mới hoặc đổi bộ lọc.</Text></View> : null}
    renderItem={({ item }) => <ClassCard item={item} color={theme.primary} />}
  /></AppShell>;
}

function ClassCard({ item, color }: { item: TutorClass; color: string }) {
  return <Pressable onPress={() => router.push({ pathname: '/(app)/tutor-classes/[classId]', params: { classId: String(item.id) } })} style={styles.card}>
    <View style={styles.cardTop}><View style={{ flex: 1 }}><Text style={[styles.status, { color }]}>{statusLabel(item.status)}</Text><Text style={styles.title}>{item.name}</Text><Text style={styles.subject}>{item.registration?.subjectName || item.level?.name || 'Môn học'}</Text></View><ChevronRight size={20} color={base.muted} /></View>
    <View style={styles.metaRow}><CalendarDays size={15} color={base.muted} /><Text style={styles.meta}>{dateText(item.startDate)} – {dateText(item.endDate)}</Text></View>
    <View style={styles.metaRow}><Users size={15} color={base.muted} /><Text style={styles.meta}>{item.acceptedCount || 0}/{item.maxStudents || 0} học viên · {item.completedSessionCount || 0}/{item.totalSessions || 0} buổi hoàn tất</Text></View>
    <View style={styles.metaRow}><MapPin size={15} color={base.muted} /><Text style={styles.meta}>{item.learningMode === 'ONLINE' ? 'Trực tuyến' : item.address || 'Dạy trực tiếp'}</Text></View>
    {item.schedules?.slice(0, 3).map((slot, index) => <Text key={slot.id || index} style={styles.schedule}>• {scheduleText(slot.dayOfWeek, slot.startTime, slot.endTime)}</Text>)}
  </Pressable>;
}

function filterLabel(value: string) { return ({ ALL: 'Tất cả', ACTIVE: 'Đang học', PUBLISHED: 'Đang tuyển', LOCKED: 'Đã khóa', COMPLETED: 'Hoàn tất' } as Record<string, string>)[value] || value; }

const styles = StyleSheet.create({
  content: { maxWidth: 680, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 42, flexGrow: 1 },
  eyebrow: { fontSize: 11, fontWeight: '900', marginTop: 8 }, heading: { color: base.ink, fontSize: 28, fontWeight: '900', marginTop: 6 }, intro: { color: base.muted, lineHeight: 20, marginTop: 7, marginBottom: 14 },
  webNote: { backgroundColor: '#eef8f6', borderLeftWidth: 4, borderLeftColor: '#0f766e', borderRadius: 8, padding: 13, marginBottom: 14 }, webNoteTitle: { color: '#0f766e', fontWeight: '900' }, webNoteText: { color: '#366d69', fontSize: 11, lineHeight: 17, marginTop: 4 }, webButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8 }, webButtonText: { color: '#0f766e', fontWeight: '900', fontSize: 12 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 }, filter: { borderWidth: 1, borderColor: base.line, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#fff' }, filterText: { color: base.ink, fontSize: 11, fontWeight: '700' }, filterTextActive: { color: '#fff', fontWeight: '900' },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 16, marginBottom: 11, gap: 7 }, cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 }, status: { fontSize: 10, fontWeight: '900' }, title: { color: base.ink, fontSize: 18, lineHeight: 24, fontWeight: '900', marginTop: 4 }, subject: { color: base.muted, fontSize: 12, marginTop: 3 }, metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 }, meta: { color: base.muted, fontSize: 12, lineHeight: 18, flex: 1 }, schedule: { color: base.ink, fontSize: 12, marginLeft: 22 },
  errorBox: { backgroundColor: '#fff0f2', borderRadius: 8, padding: 14, marginBottom: 12 }, error: { color: base.danger, lineHeight: 19 }, retry: { fontWeight: '900', marginTop: 8 }, empty: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 22, alignItems: 'center', gap: 7 }, emptyTitle: { color: base.ink, fontWeight: '900', fontSize: 16 },
});
