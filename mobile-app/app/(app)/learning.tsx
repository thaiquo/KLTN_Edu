import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { BookOpen, CalendarDays, ChevronRight, ClipboardList, GraduationCap } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../src/auth/AuthProvider';
import { studentLearningApi } from '../../src/api/studentLearning';
import { studentHomeworkApi } from '../../src/api/studentHomework';
import { AppShell } from '../../src/components/AppShell';
import { base } from '../../src/theme/tokens';

export default function StudentLearningHub() {
  const { user } = useAuth();
  const requests = useQuery({ queryKey: ['myEnrollmentRequests'], queryFn: studentLearningApi.requests, enabled: user?.activeRole === 'STUDENT' });
  const classes = useQuery({ queryKey: ['studentClasses'], queryFn: studentLearningApi.classes, enabled: user?.activeRole === 'STUDENT' });
  const schedule = useQuery({ queryKey: ['studentSchedule'], queryFn: studentLearningApi.schedule, enabled: user?.activeRole === 'STUDENT' });
  const homework = useQuery({ queryKey: ['studentHomework'], queryFn: studentHomeworkApi.overview, enabled: user?.activeRole === 'STUDENT' });
  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;
  const pending = (requests.data || []).filter(item => ['PENDING', 'ACCEPTED'].includes(item.status)).length;
  const activeClasses = (classes.data || []).filter(item => ['PUBLISHED', 'LOCKED'].includes(item.status)).length;
  const upcoming = (schedule.data?.sessions || []).filter(item => item.status !== 'COMPLETED' && item.status !== 'CANCELLED').length;
  const todo = (homework.data || []).filter(item => ['TODO', 'OVERDUE', 'LOCKED'].includes(item.status)).length;
  const partialErrors = [requests, classes, schedule, homework].filter(item => item.isError).length;
  return <AppShell active="learning" title="Học tập" role="STUDENT"><ScrollView contentContainerStyle={styles.content} refreshControl={undefined}>
    <Text style={styles.eyebrow}>KHÔNG GIAN HỌC VIÊN</Text><Text style={styles.title}>Học tập của tôi</Text><Text style={styles.intro}>Theo dõi yêu cầu, lớp học, lịch và bài tập từ dữ liệu EduConnect.</Text>
    {partialErrors ? <View style={styles.warning}><Text style={styles.warningTitle}>Một phần dữ liệu chưa tải được</Text><Text style={styles.warningText}>Bạn vẫn có thể mở từng mục và thử tải lại. Không có giá trị lỗi nào bị hiển thị thành số 0.</Text></View> : null}
    <View style={styles.stats}><Stat value={requests.isPending ? '…' : pending} label="Yêu cầu chờ" /><Stat value={classes.isPending ? '…' : activeClasses} label="Lớp đang học" /><Stat value={schedule.isPending ? '…' : upcoming} label="Buổi sắp tới" /><Stat value={homework.isPending ? '…' : todo} label="Bài cần làm" /></View>
    <Text style={styles.section}>Quản lý học tập</Text>
    <Row icon={GraduationCap} title="Lớp học & yêu cầu" detail="Trạng thái đăng ký, lớp đang học và lịch sử" onPress={() => router.push('/(app)/my-classes')} />
    <Row icon={CalendarDays} title="Lịch học" detail="Lịch tuần, lịch cố định và toàn bộ buổi học" onPress={() => router.push('/(app)/schedule')} />
    <Row icon={ClipboardList} title="Bài tập" detail="Đề bài, hạn nộp, bài đã nộp, điểm và nhận xét" onPress={() => router.push('/(app)/homework')} />
    <Row icon={BookOpen} title="Khám phá lớp mới" detail="Tìm và xem chi tiết lớp đang tuyển sinh" onPress={() => router.push('/classes')} />
  </ScrollView></AppShell>;
}

function Stat({ value, label }: { value: number | string; label: string }) { return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>; }
function Row({ icon: Icon, title, detail, onPress }: { icon: typeof BookOpen; title: string; detail: string; onPress: () => void }) { return <Pressable onPress={onPress} style={styles.row}><Icon size={22} color="#2463ae" /><View style={{ flex: 1 }}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.rowDetail}>{detail}</Text></View><ChevronRight size={18} color={base.muted} /></Pressable>; }
const styles = StyleSheet.create({
  content: { maxWidth: 620, width: '100%', alignSelf: 'center', padding: 19, paddingBottom: 40 }, eyebrow: { color: '#2463ae', fontSize: 11, fontWeight: '900', marginTop: 8 }, title: { color: base.ink, fontSize: 29, fontWeight: '900', marginTop: 7 }, intro: { color: base.muted, lineHeight: 21, marginTop: 8, marginBottom: 20 },
  warning: { backgroundColor: '#fff6e6', borderRadius: 8, padding: 14, marginBottom: 14 }, warningTitle: { color: '#8b5a15', fontWeight: '900' }, warningText: { color: '#8b5a15', fontSize: 12, lineHeight: 18, marginTop: 4 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 27 }, stat: { width: '48%', flexGrow: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 14 }, statValue: { color: '#2463ae', fontSize: 23, fontWeight: '900' }, statLabel: { color: base.muted, fontSize: 11, marginTop: 4 }, section: { color: base.ink, fontSize: 18, fontWeight: '900', marginBottom: 12 },
  row: { minHeight: 76, backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 15, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 13 }, rowTitle: { color: base.ink, fontWeight: '900', fontSize: 15 }, rowDetail: { color: base.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
});
