import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { BookOpen, Camera, CheckCircle2, ClipboardCheck, Download, FilePlus2, FileText, Image as ImageIcon, LogIn, Trash2, Upload, Users, X } from 'lucide-react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../src/auth/AuthProvider';
import { tutorLearningApi, type TutorUploadAsset, type UpdateSessionPayload } from '../../../src/api/tutorLearning';
import type { ClassSession, SessionAttendance } from '../../../src/api/studentLearning';
import { AppShell } from '../../../src/components/AppShell';
import { base, themeForRole } from '../../../src/theme/tokens';
import { dateText, dateTimeText, statusLabel } from '../../../src/utils/studentFormat';
import { normalizeAssignmentDueAt, normalizeTutorGradeForApi, validateAssignmentUpload, validateTutorGrade } from '../../../src/utils/tutorTeaching';

type AssignmentEditor = { session: ClassSession; title: string; description: string; dueAt: string; lateAllowed: boolean };
type GradeDraft = { score: string; feedback: string };

export default function TutorClassDetail() {
  const { user } = useAuth();
  const { classId: raw } = useLocalSearchParams<{ classId: string }>();
  const classId = Number(raw);
  const queryClient = useQueryClient();
  const theme = themeForRole('TUTOR');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<AssignmentEditor | null>(null);
  const [rosterSession, setRosterSession] = useState<ClassSession | null>(null);
  const [gradeDrafts, setGradeDrafts] = useState<Record<number, GradeDraft>>({});
  const classroom = useQuery({ queryKey: ['tutorClass', classId], queryFn: () => tutorLearningApi.classDetail(classId), enabled: user?.activeRole === 'TUTOR' && Number.isFinite(classId) });
  const sessions = useQuery({ queryKey: ['tutorClassSessions', classId], queryFn: () => tutorLearningApi.sessions(classId), enabled: user?.activeRole === 'TUTOR' && Number.isFinite(classId) });
  const roster = useQuery({ queryKey: ['tutorSessionAttendances', rosterSession?.id], queryFn: () => tutorLearningApi.attendances(rosterSession!.id), enabled: Boolean(rosterSession) });
  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'TUTOR') return <Redirect href="/(app)" />;

  async function refreshSessions() {
    await Promise.all([
      sessions.refetch(),
      queryClient.invalidateQueries({ queryKey: ['tutorHomework'] }),
    ]);
  }

  async function checkIn(session: ClassSession) {
    setBusy(`checkin-${session.id}`); setError('');
    try {
      await tutorLearningApi.tutorCheckIn(session.id);
      await refreshSessions();
      Alert.alert('Điểm danh thành công', 'Hệ thống đã ghi nhận gia sư có mặt trong buổi học. Học viên vẫn phải tự điểm danh trên tài khoản của mình.');
    } catch (cause) { setError(message(cause, 'Không thể điểm danh buổi học.')); }
    finally { setBusy(''); }
  }

  function openEditor(session: ClassSession) {
    setEditor({ session, title: session.assignmentTitle || '', description: session.assignmentDescription || '', dueAt: localDateTimeInput(session.assignmentDueAt), lateAllowed: session.lateSubmissionAllowed !== false });
  }

  async function saveAssignment() {
    if (!editor) return;
    const title = editor.title.trim(); const description = editor.description.trim(); const dueAt = normalizeAssignmentDueAt(editor.dueAt);
    if (!title || !description || !dueAt) return Alert.alert('Chưa đủ thông tin', 'Nhập tiêu đề, mô tả và hạn nộp theo dạng YYYY-MM-DD HH:mm.');
    if (new Date(dueAt).getTime() < sessionStart(editor.session).getTime()) return Alert.alert('Hạn nộp không hợp lệ', 'Hạn nộp phải bằng hoặc sau thời điểm bắt đầu buổi học.');
    const payload: UpdateSessionPayload = {
      topic: editor.session.topic, assignmentTitle: title, assignmentDescription: description,
      assignmentFileUrl: editor.session.assignmentFileUrl, assignmentDueAt: dueAt,
      submissionRequired: true, lateSubmissionAllowed: editor.lateAllowed,
      materialUrl: editor.session.materialUrl, materialDescription: editor.session.materialDescription,
      assignmentExternalUrl: editor.session.assignmentExternalUrl, materialExternalUrl: editor.session.materialExternalUrl,
    };
    setBusy(`save-${editor.session.id}`); setError('');
    try { await tutorLearningApi.updateSession(editor.session.id, payload); await refreshSessions(); setEditor(null); Alert.alert('Đã lưu bài tập', 'Học viên sẽ thấy nội dung sau khi tự điểm danh buổi học.'); }
    catch (cause) { setError(message(cause, 'Không thể lưu bài tập.')); }
    finally { setBusy(''); }
  }

  async function chooseCamera(session: ClassSession) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return Alert.alert('Cần quyền camera', 'Cho phép EduConnect dùng camera để chụp đề bài.');
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (!result.canceled && result.assets[0]) await uploadAssets(session, [imageAsset(result.assets[0], `de-bai-${session.id}.jpg`)]);
  }

  async function chooseImages(session: ClassSession) {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert('Cần quyền thư viện ảnh', 'Cho phép EduConnect chọn ảnh đề bài từ điện thoại.');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: Math.max(1, 5 - (session.assignmentFiles?.length || 0)), quality: 0.9 });
    if (!result.canceled) await uploadAssets(session, result.assets.map((asset, index) => imageAsset(asset, `de-bai-${session.id}-${index + 1}.jpg`)));
  }

  async function chooseDocuments(session: ClassSession) {
    const result = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true, copyToCacheDirectory: true });
    if (result.canceled) return;
    await uploadAssets(session, result.assets.map(asset => ({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType || 'application/octet-stream', size: asset.size, file: asset.file })));
  }

  async function uploadAssets(session: ClassSession, assets: TutorUploadAsset[]) {
    if (!assets.length) return;
    const uploadValidation = validateAssignmentUpload(session.assignmentFiles?.length || 0, assets.map(asset => asset.size));
    if (uploadValidation) return Alert.alert('Chưa thể tải file', uploadValidation);
    setBusy(`upload-${session.id}`); setError('');
    try { await tutorLearningApi.uploadAssignmentFiles(session.id, assets); await refreshSessions(); Alert.alert('Đã tải đề bài', `${assets.length} file đã được lưu và đồng bộ với Web.`); }
    catch (cause) { setError(message(cause, 'Không thể tải file bài tập.')); }
    finally { setBusy(''); }
  }

  function removeFile(session: ClassSession, fileId: number, fileName: string) {
    Alert.alert('Xóa file bài tập?', fileName, [{ text: 'Giữ lại', style: 'cancel' }, { text: 'Xóa', style: 'destructive', onPress: () => void performRemoveFile(session, fileId) }]);
  }

  async function performRemoveFile(session: ClassSession, fileId: number) {
    setBusy(`file-${fileId}`); setError('');
    try { await tutorLearningApi.deleteSessionFile(session.id, fileId); await refreshSessions(); }
    catch (cause) { setError(message(cause, 'Không thể xóa file.')); }
    finally { setBusy(''); }
  }

  async function openSessionFile(sessionId: number, fileId: number) {
    setBusy(`file-${fileId}`); setError('');
    try { const file = await tutorLearningApi.sessionFileDownload(sessionId, fileId); await Linking.openURL(file.downloadUrl); }
    catch (cause) { setError(message(cause, 'Không thể mở file.')); }
    finally { setBusy(''); }
  }

  function openRoster(session: ClassSession) { setGradeDrafts({}); setRosterSession(session); }

  async function openSubmission(attendance: SessionAttendance) {
    if (!rosterSession) return;
    setBusy(`submission-${attendance.id}`); setError('');
    try { const file = await tutorLearningApi.submissionDownload(rosterSession.id, attendance.id); await Linking.openURL(file.downloadUrl); }
    catch (cause) { setError(message(cause, 'Không thể mở bài nộp.')); }
    finally { setBusy(''); }
  }

  async function saveGrade(attendance: SessionAttendance) {
    if (!rosterSession) return;
    const draft = gradeDrafts[attendance.id] || { score: attendance.gradeScore || '', feedback: attendance.tutorFeedback || '' };
    const validation = validateTutorGrade(draft.score, draft.feedback); if (validation) return Alert.alert('Chưa thể chấm bài', validation);
    setBusy(`grade-${attendance.id}`); setError('');
    try {
      const updated = await tutorLearningApi.grade(rosterSession.id, attendance.id, normalizeTutorGradeForApi(draft.score), draft.feedback.trim());
      setGradeDrafts(current => ({ ...current, [attendance.id]: { score: updated.gradeScore || draft.score, feedback: updated.tutorFeedback || draft.feedback } }));
      await Promise.all([roster.refetch(), queryClient.invalidateQueries({ queryKey: ['tutorHomework'] })]);
      Alert.alert('Đã chấm bài', `Kết quả của ${attendance.studentName || attendance.studentEmail || 'học viên'} đã được đồng bộ với Web.`);
    } catch (cause) { setError(message(cause, 'Không thể lưu điểm.')); }
    finally { setBusy(''); }
  }

  const room = classroom.data;
  return <AppShell active="teaching" title="Chi tiết lớp dạy" role="TUTOR"><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>← Lớp giảng dạy</Text></Pressable>
    {classroom.isPending ? <ActivityIndicator color={theme.primary} style={{ margin: 25 }} /> : null}
    {room ? <><Text style={[styles.eyebrow, { color: theme.primary }]}>{statusLabel(room.status)}</Text><Text style={styles.heading}>{room.name}</Text><Text style={styles.intro}>{room.registration?.subjectName || room.level?.name || 'Môn học'} · {room.learningMode === 'ONLINE' ? 'Trực tuyến' : room.address || 'Trực tiếp'}</Text></> : null}
    {error ? <View style={styles.errorBox}><Text style={styles.error}>{error}</Text></View> : null}
    {sessions.isPending ? <ActivityIndicator color={theme.primary} /> : sessions.isError ? <View style={styles.errorBox}><Text style={styles.error}>{sessions.error.message}</Text><Pressable onPress={() => void sessions.refetch()}><Text style={[styles.link, { color: theme.primary }]}>Thử lại</Text></Pressable></View> : null}
    {sessions.data?.map(session => <View key={session.id} style={styles.card}>
      <View style={styles.cardTop}><View style={{ flex: 1 }}><Text style={styles.sessionTitle}>Buổi {session.sequenceNumber}: {session.topic || 'Chưa cập nhật chủ đề'}</Text><Text style={styles.meta}>{dateText(session.sessionDate)} · {session.startTime?.slice(0, 5)}–{session.endTime?.slice(0, 5)} · {statusLabel(session.status)}</Text></View>{session.tutorCheckedIn ? <CheckCircle2 size={21} color={base.success} /> : null}</View>
      <View style={styles.actions}>
        <Action icon={LogIn} label={session.tutorCheckedIn ? 'Đã điểm danh' : 'Điểm danh dạy'} color={theme.primary} disabled={Boolean(session.tutorCheckedIn) || busy === `checkin-${session.id}`} loading={busy === `checkin-${session.id}`} onPress={() => void checkIn(session)} />
        <Action icon={BookOpen} label="Soạn bài tập" color={theme.primary} onPress={() => openEditor(session)} />
        <Action icon={Users} label="Học viên & chấm" color={theme.primary} onPress={() => openRoster(session)} />
      </View>
      {session.assignmentTitle ? <View style={styles.assignment}><Text style={styles.assignmentTitle}>{session.assignmentTitle}</Text><Text style={styles.meta}>{session.assignmentDescription}</Text><Text style={styles.due}>Hạn: {dateTimeText(session.assignmentDueAt)} · {session.lateSubmissionAllowed === false ? 'Không nhận trễ' : 'Cho phép nộp trễ'}</Text></View> : <Text style={styles.hint}>Chưa giao bài tập cho buổi này.</Text>}
      <View style={styles.uploadRow}><UploadAction icon={Camera} label="Chụp đề" disabled={busy === `upload-${session.id}`} onPress={() => void chooseCamera(session)} /><UploadAction icon={ImageIcon} label="Chọn ảnh" disabled={busy === `upload-${session.id}`} onPress={() => void chooseImages(session)} /><UploadAction icon={FilePlus2} label="Chọn file" disabled={busy === `upload-${session.id}`} onPress={() => void chooseDocuments(session)} /></View>
      {busy === `upload-${session.id}` ? <ActivityIndicator color={theme.primary} /> : null}
      {session.assignmentFiles?.map(file => <View key={file.id} style={styles.fileRow}><FileText size={17} color={theme.primary} /><Pressable style={{ flex: 1 }} onPress={() => void openSessionFile(session.id, file.id)}><Text numberOfLines={2} style={styles.fileName}>{file.fileName}</Text></Pressable><Pressable onPress={() => void openSessionFile(session.id, file.id)}><Download size={17} color={theme.primary} /></Pressable><Pressable onPress={() => removeFile(session, file.id, file.fileName)}><Trash2 size={17} color={base.danger} /></Pressable></View>)}
    </View>)}
    {!sessions.isPending && !sessions.data?.length ? <View style={styles.empty}><ClipboardCheck size={27} color={base.muted} /><Text style={styles.meta}>Chưa có buổi học được sinh cho lớp này.</Text></View> : null}
  </ScrollView>
  <AssignmentModal editor={editor} busy={busy.startsWith('save-')} onChange={setEditor} onClose={() => setEditor(null)} onSave={() => void saveAssignment()} />
  <RosterModal session={rosterSession} attendances={roster.data || []} loading={roster.isPending} error={roster.isError ? roster.error.message : ''} busy={busy} drafts={gradeDrafts} onDraft={(id, value) => setGradeDrafts(current => ({ ...current, [id]: value }))} onClose={() => setRosterSession(null)} onRetry={() => void roster.refetch()} onOpenSubmission={openSubmission} onSaveGrade={saveGrade} />
  </AppShell>;
}

function AssignmentModal({ editor, busy, onChange, onClose, onSave }: { editor: AssignmentEditor | null; busy: boolean; onChange: (value: AssignmentEditor | null) => void; onClose: () => void; onSave: () => void }) {
  if (!editor) return null;
  return <Modal visible transparent animationType="slide" onRequestClose={onClose}><KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled"><View style={styles.modalHeader}><View style={{ flex: 1 }}><Text style={styles.modalTitle}>Giao bài buổi {editor.session.sequenceNumber}</Text><Text style={styles.meta}>Nội dung chỉ mở cho học viên sau khi tự điểm danh.</Text></View><Pressable onPress={onClose}><X size={22} color={base.muted} /></Pressable></View>
    <Label text="Tiêu đề bài tập" /><TextInput value={editor.title} onChangeText={title => onChange({ ...editor, title })} style={styles.input} placeholder="Ví dụ: Bài tập thì hiện tại hoàn thành" />
    <Label text="Mô tả/yêu cầu" /><TextInput value={editor.description} onChangeText={description => onChange({ ...editor, description })} style={[styles.input, styles.textarea]} multiline placeholder="Nêu yêu cầu và cách nộp bài" />
    <Label text="Hạn nộp (YYYY-MM-DD HH:mm)" /><TextInput value={editor.dueAt} onChangeText={dueAt => onChange({ ...editor, dueAt })} style={styles.input} placeholder="2026-12-15 20:00" autoCapitalize="none" />
    <View style={styles.switchRow}><View style={{ flex: 1 }}><Text style={styles.label}>Cho phép nộp trễ</Text><Text style={styles.meta}>Bài nộp sau hạn sẽ được đánh dấu trễ.</Text></View><Switch value={editor.lateAllowed} onValueChange={lateAllowed => onChange({ ...editor, lateAllowed })} /></View>
    <Pressable disabled={busy} onPress={onSave} style={[styles.saveButton, busy && styles.disabled]}>{busy ? <ActivityIndicator color="#fff" /> : <><Upload size={18} color="#fff" /><Text style={styles.saveText}>Lưu và giao bài</Text></>}</Pressable>
  </ScrollView></KeyboardAvoidingView></Modal>;
}

function RosterModal({ session, attendances, loading, error, busy, drafts, onDraft, onClose, onRetry, onOpenSubmission, onSaveGrade }: { session: ClassSession | null; attendances: SessionAttendance[]; loading: boolean; error: string; busy: string; drafts: Record<number, GradeDraft>; onDraft: (id: number, value: GradeDraft) => void; onClose: () => void; onRetry: () => void; onOpenSubmission: (item: SessionAttendance) => void; onSaveGrade: (item: SessionAttendance) => void }) {
  const submitted = useMemo(() => attendances.filter(hasSubmission), [attendances]);
  if (!session) return null;
  return <Modal visible transparent animationType="slide" onRequestClose={onClose}><View style={styles.overlay}><ScrollView contentContainerStyle={styles.rosterSheet} keyboardShouldPersistTaps="handled"><View style={styles.modalHeader}><View style={{ flex: 1 }}><Text style={styles.modalTitle}>Học viên · Buổi {session.sequenceNumber}</Text><Text style={styles.meta}>{attendances.filter(item => item.studentChecked).length}/{attendances.length} đã điểm danh · {submitted.length} đã nộp bài</Text></View><Pressable onPress={onClose}><X size={22} color={base.muted} /></Pressable></View>
    {loading ? <ActivityIndicator color="#0f766e" /> : null}{error ? <View style={styles.errorBox}><Text style={styles.error}>{error}</Text><Pressable onPress={onRetry}><Text style={styles.link}>Thử lại</Text></Pressable></View> : null}
    {attendances.map(item => { const draft = drafts[item.id] || { score: item.gradeScore || '', feedback: item.tutorFeedback || '' }; const submittedWork = hasSubmission(item); return <View key={item.id} style={styles.studentCard}><View style={styles.studentTop}><View style={{ flex: 1 }}><Text style={styles.studentName}>{item.studentName || `Học viên #${item.studentId}`}</Text><Text style={styles.meta}>{item.studentEmail} · {item.studentChecked ? 'Đã điểm danh' : 'Chưa điểm danh'}</Text></View><Text style={[styles.submissionState, { color: submittedWork ? base.success : base.muted }]}>{submittedWork ? 'Đã nộp' : 'Chưa nộp'}</Text></View>
      {item.submissionText ? <Text style={styles.submissionText}>{item.submissionText}</Text> : null}{item.submissionFileUrl ? <Pressable onPress={() => void Linking.openURL(item.submissionFileUrl!)}><Text style={styles.link}>Mở link bài làm</Text></Pressable> : null}{item.submissionFileName ? <Pressable onPress={() => onOpenSubmission(item)} style={styles.downloadButton}>{busy === `submission-${item.id}` ? <ActivityIndicator color="#0f766e" /> : <Download size={16} color="#0f766e" />}<Text style={styles.downloadText}>{item.submissionFileName}</Text></Pressable> : null}
      {submittedWork ? <><Label text="Điểm 0–10 hoặc Đạt/Chưa đạt" /><TextInput value={draft.score} onChangeText={score => onDraft(item.id, { ...draft, score })} style={styles.input} placeholder="8.5" /><Label text="Nhận xét" /><TextInput value={draft.feedback} onChangeText={feedback => onDraft(item.id, { ...draft, feedback })} style={[styles.input, styles.feedback]} multiline placeholder="Nhận xét để học viên cải thiện" /><Pressable disabled={busy === `grade-${item.id}`} onPress={() => onSaveGrade(item)} style={styles.gradeButton}>{busy === `grade-${item.id}` ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>{item.gradedAt ? 'Cập nhật kết quả' : 'Lưu kết quả'}</Text>}</Pressable></> : null}
    </View>; })}
    {!loading && !attendances.length ? <Text style={styles.meta}>Chưa có học viên trong buổi học này.</Text> : null}
  </ScrollView></View></Modal>;
}

function Action({ icon: Icon, label, color, disabled, loading, onPress }: { icon: typeof BookOpen; label: string; color: string; disabled?: boolean; loading?: boolean; onPress: () => void }) { return <Pressable disabled={disabled} onPress={onPress} style={[styles.action, disabled && styles.disabled]}>{loading ? <ActivityIndicator color={color} /> : <Icon size={16} color={disabled ? base.muted : color} />}<Text style={[styles.actionText, { color: disabled ? base.muted : color }]}>{label}</Text></Pressable>; }
function UploadAction({ icon: Icon, label, disabled, onPress }: { icon: typeof Camera; label: string; disabled?: boolean; onPress: () => void }) { return <Pressable disabled={disabled} onPress={onPress} style={[styles.uploadAction, disabled && styles.disabled]}><Icon size={16} color="#0f766e" /><Text style={styles.uploadText}>{label}</Text></Pressable>; }
function Label({ text }: { text: string }) { return <Text style={styles.label}>{text}</Text>; }
function hasSubmission(item: SessionAttendance) { return Boolean(item.submittedAt || item.submissionText || item.submissionFileUrl || item.submissionFileName); }
function imageAsset(asset: ImagePicker.ImagePickerAsset, fallback: string): TutorUploadAsset { return { uri: asset.uri, name: asset.fileName || fallback, mimeType: asset.mimeType || 'image/jpeg', size: asset.fileSize, file: asset.file }; }
function message(cause: unknown, fallback: string) { return cause instanceof Error ? cause.message : fallback; }
function sessionStart(session: ClassSession) { return new Date(`${session.sessionDate}T${session.startTime?.slice(0, 8) || '00:00:00'}`); }
function localDateTimeInput(value?: string | null) { if (!value) return ''; const date = new Date(value); if (Number.isNaN(date.getTime())) return value.slice(0, 16).replace('T', ' '); const pad = (v: number) => String(v).padStart(2, '0'); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`; }

const styles = StyleSheet.create({
  content: { maxWidth: 700, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 42 }, back: { color: base.muted, fontWeight: '800', marginBottom: 18 }, eyebrow: { fontSize: 11, fontWeight: '900' }, heading: { color: base.ink, fontSize: 27, lineHeight: 34, fontWeight: '900', marginTop: 5 }, intro: { color: base.muted, marginTop: 6, marginBottom: 15 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 15, marginBottom: 11, gap: 10 }, cardTop: { flexDirection: 'row', gap: 10, alignItems: 'center' }, sessionTitle: { color: base.ink, fontWeight: '900', lineHeight: 21 }, meta: { color: base.muted, fontSize: 11, lineHeight: 17, marginTop: 3 }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, action: { minHeight: 39, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: base.line, borderRadius: 7, paddingHorizontal: 10, backgroundColor: '#fff' }, actionText: { fontSize: 11, fontWeight: '900' }, disabled: { opacity: 0.55 },
  assignment: { backgroundColor: '#eef8f6', borderRadius: 8, padding: 11 }, assignmentTitle: { color: '#0f766e', fontWeight: '900', marginBottom: 4 }, due: { color: '#8b5a15', fontSize: 11, fontWeight: '800', marginTop: 6 }, hint: { color: base.muted, fontSize: 11 }, uploadRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, uploadAction: { minHeight: 39, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 7, backgroundColor: '#e8f5f2', paddingHorizontal: 10 }, uploadText: { color: '#0f766e', fontSize: 11, fontWeight: '900' }, fileRow: { minHeight: 44, borderTopWidth: 1, borderTopColor: base.line, flexDirection: 'row', alignItems: 'center', gap: 9 }, fileName: { color: base.ink, fontSize: 12, fontWeight: '700' },
  errorBox: { backgroundColor: '#fff0f2', borderRadius: 8, padding: 12, marginBottom: 11 }, error: { color: base.danger, lineHeight: 19 }, link: { color: '#0f766e', fontWeight: '900', marginTop: 6 }, empty: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 22, alignItems: 'center', gap: 7 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,30,40,.48)' }, sheet: { backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, paddingBottom: 34 }, rosterSheet: { backgroundColor: '#f5f7f8', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, paddingBottom: 36, minHeight: '78%' }, modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 }, modalTitle: { color: base.ink, fontSize: 20, fontWeight: '900' }, label: { color: base.ink, fontSize: 11, fontWeight: '900', marginTop: 11, marginBottom: 6 }, input: { minHeight: 46, borderWidth: 1, borderColor: base.line, borderRadius: 8, backgroundColor: '#fff', paddingHorizontal: 11, color: base.ink }, textarea: { minHeight: 100, paddingTop: 11, textAlignVertical: 'top' }, feedback: { minHeight: 80, paddingTop: 10, textAlignVertical: 'top' }, switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 14 }, saveButton: { minHeight: 50, backgroundColor: '#0f766e', borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, marginTop: 10 }, saveText: { color: '#fff', fontWeight: '900' },
  studentCard: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 14, marginBottom: 10 }, studentTop: { flexDirection: 'row', alignItems: 'center', gap: 8 }, studentName: { color: base.ink, fontWeight: '900' }, submissionState: { fontSize: 10, fontWeight: '900' }, submissionText: { color: base.ink, lineHeight: 19, marginTop: 9, backgroundColor: '#f6f7f8', padding: 9, borderRadius: 7 }, downloadButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: '#9bc8c1', borderRadius: 7, paddingHorizontal: 10, marginTop: 8 }, downloadText: { color: '#0f766e', fontWeight: '800', flex: 1, fontSize: 12 }, gradeButton: { minHeight: 44, backgroundColor: '#0f766e', borderRadius: 7, alignItems: 'center', justifyContent: 'center', marginTop: 11 },
});
