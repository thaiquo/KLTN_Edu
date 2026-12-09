import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { BookOpen, CalendarDays, CheckCircle2, Download, ExternalLink, FileText, LockKeyhole, Scale } from 'lucide-react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../src/auth/AuthProvider';
import { publicClassesApi } from '../../../src/api/publicClasses';
import { studentLearningApi, type ClassSession, type ClassroomMaterial } from '../../../src/api/studentLearning';
import { AppShell } from '../../../src/components/AppShell';
import { ClassReviewCard } from '../../../src/components/classes/ClassReviewCard';
import { base } from '../../../src/theme/tokens';
import { dateText, dateTimeText, scheduleText, statusLabel } from '../../../src/utils/studentFormat';
import { getCheckInAvailability } from '../../../src/utils/studentActions';

export default function MyClassDetail() {
  const { user } = useAuth(); const { classId: raw } = useLocalSearchParams<{ classId: string }>(); const classId = Number(raw); const queryClient = useQueryClient();
  const [downloading, setDownloading] = useState<number | 'syllabus' | null>(null); const [sessionBusy, setSessionBusy] = useState<number | null>(null); const [sessionError, setSessionError] = useState(''); const [meetingLinks, setMeetingLinks] = useState<Record<number, string>>({}); const [now, setNow] = useState(() => new Date());
  const classes = useQuery({ queryKey: ['studentClasses'], queryFn: studentLearningApi.classes, enabled: user?.activeRole === 'STUDENT' });
  const requests = useQuery({ queryKey: ['myEnrollmentRequests'], queryFn: studentLearningApi.requests, enabled: user?.activeRole === 'STUDENT' });
  const classroom = classes.data?.find(item => item.id === classId);
  const publicDetail = useQuery({ queryKey: ['publicClass', classId], queryFn: () => publicClassesApi.detail(classId), enabled: Number.isFinite(classId) && !classes.isPending && !classroom, retry: false });
  const sessions = useQuery({ queryKey: ['classSessions', classId], queryFn: () => studentLearningApi.sessions(classId), enabled: Boolean(classroom) });
  const materials = useQuery({ queryKey: ['classMaterials', classId], queryFn: () => studentLearningApi.materials(classId), enabled: Boolean(classroom) });
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(timer); }, []);
  if (!user) return <Redirect href="/(public)" />; if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;
  const item = classroom || publicDetail.data; const request = requests.data?.find(entry => entry.classRoomId === classId);
  async function openMaterial(material: ClassroomMaterial) {
    setDownloading(material.id);
    try { if (material.externalUrl) await Linking.openURL(material.externalUrl); else { const file = await studentLearningApi.materialDownload(classId, material.id); await Linking.openURL(file.downloadUrl); } } finally { setDownloading(null); }
  }
  async function openSyllabus() { setDownloading('syllabus'); try { const file = await studentLearningApi.syllabusDownload(classId); await Linking.openURL(file.downloadUrl); } finally { setDownloading(null); } }
  async function checkIn(session: ClassSession) {
    setSessionBusy(session.id); setSessionError('');
    try {
      await studentLearningApi.studentCheckIn(session.id);
      const link = classroom?.learningMode === 'ONLINE' ? await studentLearningApi.studentMeetingLink(session.id).catch(() => null) : null;
      if (link?.meetingLink) setMeetingLinks(current => ({ ...current, [session.id]: link.meetingLink! }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['classSessions', classId] }),
        queryClient.invalidateQueries({ queryKey: ['studentHomework'] }),
        queryClient.invalidateQueries({ queryKey: ['studentSchedule'] }),
      ]);
      Alert.alert('Điểm danh thành công', link?.meetingLink ? 'Link phòng học và bài tập của buổi này đã được mở khóa.' : 'Bài tập và nội dung của buổi học đã được mở khóa.');
    } catch (cause) { setSessionError(cause instanceof Error ? cause.message : 'Không thể điểm danh buổi học.'); }
    finally { setSessionBusy(null); }
  }
  async function openMeeting(sessionId: number) {
    setSessionBusy(sessionId); setSessionError('');
    try {
      const cached = meetingLinks[sessionId];
      const result = cached ? { meetingLink: cached } : await studentLearningApi.studentMeetingLink(sessionId);
      if (!result.meetingLink) return Alert.alert('Chưa có link phòng học', 'Gia sư chưa cập nhật link cho lớp này.');
      setMeetingLinks(current => ({ ...current, [sessionId]: result.meetingLink! }));
      await Linking.openURL(result.meetingLink);
    } catch (cause) { setSessionError(cause instanceof Error ? cause.message : 'Không thể mở link phòng học.'); }
    finally { setSessionBusy(null); }
  }
  return <AppShell active="learning" title="Chi tiết lớp" role="STUDENT"><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>← Lớp học của tôi</Text></Pressable>
    {classes.isPending || requests.isPending ? <ActivityIndicator color="#2463ae" style={{ margin: 25 }} /> : null}
    {classroom ? <Pressable onPress={() => router.push({ pathname: '/(app)/disputes', params: { classroomId: String(classId) } })} style={styles.disputeLink}><Scale size={19} color="#8d3948" /><View style={{ flex: 1 }}><Text style={styles.disputeTitle}>Khiếu nại buổi học</Text><Text style={styles.disputeText}>Xem buổi đủ điều kiện và theo dõi đơn của lớp này</Text></View></Pressable> : null}
    {!item && !classes.isPending && !publicDetail.isPending ? <View style={styles.notice}><Text style={styles.error}>Không thể tải chi tiết lớp này. Trạng thái yêu cầu vẫn được giữ bên dưới.</Text></View> : null}
    <Text style={styles.eyebrow}>{statusLabel(request?.status || item?.status)}</Text><Text style={styles.title}>{item?.name || request?.className || `Lớp #${classId}`}</Text><Text style={styles.intro}>Gia sư {item?.tutorFullName || request?.tutorFullName || 'đang cập nhật'}</Text>
    {request?.rejectReason ? <View style={styles.warning}><Text style={styles.warningText}>{request.rejectReason}</Text></View> : null}
    {item ? <><View style={styles.panel}><Text style={styles.section}>Tổng quan</Text><Text style={styles.line}>Môn học: {item.registration?.subjectName || item.level?.name || 'Chưa cập nhật'}</Text><Text style={styles.line}>Thời gian: {dateText(item.startDate)} – {dateText(item.endDate)}</Text><Text style={styles.line}>Tiến độ: {item.completedSessionCount || 0}/{item.totalSessions || 0} buổi hoàn thành</Text>{item.schedules?.map((slot, index) => <Text key={slot.id || index} style={styles.line}>• {scheduleText(slot.dayOfWeek, slot.startTime, slot.endTime)}</Text>)}</View>
      {classroom ? <><View style={styles.panel}><View style={styles.sectionRow}><Text style={styles.section}>Buổi học</Text><CalendarDays size={18} color="#2463ae" /></View><Text style={styles.sessionHint}>Điểm danh chỉ mở đúng ngày và trong khung giờ của buổi học. Backend sẽ kiểm tra lại thời gian chính xác.</Text>{sessionError ? <View style={styles.warning}><Text style={styles.warningText}>{sessionError}</Text></View> : null}{sessions.isPending ? <ActivityIndicator color="#2463ae" /> : sessions.isError ? <Partial text={sessions.error.message} retry={() => void sessions.refetch()} /> : sessions.data?.length ? sessions.data.map(session => { const availability = getCheckInAvailability(session, now); const busy = sessionBusy === session.id; const hasHomework = Boolean(session.assignmentTitle || session.assignmentDescription || session.assignmentFiles?.length || session.assignmentExternalUrl); return <View key={session.id} style={styles.session}><View style={{ flex: 1 }}><Text style={styles.sessionTitle}>Buổi {session.sequenceNumber}: {session.topic || 'Chưa cập nhật chủ đề'}</Text><Text style={styles.meta}>{dateText(session.sessionDate)} · {session.startTime?.slice(0, 5)}–{session.endTime?.slice(0, 5)}</Text><Text style={styles.meta}>{statusLabel(session.status)} · {session.myCheckedIn ? 'Đã điểm danh' : 'Chưa điểm danh'}</Text>{session.myFinalOutcome ? <Text style={styles.outcome}>{statusLabel(session.myFinalOutcome)}</Text> : null}<View style={styles.sessionActions}>{!session.myCheckedIn ? <Pressable disabled={!availability.allowed || busy} onPress={() => void checkIn(session)} style={[styles.sessionButton, (!availability.allowed || busy) && styles.disabledButton]}>{busy ? <ActivityIndicator color="#fff" /> : <><LockKeyhole size={15} color={availability.allowed ? '#fff' : base.muted} /><Text style={[styles.sessionButtonText, !availability.allowed && styles.disabledButtonText]}>{availability.reason}</Text></>}</Pressable> : <><View style={styles.checkedBadge}><CheckCircle2 size={15} color={base.success} /><Text style={styles.checkedText}>Đã điểm danh</Text></View>{classroom.learningMode === 'ONLINE' ? <Pressable disabled={busy} onPress={() => void openMeeting(session.id)} style={styles.outlineButton}>{busy ? <ActivityIndicator color="#2463ae" /> : <><ExternalLink size={15} color="#2463ae" /><Text style={styles.outlineButtonText}>Mở phòng học</Text></>}</Pressable> : null}{hasHomework ? <Pressable onPress={() => router.push('/(app)/homework')} style={styles.outlineButton}><BookOpen size={15} color="#2463ae" /><Text style={styles.outlineButtonText}>Bài tập</Text></Pressable> : null}</>}</View></View></View>; }) : <Text style={styles.meta}>Chưa có buổi học được sinh.</Text>}</View>
        <View style={styles.panel}><View style={styles.sectionRow}><Text style={styles.section}>Tài liệu & giáo trình</Text><BookOpen size={18} color="#2463ae" /></View>{materials.isPending ? <ActivityIndicator color="#2463ae" /> : materials.isError ? <Partial text={materials.error.message} retry={() => void materials.refetch()} /> : materials.data?.length ? materials.data.map(material => <Pressable key={material.id} onPress={() => void openMaterial(material)} style={styles.file}><FileText size={18} color="#2463ae" /><View style={{ flex: 1 }}><Text style={styles.fileTitle}>{material.title || material.fileName}</Text><Text style={styles.meta}>{material.description || material.fileName || 'Tài liệu lớp học'}</Text></View>{downloading === material.id ? <ActivityIndicator color="#2463ae" /> : <Download size={17} color="#2463ae" />}</Pressable>) : <Text style={styles.meta}>Chưa có tài liệu lớp.</Text>}{classroom.syllabusFileUrl ? <Pressable onPress={() => void openSyllabus()} style={styles.syllabus}><Text style={styles.link}>Mở file giáo trình</Text>{downloading === 'syllabus' ? <ActivityIndicator color="#2463ae" /> : <Download size={17} color="#2463ae" />}</Pressable> : <Text style={styles.meta}>Chưa có file giáo trình.</Text>}</View><ClassReviewCard classId={classId} /></> : <View style={styles.notice}><Text style={styles.meta}>Buổi học và tài liệu chỉ mở sau khi enrollment được kích hoạt.</Text></View>}
    </> : null}
    {request?.createdAt ? <View style={styles.infoBox}><Text style={styles.meta}>Yêu cầu tham gia được tạo lúc {dateTimeText(request.createdAt)}</Text></View> : null}
  </ScrollView></AppShell>;
}

function Partial({ text, retry }: { text: string; retry: () => void }) { return <View style={styles.partial}><Text style={styles.error}>{text}</Text><Pressable onPress={retry}><Text style={styles.link}>Thử lại</Text></Pressable></View>; }
const styles = StyleSheet.create({
  content: { maxWidth: 650, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 40 }, back: { color: base.muted, fontWeight: '700', marginBottom: 20 }, eyebrow: { color: '#2463ae', fontWeight: '900', fontSize: 11 }, title: { color: base.ink, fontSize: 28, lineHeight: 35, fontWeight: '900', marginTop: 6 }, intro: { color: base.muted, marginTop: 7, marginBottom: 17 }, panel: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 16, marginBottom: 11 }, section: { color: base.ink, fontWeight: '900', fontSize: 17, marginBottom: 10 }, sectionRow: { flexDirection: 'row', justifyContent: 'space-between' }, line: { color: base.ink, lineHeight: 22, marginBottom: 5 },
  sessionHint: { color: base.muted, fontSize: 11, lineHeight: 17, marginBottom: 5 }, session: { flexDirection: 'row', gap: 10, borderTopWidth: 1, borderTopColor: base.line, paddingVertical: 12 }, sessionTitle: { color: base.ink, fontWeight: '800', lineHeight: 20 }, meta: { color: base.muted, fontSize: 12, lineHeight: 18, marginTop: 3 }, outcome: { color: base.success, fontSize: 12, fontWeight: '800', marginTop: 4 }, sessionActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 }, sessionButton: { minHeight: 38, borderRadius: 7, backgroundColor: '#2463ae', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, sessionButtonText: { color: '#fff', fontSize: 11, fontWeight: '900' }, disabledButton: { backgroundColor: '#edf0f2', borderWidth: 1, borderColor: base.line }, disabledButtonText: { color: base.muted }, checkedBadge: { minHeight: 38, borderRadius: 7, backgroundColor: '#e8f5ef', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }, checkedText: { color: base.success, fontSize: 11, fontWeight: '900' }, outlineButton: { minHeight: 38, borderRadius: 7, borderWidth: 1, borderColor: '#9dbce0', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, outlineButtonText: { color: '#2463ae', fontSize: 11, fontWeight: '900' }, file: { flexDirection: 'row', gap: 10, alignItems: 'center', borderTopWidth: 1, borderTopColor: base.line, paddingVertical: 12 }, fileTitle: { color: base.ink, fontWeight: '800' }, syllabus: { minHeight: 46, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, borderWidth: 1, borderColor: base.line, borderRadius: 8, paddingHorizontal: 12 }, link: { color: '#2463ae', fontWeight: '800' },
  disputeLink: { backgroundColor: '#fff0f2', borderWidth: 1, borderColor: '#efb7c0', borderRadius: 9, padding: 12, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, disputeTitle: { color: '#8d3948', fontWeight: '900', fontSize: 13 }, disputeText: { color: '#9c5b66', fontSize: 10, lineHeight: 15, marginTop: 2 },
  notice: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 15, marginBottom: 11 }, partial: { backgroundColor: '#fff6e6', borderRadius: 7, padding: 11, gap: 7 }, error: { color: base.danger, lineHeight: 19 }, warning: { backgroundColor: '#fff0f2', borderRadius: 8, padding: 13, marginBottom: 11 }, warningText: { color: base.danger }, infoBox: { backgroundColor: '#e8f1fb', borderRadius: 8, padding: 14 },
});
