import React from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarDays, Clock, ExternalLink, MapPin, Share2, Star, Users, Video } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { publicClassesApi } from '../../api/publicClasses';
import { studentLearningApi } from '../../api/studentLearning';
import { useAuth } from '../../auth/AuthProvider';
import { publicWebUrl } from '../../config/runtime';
import { base } from '../../theme/tokens';
import { dateText, findScheduleConflict, moneyText, scheduleText, statusLabel } from '../../utils/studentFormat';
import { ConnectionError } from '../States';

export function ClassDetailScreen({ classId, publicShareId }: { classId?: number; publicShareId?: string }) {
  const { user } = useAuth();
  const detail = useQuery({
    queryKey: ['publicClass', classId || publicShareId],
    queryFn: () => publicShareId ? publicClassesApi.shared(publicShareId) : publicClassesApi.detail(classId!),
    enabled: Boolean(classId || publicShareId),
  });
  const student = user?.activeRole === 'STUDENT';
  const requests = useQuery({ queryKey: ['myEnrollmentRequests'], queryFn: studentLearningApi.requests, enabled: student });
  const schedule = useQuery({ queryKey: ['studentSchedule'], queryFn: studentLearningApi.schedule, enabled: student });
  if (detail.isPending) return <View style={styles.center}><ActivityIndicator color="#2463ae" size="large" /><Text style={styles.muted}>Đang tải chi tiết lớp...</Text></View>;
  if (detail.isError) return <ConnectionError message={detail.error.message} onRetry={() => void detail.refetch()} />;
  const item = detail.data;
  if (!item) return null;
  const myRequest = (requests.data || []).find(request => request.classRoomId === item.id && request.status !== 'CANCELLED');
  const conflict = findScheduleConflict(item.schedules || [], schedule.data?.recurringSchedules || []);
  const address = [user?.addressDetail, user?.commune, user?.province].filter(Boolean).join(', ');
  const missing = student ? [!user?.fullName && 'Họ tên', !user?.phone && 'Số điện thoại', !user?.dateOfBirth && 'Ngày sinh', !address && 'Địa chỉ', !/^0x[a-fA-F0-9]{40}$/.test(user?.walletAddress || '') && 'Ví MetaMask'].filter(Boolean) as string[] : [];
  const openWeb = () => publicWebUrl && Linking.openURL(`${publicWebUrl}/classes/${item.id}`);
  const share = () => Share.share({ message: `${item.name}\n${publicWebUrl}${item.publicShareId ? `/share/classes/${item.publicShareId}` : `/classes/${item.id}`}` });
  return <SafeAreaView style={styles.safe} edges={['top', 'bottom']}><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.nav}><Pressable onPress={() => router.back()}><Text style={styles.back}>← Danh sách lớp</Text></Pressable><Pressable onPress={() => void share()} style={styles.share}><Share2 size={17} color="#2463ae" /><Text style={styles.shareText}>Chia sẻ</Text></Pressable></View>
    <View style={styles.badges}><Text style={styles.badge}>{item.registration?.subjectName || 'Lớp học'}</Text><Text style={styles.mode}>{item.learningMode === 'ONLINE' ? 'ONLINE' : 'TRỰC TIẾP'}</Text></View>
    <Text style={styles.title}>{item.name}</Text><Text style={styles.description}>{item.description || 'Lớp chưa cập nhật mô tả.'}</Text>
    <View style={styles.panel}><Text style={styles.sectionTitle}>Thông tin lớp</Text>
      <Info icon={BookOpen} label="Trình độ" value={item.level?.name || 'Chưa cập nhật'} />
      <Info icon={item.learningMode === 'ONLINE' ? Video : MapPin} label="Hình thức" value={item.learningMode === 'ONLINE' ? 'Trực tuyến' : item.address || 'Chưa cập nhật địa điểm'} />
      <Info icon={CalendarDays} label="Thời gian" value={`${dateText(item.startDate)} – ${dateText(item.endDate)}`} />
      <Info icon={Clock} label="Thời lượng" value={`${item.totalSessions || 0} buổi · ${item.durationPerSessionMinutes || 0} phút/buổi`} />
      <Info icon={Users} label="Sĩ số" value={`${item.acceptedCount || 0}/${item.maxStudents} học viên · còn ${item.availableSlots ?? 0} chỗ`} />
      <Info icon={Star} label="Đánh giá gia sư" value={`${Number(item.averageRating || 0).toFixed(1)}/5 (${item.reviewCount || 0} đánh giá)`} />
    </View>
    <View style={styles.panel}><Text style={styles.sectionTitle}>Lịch học cố định</Text>{item.schedules?.length ? item.schedules.map((slot, index) => <Text key={slot.id || index} style={styles.line}>• {scheduleText(slot.dayOfWeek, slot.startTime, slot.endTime)}</Text>) : <Text style={styles.muted}>Chưa cập nhật lịch học.</Text>}</View>
    {item.topicChips?.length || item.chapters?.length ? <View style={styles.panel}><Text style={styles.sectionTitle}>Nội dung dự kiến</Text>{(item.chapters?.length ? item.chapters.map(chapter => chapter.title) : item.topicChips || []).map((topic, index) => <Text key={`${topic}-${index}`} style={styles.line}>{index + 1}. {topic}</Text>)}</View> : null}
    <View style={styles.tutor}><View style={{ flex: 1 }}><Text style={styles.kicker}>GIA SƯ PHỤ TRÁCH</Text><Text style={styles.tutorName}>{item.tutorFullName || 'Đang cập nhật'}</Text><Text style={styles.muted}>{item.registration?.categoryName || item.registration?.subjectName}</Text></View>{item.tutorProfileId ? <Pressable onPress={() => router.push({ pathname: '/tutors/[id]', params: { id: String(item.tutorProfileId) } })} style={styles.outline}><Text style={styles.outlineText}>Xem hồ sơ</Text></Pressable> : null}</View>
    <View style={styles.pricePanel}><View><Text style={styles.kicker}>HỌC PHÍ</Text><Text style={styles.price}>{moneyText(item.pricePerSession)} / buổi</Text><Text style={styles.muted}>Tổng dự kiến: {moneyText(item.totalPrice)}</Text></View></View>
    {student ? <View style={styles.readiness}><Text style={styles.sectionTitle}>Trạng thái của bạn</Text>
      {requests.isPending || schedule.isPending ? <ActivityIndicator color="#2463ae" /> : null}
      {myRequest ? <><Text style={styles.readyTitle}>{statusLabel(myRequest.status)}</Text>{myRequest.rejectReason ? <Text style={styles.warning}>{myRequest.rejectReason}</Text> : null}</> : <Text style={styles.muted}>Bạn chưa gửi yêu cầu vào lớp này.</Text>}
      {missing.length ? <Text style={styles.warning}>Cần hoàn thiện: {missing.join(', ')}.</Text> : null}
      {conflict ? <Text style={styles.warning}>Lịch này trùng với lớp “{conflict.className || 'đang giữ chỗ'}”. Backend sẽ kiểm tra lại khi đăng ký.</Text> : null}
      <Text style={styles.readOnly}>Mobile hiện đang ở giai đoạn hiển thị dữ liệu an toàn. Bạn có thể tiếp tục đăng ký trên Web.</Text>
      {publicWebUrl ? <Pressable onPress={() => void openWeb()} style={styles.primary}><Text style={styles.primaryText}>Mở lớp trên Web</Text><ExternalLink size={17} color="#fff" /></Pressable> : null}
    </View> : <View style={styles.readiness}><Text style={styles.sectionTitle}>Bạn muốn tham gia lớp?</Text><Pressable onPress={() => router.push({ pathname: '/(auth)/sign-in', params: { returnTo: `/classes/${item.id}` } })} style={styles.primary}><Text style={styles.primaryText}>Đăng nhập Học viên</Text></Pressable></View>}
  </ScrollView></SafeAreaView>;
}

function Info({ icon: Icon, label, value }: { icon: typeof BookOpen; label: string; value: string }) { return <View style={styles.info}><Icon size={18} color="#2463ae" /><View style={{ flex: 1 }}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View></View>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: base.background }, content: { maxWidth: 680, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 45, backgroundColor: base.background }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: base.background },
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }, back: { color: base.muted, fontWeight: '700' }, share: { flexDirection: 'row', gap: 6, alignItems: 'center' }, shareText: { color: '#2463ae', fontWeight: '800' },
  badges: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, badge: { color: '#2463ae', backgroundColor: '#e8f1fb', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 6, fontSize: 11, fontWeight: '800' }, mode: { color: '#237d76', fontSize: 11, fontWeight: '900', paddingVertical: 6 },
  title: { color: base.ink, fontSize: 29, lineHeight: 36, fontWeight: '900', marginTop: 13 }, description: { color: base.muted, lineHeight: 22, marginTop: 10, marginBottom: 18 },
  panel: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 17, marginBottom: 12 }, sectionTitle: { color: base.ink, fontSize: 17, fontWeight: '900', marginBottom: 12 },
  info: { flexDirection: 'row', gap: 11, alignItems: 'center', borderTopWidth: 1, borderTopColor: base.line, paddingVertical: 11 }, infoLabel: { color: base.muted, fontSize: 11 }, infoValue: { color: base.ink, fontWeight: '700', marginTop: 3 }, line: { color: base.ink, lineHeight: 23, marginBottom: 4 }, muted: { color: base.muted, lineHeight: 20 },
  tutor: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 17, marginBottom: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }, kicker: { color: base.muted, fontSize: 10, fontWeight: '900' }, tutorName: { color: base.ink, fontSize: 18, fontWeight: '900', marginTop: 5 }, outline: { borderWidth: 1, borderColor: '#2463ae', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 }, outlineText: { color: '#2463ae', fontWeight: '800', fontSize: 12 },
  pricePanel: { backgroundColor: '#e8f1fb', borderRadius: 9, padding: 17, marginBottom: 12 }, price: { color: '#2463ae', fontWeight: '900', fontSize: 21, marginVertical: 5 },
  readiness: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 17, gap: 10 }, readyTitle: { color: base.success, fontWeight: '900' }, warning: { color: '#8b5a15', backgroundColor: '#fff6e6', padding: 11, borderRadius: 7, lineHeight: 19 }, readOnly: { color: base.muted, fontSize: 12, lineHeight: 19 },
  primary: { minHeight: 49, backgroundColor: '#2463ae', borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 14 }, primaryText: { color: '#fff', fontWeight: '900' },
});
