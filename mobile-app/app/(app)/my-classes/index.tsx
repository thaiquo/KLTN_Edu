import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { BookOpen, CalendarDays, ChevronRight, Clock3, Radio, Send, UserRound } from 'lucide-react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../src/auth/AuthProvider';
import { studentLearningApi, type EnrollmentRequest, type ScheduleSession } from '../../../src/api/studentLearning';
import type { PublicClassDetail } from '../../../src/api/publicClasses';
import { AppShell } from '../../../src/components/AppShell';
import { base } from '../../../src/theme/tokens';
import { dateText, dateTimeText, moneyText, statusLabel, timeText } from '../../../src/utils/studentFormat';
import {
  compareStudentClassPriority,
  getStudentClassTiming,
  isSubmittedStudentRequest,
  studentClassCategory,
  type StudentClassCategory,
  type StudentClassTiming,
} from '../../../src/utils/studentClasses';

type Filter = 'ENROLLED' | 'COMPLETED' | 'REQUEST' | 'HISTORY' | 'ALL';
type Item = {
  id: number;
  classRoomId: number;
  name: string;
  tutor?: string | null;
  status: string;
  classStatus?: string | null;
  category: StudentClassCategory;
  isEnrollmentRequest: boolean;
  agreementId?: string | null;
  updatedAt?: string | null;
  rejectReason?: string | null;
  terminationCutoffSession?: number | null;
  classroom?: PublicClassDetail;
  timing?: StudentClassTiming;
};

export default function MyClasses() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>('ENROLLED');
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const requests = useQuery({ queryKey: ['myEnrollmentRequests'], queryFn: studentLearningApi.requests, enabled: user?.activeRole === 'STUDENT' });
  const classes = useQuery({ queryKey: ['studentClasses'], queryFn: studentLearningApi.classes, enabled: user?.activeRole === 'STUDENT' });
  const schedule = useQuery({ queryKey: ['studentSchedule'], queryFn: studentLearningApi.schedule, enabled: user?.activeRole === 'STUDENT' });
  const cancelRequest = useMutation({
    mutationFn: studentLearningApi.cancelRequest,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['myEnrollmentRequests'] }),
        queryClient.invalidateQueries({ queryKey: ['studentSchedule'] }),
      ]);
    },
    onError: (error) => Alert.alert('Không thể thu hồi yêu cầu', error.message),
  });

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const items = useMemo(() => {
    const sessions = schedule.data?.upcomingSessions || schedule.data?.sessions || [];
    const byClass = groupSessions(sessions);
    return combine(requests.data || [], classes.data || []).map(item => ({
      ...item,
      timing: item.category === 'ENROLLED' ? getStudentClassTiming({
        sessions: byClass.get(item.classRoomId) || [],
        classStatus: item.classStatus,
        terminationCutoffSession: item.terminationCutoffSession,
        now: currentTime,
      }) : { isLive: false },
    }));
  }, [requests.data, classes.data, schedule.data, currentTime]);

  const counts = useMemo(() => ({
    ENROLLED: items.filter(item => item.category === 'ENROLLED').length,
    COMPLETED: items.filter(item => item.category === 'COMPLETED').length,
    REQUEST: items.filter(isSentRequest).length,
    HISTORY: items.filter(item => item.category === 'HISTORY' && !isSentRequest(item)).length,
    ALL: items.length,
  }), [items]);

  const visible = useMemo(() => items
    .filter(item => matchesFilter(item, filter))
    .sort(compareStudentClassPriority), [items, filter]);
  const liveItems = useMemo(() => items.filter(item => item.category === 'ENROLLED' && item.timing?.isLive), [items]);
  const loading = requests.isPending || classes.isPending;
  const primaryError = requests.error || classes.error;

  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;

  const filters: Array<{ key: Filter; label: string }> = [
    { key: 'ENROLLED', label: 'Đang học' },
    { key: 'COMPLETED', label: 'Đã hoàn thành' },
    { key: 'REQUEST', label: 'Yêu cầu tham gia' },
    { key: 'HISTORY', label: 'Lịch sử' },
    { key: 'ALL', label: 'Tất cả' },
  ];

  const refresh = () => {
    void requests.refetch();
    void classes.refetch();
    void schedule.refetch();
  };

  return <AppShell active="learning" title="Lớp của tôi" role="STUDENT"><FlatList
    data={visible}
    keyExtractor={item => `${item.id}-${item.classRoomId}`}
    contentContainerStyle={styles.content}
    refreshing={requests.isRefetching || classes.isRefetching || schedule.isRefetching}
    onRefresh={refresh}
    renderItem={({ item }) => <ClassItem
      item={item}
      cancelling={cancelRequest.isPending && cancelRequest.variables === item.id}
      onWithdraw={() => confirmWithdraw(item, requestId => cancelRequest.mutate(requestId))}
    />}
    ListHeaderComponent={<>
      <Pressable onPress={() => router.back()}><Text style={styles.back}>← Học tập</Text></Pressable>
      <Text style={styles.eyebrow}>LỚP HỌC CỦA TÔI</Text>
      <Text style={styles.heading}>Không gian học tập</Text>
      <Text style={styles.intro}>Ưu tiên lớp đang học và buổi sắp diễn ra. Yêu cầu tham gia được theo dõi ở nhóm riêng.</Text>
      {liveItems.length ? <LiveBanner items={liveItems} onShowAll={() => setFilter('ENROLLED')} /> : null}
      <View style={styles.filters}>{filters.map(item => <Pressable key={item.key} onPress={() => setFilter(item.key)} style={[styles.filter, filter === item.key && styles.filterActive]}>
        <Text style={filter === item.key ? styles.filterTextActive : styles.filterText}>{item.label} ({counts[item.key]})</Text>
      </Pressable>)}</View>
      {primaryError ? <View style={styles.notice}><Text style={styles.error}>{primaryError.message}</Text><Pressable onPress={refresh}><Text style={styles.retry}>Thử lại</Text></Pressable></View> : null}
      {schedule.isError ? <View style={styles.scheduleWarning}><Text style={styles.warningText}>Chưa tải được lịch nên trạng thái “đang diễn ra” có thể chưa hiển thị.</Text><Pressable onPress={() => void schedule.refetch()}><Text style={styles.retry}>Tải lại lịch</Text></Pressable></View> : null}
      {loading ? <ActivityIndicator color="#2463ae" style={{ margin: 28 }} /> : null}
      <Text style={styles.count}>{loading ? 'Đang tải...' : `${visible.length} ${filter === 'REQUEST' ? 'yêu cầu' : 'lớp'}`}</Text>
    </>}
    ListEmptyComponent={!loading && !primaryError ? <View style={styles.notice}><BookOpen size={25} color={base.muted} /><Text style={styles.emptyTitle}>{emptyText(filter)}</Text><Pressable onPress={() => router.push('/classes')}><Text style={styles.retry}>Khám phá lớp học</Text></Pressable></View> : null}
  /></AppShell>;
}

function ClassItem({ item, cancelling, onWithdraw }: { item: Item; cancelling: boolean; onWithdraw: () => void }) {
  const live = Boolean(item.timing?.isLive);
  return <Pressable
    onPress={() => router.push({ pathname: '/(app)/my-classes/[classId]', params: { classId: String(item.classRoomId) } })}
    style={[styles.card, live && styles.liveCard]}
  >
    {live ? <PulseNotice text={item.timing?.reason || 'Buổi học đang diễn ra'} /> : null}
    <View style={styles.cardTop}>
      <View style={[styles.statusBadge, badgeStyle(item.category)]}><Text style={[styles.status, badgeTextStyle(item.category)]}>{displayStatus(item)}</Text></View>
      <ChevronRight size={18} color={live ? base.success : base.muted} />
    </View>
    <Text style={styles.name}>{item.name}</Text>
    <View style={styles.meta}><UserRound size={14} color={base.muted} /><Text style={styles.metaText}>{item.tutor || 'Gia sư đang cập nhật'}</Text></View>
    {item.timing?.currentSession ? <SessionLine session={item.timing.currentSession as ScheduleSession} live /> : null}
    {!live && item.timing?.nextSession ? <SessionLine session={item.timing.nextSession as ScheduleSession} /> : null}
    {item.classroom?.startDate ? <View style={styles.meta}><CalendarDays size={14} color={base.muted} /><Text style={styles.metaText}>Từ {dateText(item.classroom.startDate)} · {item.classroom.totalSessions || 0} buổi</Text></View> : null}
    {item.classroom?.pricePerSession != null ? <Text style={styles.price}>{moneyText(item.classroom.pricePerSession)} / buổi</Text> : null}
    {isSentRequest(item) ? <View style={[styles.requestLine, isLockedPending(item) && styles.lockedRequestLine]}><Send size={13} color={isLockedPending(item) ? base.danger : '#76520b'} /><Text style={[styles.requestText, isLockedPending(item) && styles.lockedRequestText]}>{requestMessage(item)}</Text></View> : null}
    {item.rejectReason ? <Text style={styles.reject}>Lý do: {item.rejectReason}</Text> : null}
    {normalizeStatus(item.status) === 'PENDING' ? <Pressable disabled={cancelling} onPress={(event) => { event.stopPropagation(); onWithdraw(); }} style={[styles.withdrawButton, cancelling && styles.disabledButton]}><Text style={styles.withdrawText}>{cancelling ? 'Đang thu hồi...' : 'Thu hồi yêu cầu'}</Text></Pressable> : null}
    {item.updatedAt ? <Text style={styles.time}>Cập nhật: {dateTimeText(item.updatedAt)}</Text> : null}
  </Pressable>;
}

function SessionLine({ session, live = false }: { session: ScheduleSession; live?: boolean }) {
  return <View style={[styles.sessionLine, live && styles.liveSessionLine]}>
    <Clock3 size={15} color={live ? '#08704f' : '#2463ae'} />
    <View style={{ flex: 1 }}>
      <Text style={[styles.sessionTitle, live && styles.liveSessionText]}>{live ? 'Vào học ngay' : 'Buổi học tiếp theo'}</Text>
      <Text style={styles.metaText}>{dateText(session.sessionDate)} · {timeText(session.startTime)}–{timeText(session.endTime)}{session.sequenceNumber ? ` · Buổi ${session.sequenceNumber}` : ''}</Text>
    </View>
  </View>;
}

function LiveBanner({ items, onShowAll }: { items: Item[]; onShowAll: () => void }) {
  const first = items[0];
  return <View style={styles.liveBanner}>
    <PulseDot />
    <View style={{ flex: 1 }}><Text style={styles.liveBannerLabel}>ĐANG DIỄN RA</Text><Text style={styles.liveBannerTitle}>{items.length === 1 ? `Lớp “${first.name}” đang đến giờ học` : `${items.length} lớp đang diễn ra ngay lúc này`}</Text><Text style={styles.liveBannerText}>Lớp được tự động đưa lên đầu để bạn không bỏ lỡ buổi học và điểm danh.</Text></View>
    <Pressable onPress={() => items.length === 1 ? router.push({ pathname: '/(app)/my-classes/[classId]', params: { classId: String(first.classRoomId) } }) : onShowAll()} style={styles.liveButton}><Text style={styles.liveButtonText}>{items.length === 1 ? 'Vào lớp' : 'Xem lớp'}</Text></Pressable>
  </View>;
}

function PulseNotice({ text }: { text: string }) { return <View style={styles.pulseNotice}><PulseDot small /><Text style={styles.pulseNoticeText}>{text}</Text></View>; }
function PulseDot({ small = false }: { small?: boolean }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.25, duration: 650, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return <Animated.View style={[styles.pulseDot, small && styles.pulseDotSmall, { opacity }]}><Radio size={small ? 13 : 18} color="#fff" /></Animated.View>;
}

function combine(requests: EnrollmentRequest[], classes: PublicClassDetail[]): Item[] {
  const classMap = new Map(classes.map(item => [item.id, item]));
  const result: Item[] = requests.map(request => {
    const classroom = classMap.get(request.classRoomId);
    const classStatus = request.classRoomStatus || classroom?.status;
    return {
      id: request.id,
      classRoomId: request.classRoomId,
      name: request.className || classroom?.name || `Lớp #${request.classRoomId}`,
      tutor: request.tutorFullName || classroom?.tutorFullName,
      status: request.status,
      classStatus,
      category: studentClassCategory({ requestStatus: request.status, classStatus, isEnrollmentRequest: true }),
      isEnrollmentRequest: true,
      agreementId: request.agreementId,
      updatedAt: request.updatedAt || request.createdAt,
      rejectReason: request.rejectReason,
      terminationCutoffSession: request.terminationCutoffSession,
      classroom,
    };
  });
  classes.forEach(classroom => {
    if (result.some(item => item.classRoomId === classroom.id)) return;
    const status = classroom.status === 'COMPLETED' ? 'COMPLETED' : 'ENROLLED';
    result.push({
      id: -classroom.id,
      classRoomId: classroom.id,
      name: classroom.name,
      tutor: classroom.tutorFullName,
      status,
      classStatus: classroom.status,
      category: studentClassCategory({ requestStatus: status, classStatus: classroom.status, isEnrollmentRequest: false }),
      isEnrollmentRequest: false,
      updatedAt: classroom.createdAt,
      terminationCutoffSession: classroom.terminationCutoffSession,
      classroom,
    });
  });
  return result;
}

function groupSessions(sessions: ScheduleSession[]) {
  const result = new Map<number, ScheduleSession[]>();
  sessions.forEach(session => result.set(session.classRoomId, [...(result.get(session.classRoomId) || []), session]));
  return result;
}
function normalizeStatus(value?: string | null) { return String(value || '').trim().toUpperCase(); }
function isSentRequest(item: Item) {
  return isSubmittedStudentRequest({
    requestStatus: item.status,
    classStatus: item.classStatus,
    agreementId: item.agreementId,
    isEnrollmentRequest: item.isEnrollmentRequest,
  });
}
function matchesFilter(item: Item, filter: Filter) {
  if (filter === 'ALL') return true;
  if (filter === 'REQUEST') return isSentRequest(item);
  if (filter === 'HISTORY') return item.category === 'HISTORY' && !isSentRequest(item);
  return item.category === filter;
}
function isLockedPending(item: Item) { return normalizeStatus(item.status) === 'PENDING' && normalizeStatus(item.classStatus) === 'LOCKED'; }
function requestMessage(item: Item) {
  if (isLockedPending(item)) return 'Lớp đã khóa · Yêu cầu không thể được duyệt. Hãy thu hồi để giải phóng lịch giữ chỗ.';
  const messages: Record<string, string> = {
    PENDING: 'Đã gửi · Đang chờ gia sư duyệt. Bạn có thể thu hồi.',
    ACCEPTED: 'Đã duyệt · Chờ hoàn tất hợp đồng và ký quỹ.',
    REJECTED: 'Gia sư đã từ chối yêu cầu.',
    EXPIRED: 'Yêu cầu đã hết hạn.',
    CANCELLED: item.rejectReason ? 'Yêu cầu đã được hệ thống đóng.' : 'Bạn đã thu hồi yêu cầu.',
  };
  return messages[normalizeStatus(item.status)] || `Yêu cầu tham gia · ${statusLabel(item.status)}`;
}
function confirmWithdraw(item: Item, withdraw: (requestId: number) => void) {
  Alert.alert('Thu hồi yêu cầu?', `Yêu cầu tham gia lớp “${item.name}” sẽ được hủy. Bạn có thể gửi lại sau nếu lớp vẫn mở tuyển sinh.`, [
    { text: 'Giữ lại', style: 'cancel' },
    { text: 'Thu hồi', style: 'destructive', onPress: () => withdraw(item.id) },
  ]);
}
function displayStatus(item: Item) { if (item.category === 'COMPLETED') return 'Đã hoàn thành'; if (item.category === 'ENROLLED') return 'Đang học'; return statusLabel(item.status); }
function emptyText(filter: Filter) { const values: Record<Filter, string> = { ENROLLED: 'Bạn chưa có lớp đang học', COMPLETED: 'Chưa có lớp đã hoàn thành', REQUEST: 'Bạn chưa gửi yêu cầu tham gia lớp nào', HISTORY: 'Chưa có lịch sử lớp học', ALL: 'Chưa có dữ liệu lớp học' }; return values[filter]; }
function badgeStyle(category: StudentClassCategory) { if (category === 'ENROLLED') return styles.enrolledBadge; if (category === 'COMPLETED') return styles.completedBadge; if (category === 'REQUEST') return styles.requestBadge; return styles.historyBadge; }
function badgeTextStyle(category: StudentClassCategory) { if (category === 'ENROLLED') return styles.enrolledText; if (category === 'COMPLETED') return styles.completedText; if (category === 'REQUEST') return styles.requestBadgeText; return styles.historyText; }

const styles = StyleSheet.create({
  content: { maxWidth: 620, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 38, flexGrow: 1 },
  back: { color: base.muted, fontWeight: '700', marginBottom: 20 }, eyebrow: { color: '#2463ae', fontSize: 11, fontWeight: '900' }, heading: { color: base.ink, fontSize: 27, fontWeight: '900', marginTop: 6 }, intro: { color: base.muted, lineHeight: 20, marginTop: 7, marginBottom: 16 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 15 }, filter: { borderWidth: 1, borderColor: base.line, borderRadius: 8, backgroundColor: '#fff', paddingHorizontal: 11, paddingVertical: 9 }, filterActive: { backgroundColor: '#2463ae', borderColor: '#2463ae' }, filterText: { color: base.ink, fontWeight: '700', fontSize: 12 }, filterTextActive: { color: '#fff', fontWeight: '800', fontSize: 12 }, count: { color: base.ink, fontWeight: '900', fontSize: 17, marginBottom: 11 },
  liveBanner: { flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 12, padding: 14, marginBottom: 14, backgroundColor: '#08704f', borderWidth: 2, borderColor: '#12a373' }, liveBannerLabel: { color: '#baf7df', fontSize: 10, fontWeight: '900', letterSpacing: 1 }, liveBannerTitle: { color: '#fff', fontWeight: '900', fontSize: 15, marginTop: 2 }, liveBannerText: { color: '#d7f8eb', fontSize: 11, lineHeight: 16, marginTop: 3 }, liveButton: { backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9 }, liveButtonText: { color: '#08704f', fontSize: 11, fontWeight: '900' },
  pulseDot: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#e1455d', alignItems: 'center', justifyContent: 'center' }, pulseDotSmall: { width: 24, height: 24, borderRadius: 12 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 16, marginBottom: 11, gap: 8 }, liveCard: { borderWidth: 2, borderColor: '#12a373', backgroundColor: '#f0fff8', shadowColor: '#08704f', shadowOpacity: 0.2, shadowRadius: 8, elevation: 5 }, cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pulseNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#08704f', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 7 }, pulseNoticeText: { color: '#fff', fontSize: 11, fontWeight: '900', textTransform: 'uppercase', flex: 1 },
  statusBadge: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6 }, status: { fontSize: 11, fontWeight: '900' }, enrolledBadge: { backgroundColor: '#e5f8f0' }, enrolledText: { color: '#08704f' }, completedBadge: { backgroundColor: '#e8f1fb' }, completedText: { color: '#2463ae' }, requestBadge: { backgroundColor: '#fff4d8' }, requestBadgeText: { color: '#76520b' }, historyBadge: { backgroundColor: '#f0f2f4' }, historyText: { color: '#586671' },
  name: { color: base.ink, fontSize: 18, lineHeight: 24, fontWeight: '900' }, meta: { flexDirection: 'row', gap: 7, alignItems: 'center' }, metaText: { color: base.muted, fontSize: 12, lineHeight: 17 }, price: { color: base.ink, fontWeight: '800' }, reject: { color: base.danger, backgroundColor: '#fff0f2', borderRadius: 6, padding: 9, fontSize: 12 }, time: { color: base.muted, fontSize: 10 },
  sessionLine: { flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 8, backgroundColor: '#eef5fc', padding: 10 }, liveSessionLine: { backgroundColor: '#dff8ed' }, sessionTitle: { color: '#2463ae', fontSize: 12, fontWeight: '900' }, liveSessionText: { color: '#08704f' }, requestLine: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff8e7', borderRadius: 7, padding: 9 }, requestText: { color: '#76520b', fontSize: 11, fontWeight: '800', flex: 1 }, lockedRequestLine: { backgroundColor: '#fff0f2' }, lockedRequestText: { color: base.danger }, withdrawButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: '#efb7c0', backgroundColor: '#fff0f2' }, withdrawText: { color: base.danger, fontSize: 12, fontWeight: '900' }, disabledButton: { opacity: 0.55 },
  notice: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 18, gap: 8, marginBottom: 12 }, scheduleWarning: { backgroundColor: '#fff8e7', borderRadius: 8, padding: 12, gap: 6, marginBottom: 12 }, warningText: { color: '#76520b', fontSize: 12 }, error: { color: base.danger }, retry: { color: '#2463ae', fontWeight: '800' }, emptyTitle: { color: base.ink, fontWeight: '800' },
});
