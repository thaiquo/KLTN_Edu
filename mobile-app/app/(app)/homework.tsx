import React, { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Camera, CheckCircle2, Download, ExternalLink, FileText, Image as ImageIcon, LockKeyhole, Paperclip, Search, Trash2, X } from 'lucide-react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../src/auth/AuthProvider';
import { studentHomeworkApi, type HomeworkUploadAsset, type StudentHomeworkItem } from '../../src/api/studentHomework';
import { AppShell } from '../../src/components/AppShell';
import { base } from '../../src/theme/tokens';
import { dateText, dateTimeText, statusLabel } from '../../src/utils/studentFormat';
import { canMutateHomework, hasHomeworkSubmission, validateHomeworkDraft } from '../../src/utils/studentActions';

const statusFilters = [{ key: 'ALL', label: 'Tất cả' }, { key: 'TODO', label: 'Chưa nộp' }, { key: 'SUBMITTED', label: 'Đã nộp' }, { key: 'GRADED', label: 'Đã chấm' }, { key: 'OVERDUE', label: 'Quá hạn' }, { key: 'LOCKED', label: 'Chưa mở' }];
type EditorState = { item: StudentHomeworkItem; text: string; url: string; file: HomeworkUploadAsset | null };

export default function StudentHomework() {
  const { user } = useAuth(); const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ classId?: string; sessionId?: string }>();
  const requestedClassId = Number(params.classId);
  const [status, setStatus] = useState('ALL'); const [classId, setClassId] = useState<number | 'ALL'>(Number.isFinite(requestedClassId) && requestedClassId > 0 ? requestedClassId : 'ALL');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null); const [actionError, setActionError] = useState(''); const [editor, setEditor] = useState<EditorState | null>(null);
  const query = useQuery({ queryKey: ['studentHomework'], queryFn: studentHomeworkApi.overview, enabled: user?.activeRole === 'STUDENT' });
  if (!user) return <Redirect href="/(public)" />; if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;

  const items = (query.data || []).filter(hasMeaningfulContent);
  const classMap = new Map<number, string>(); items.forEach(item => classMap.set(item.classRoomId, item.classTitle)); const classes = [...classMap.entries()];
  const visible = items.filter(item => (classId === 'ALL' || item.classRoomId === classId) && matches(item, status) && matchesSearch(item, search))
    .sort((left, right) => String(left.sessionId) === params.sessionId ? -1 : String(right.sessionId) === params.sessionId ? 1 : 0);
  const stats = { todo: items.filter(item => item.status === 'TODO').length, submitted: items.filter(item => ['SUBMITTED', 'LATE_SUBMITTED'].includes(item.status)).length, graded: items.filter(item => item.status === 'GRADED' || Boolean(item.gradeScore)).length, locked: items.filter(item => item.status === 'LOCKED' || !item.studentCheckedIn).length };

  async function openSessionFile(item: StudentHomeworkItem, fileId: number) {
    const key = `${item.sessionId}-${fileId}`; setBusy(key); setActionError('');
    try { const file = await studentHomeworkApi.sessionFileDownload(item.sessionId, fileId); await Linking.openURL(file.downloadUrl); }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Không thể mở file.'); }
    finally { setBusy(null); }
  }
  async function openSubmission(item: StudentHomeworkItem) {
    if (!item.attendanceId) return; setBusy(`submission-${item.sessionId}`); setActionError('');
    try { const file = await studentHomeworkApi.submissionDownload(item.sessionId, item.attendanceId); await Linking.openURL(file.downloadUrl); }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Không thể mở bài đã nộp.'); }
    finally { setBusy(null); }
  }
  function openEditor(item: StudentHomeworkItem) {
    const mutation = canMutateHomework(item);
    if (!mutation.allowed) return Alert.alert('Chưa thể cập nhật bài', mutation.reason);
    setActionError(''); setEditor({ item, text: item.submissionText || '', url: item.submissionFileUrl || '', file: null });
  }
  async function chooseFile() {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      const file = result.assets?.[0]; if (result.canceled || !file) return;
      if ((file.size || 0) > 50 * 1024 * 1024) return Alert.alert('File quá lớn', 'Bài làm không được vượt quá 50 MB.');
      setEditor(current => current ? { ...current, file: { uri: file.uri, name: file.name, mimeType: file.mimeType || 'application/octet-stream', size: file.size, file: file.file } } : null);
    } catch (cause) { Alert.alert('Không thể chọn file', cause instanceof Error ? cause.message : 'Vui lòng thử lại.'); }
  }
  async function choosePhoto(source: 'camera' | 'library') {
    try {
      const permission = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return Alert.alert('Cần quyền truy cập', source === 'camera' ? 'Cho phép EduConnect dùng camera để chụp bài làm.' : 'Cho phép EduConnect chọn ảnh bài làm.');
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
      const asset = result.assets?.[0]; if (result.canceled || !asset) return;
      if ((asset.fileSize || 0) > 50 * 1024 * 1024) return Alert.alert('Ảnh quá lớn', 'Bài làm không được vượt quá 50 MB.');
      setEditor(current => current ? { ...current, file: { uri: asset.uri, name: asset.fileName || `bai-lam-${Date.now()}.jpg`, mimeType: asset.mimeType || 'image/jpeg', size: asset.fileSize, file: asset.file } } : null);
    } catch (cause) { Alert.alert('Không thể chọn ảnh', cause instanceof Error ? cause.message : 'Vui lòng thử lại.'); }
  }
  function requestSubmit() {
    if (!editor) return;
    const validation = validateHomeworkDraft({ hasFile: Boolean(editor.file), text: editor.text, url: editor.url });
    if (validation) return Alert.alert('Bài làm chưa hợp lệ', validation);
    if (editor.item.submissionFileName && !editor.file) {
      Alert.alert('Thay bài nộp dạng file?', 'Nếu tiếp tục chỉ bằng nội dung/link, file đã nộp trước đó sẽ được xóa khỏi hệ thống.', [{ text: 'Quay lại', style: 'cancel' }, { text: 'Tiếp tục', style: 'destructive', onPress: () => void performSubmit() }]);
      return;
    }
    void performSubmit();
  }
  async function performSubmit() {
    if (!editor) return; setBusy(`submit-${editor.item.sessionId}`); setActionError('');
    try {
      if (editor.file) await studentHomeworkApi.submitFile(editor.item.sessionId, editor.file, editor.text, editor.url);
      else await studentHomeworkApi.submitText(editor.item.sessionId, editor.text.trim(), editor.url.trim());
      await Promise.all([query.refetch(), queryClient.invalidateQueries({ queryKey: ['classSessions'] })]);
      setEditor(null); Alert.alert('Đã nộp bài', 'Bài làm đã được máy chủ ghi nhận thành công.');
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Không thể nộp bài tập.'); }
    finally { setBusy(null); }
  }
  function requestRemove(item: StudentHomeworkItem) {
    const mutation = canMutateHomework(item);
    if (!mutation.allowed) return Alert.alert('Không thể gỡ bài', mutation.reason);
    Alert.alert('Gỡ toàn bộ bài đã nộp?', 'File, link và ghi chú của bài nộp này sẽ bị xóa. Bạn chỉ có thể nộp lại khi hạn bài vẫn còn mở.', [{ text: 'Giữ lại', style: 'cancel' }, { text: 'Gỡ bài', style: 'destructive', onPress: () => void removeSubmission(item) }]);
  }
  async function removeSubmission(item: StudentHomeworkItem) {
    setBusy(`remove-${item.sessionId}`); setActionError('');
    try {
      await studentHomeworkApi.removeSubmission(item.sessionId);
      await Promise.all([query.refetch(), queryClient.invalidateQueries({ queryKey: ['classSessions'] })]);
      setEditor(null); Alert.alert('Đã gỡ bài nộp', 'Dữ liệu bài làm đã được xóa khỏi hệ thống.');
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'Không thể gỡ bài nộp.'); }
    finally { setBusy(null); }
  }

  return <AppShell active="learning" title="Bài tập" role="STUDENT"><>
    <FlatList data={visible} keyExtractor={item => String(item.sessionId)} contentContainerStyle={styles.content} refreshing={query.isRefetching} onRefresh={() => void query.refetch()} renderItem={({ item }) => {
      const mutation = canMutateHomework(item); const submitted = hasHomeworkSubmission(item); const itemBusy = busy?.endsWith(`-${item.sessionId}`);
      return <View style={[styles.card, String(item.sessionId) === params.sessionId && styles.highlighted]}>
        <View style={styles.cardTop}><Text style={styles.status}>{statusLabel(item.status)}</Text><Text style={styles.due}>{deadline(item.assignmentDueAt)}</Text></View>
        <Text style={styles.title}>{item.assignmentTitle || item.topic || `Bài tập buổi ${item.sequenceNumber || ''}`}</Text><Text style={styles.className}>{item.classTitle} · Buổi {item.sequenceNumber || '?'}</Text>{item.assignmentDescription ? <Text style={styles.description}>{item.assignmentDescription}</Text> : null}
        <View style={styles.metaRow}><Text style={styles.meta}>Ngày học: {dateText(item.sessionDate)}</Text><Text style={styles.meta}>Hạn: {dateTimeText(item.assignmentDueAt)}</Text></View>
        {!item.studentCheckedIn ? <View style={styles.locked}><LockKeyhole size={17} color="#8b5a15" /><Text style={styles.lockedText}>Cần tự điểm danh buổi học để mở file và nộp bài.</Text></View> : <>
          {item.assignmentFiles?.map(file => <FileRow key={file.id} label={file.fileName} loading={busy === `${item.sessionId}-${file.id}`} onPress={() => void openSessionFile(item, file.id)} />)}
          {item.assignmentExternalUrl || item.assignmentFileUrl ? <ExternalRow label="Mở đề bài bên ngoài" url={(item.assignmentExternalUrl || item.assignmentFileUrl)!} /> : null}
          {item.materialFiles?.map(file => <FileRow key={`material-${file.id}`} label={`Tài liệu: ${file.fileName}`} loading={busy === `${item.sessionId}-${file.id}`} onPress={() => void openSessionFile(item, file.id)} />)}
          {item.materialExternalUrl || item.materialUrl ? <ExternalRow label="Mở tài liệu buổi học" url={(item.materialExternalUrl || item.materialUrl)!} /> : null}
          {item.materialDescription ? <View style={styles.note}><Text style={styles.noteTitle}>Ghi chú của gia sư</Text><Text style={styles.description}>{item.materialDescription}</Text></View> : null}
        </>}
        {submitted ? <View style={styles.submission}><View style={styles.submissionTop}><CheckCircle2 size={18} color={base.success} /><Text style={styles.submissionTitle}>Đã nộp {dateTimeText(item.submittedAt)}</Text></View>{item.submissionText ? <Text style={styles.description}>{item.submissionText}</Text> : null}{item.submissionFileName && item.attendanceId ? <FileRow label={`${item.submissionFileName}${item.submissionFileSize ? ` · ${formatBytes(item.submissionFileSize)}` : ''}`} loading={busy === `submission-${item.sessionId}`} success onPress={() => void openSubmission(item)} /> : null}{item.submissionFileUrl ? <ExternalRow label="Mở link bài làm đã nộp" url={item.submissionFileUrl} /> : null}</View> : null}
        {item.gradeScore || item.tutorFeedback ? <View style={styles.grade}><Text style={styles.gradeTitle}>Kết quả: {item.gradeScore || 'Đã nhận xét'}</Text>{item.tutorFeedback ? <Text style={styles.description}>{item.tutorFeedback}</Text> : null}</View> : null}
        {mutation.allowed ? <View style={styles.actions}><Pressable disabled={itemBusy} onPress={() => openEditor(item)} style={styles.primary}>{itemBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{submitted ? 'Cập nhật bài nộp' : 'Nộp bài'}</Text>}</Pressable>{submitted ? <Pressable disabled={itemBusy} onPress={() => requestRemove(item)} style={styles.dangerButton}><Trash2 size={16} color={base.danger} /><Text style={styles.dangerText}>Gỡ bài</Text></Pressable> : null}</View> : <Text style={styles.blockReason}>{mutation.reason}</Text>}
      </View>;
    }}
      ListHeaderComponent={<><Pressable onPress={() => router.back()}><Text style={styles.back}>← Học tập</Text></Pressable><Text style={styles.eyebrow}>BÀI TẬP CỦA TÔI</Text><Text style={styles.heading}>Theo dõi và nộp bài tập</Text><Text style={styles.intro}>Mở đề bài sau khi điểm danh, nộp file/ảnh/nội dung/link và xem kết quả chấm từ gia sư.</Text><View style={styles.stats}><Stat value={stats.todo} label="Cần làm" /><Stat value={stats.submitted} label="Đã nộp" /><Stat value={stats.graded} label="Đã chấm" /><Stat value={stats.locked} label="Chưa mở" /></View><View style={styles.search}><Search size={17} color={base.muted} /><TextInput value={search} onChangeText={setSearch} placeholder="Tìm lớp, gia sư, chủ đề hoặc bài tập" style={styles.searchInput} /></View><Text style={styles.label}>Trạng thái</Text><View style={styles.chips}>{statusFilters.map(item => <Pressable key={item.key} onPress={() => setStatus(item.key)} style={[styles.chip, status === item.key && styles.chipActive]}><Text style={status === item.key ? styles.chipTextActive : styles.chipText}>{item.label}</Text></Pressable>)}</View>{classes.length > 1 ? <><Text style={styles.label}>Lớp học</Text><View style={styles.chips}><Pressable onPress={() => setClassId('ALL')} style={[styles.chip, classId === 'ALL' && styles.chipActive]}><Text style={classId === 'ALL' ? styles.chipTextActive : styles.chipText}>Tất cả</Text></Pressable>{classes.map(([id, name]) => <Pressable key={id} onPress={() => setClassId(id)} style={[styles.chip, classId === id && styles.chipActive]}><Text numberOfLines={1} style={classId === id ? styles.chipTextActive : styles.chipText}>{name}</Text></Pressable>)}</View></> : null}{actionError ? <View style={styles.errorBox}><Text style={styles.error}>{actionError}</Text></View> : null}{query.isError ? <View style={styles.errorBox}><Text style={styles.error}>{query.error.message}</Text><Pressable onPress={() => void query.refetch()}><Text style={styles.link}>Thử lại</Text></Pressable></View> : null}{query.isPending ? <ActivityIndicator color="#2463ae" style={{ margin: 30 }} /> : <Text style={styles.count}>{visible.length} bài tập</Text>}</>}
      ListEmptyComponent={!query.isPending && !query.isError ? <View style={styles.empty}><Text style={styles.emptyTitle}>Chưa có bài tập trong nhóm này</Text><Text style={styles.meta}>Hãy thử đổi bộ lọc hoặc kéo xuống để tải lại.</Text></View> : null}
    />
    <HomeworkEditor editor={editor} busy={Boolean(editor && busy === `submit-${editor.item.sessionId}`)} onChange={setEditor} onChooseFile={() => void chooseFile()} onChoosePhoto={source => void choosePhoto(source)} onSubmit={requestSubmit} onClose={() => setEditor(null)} />
  </></AppShell>;
}

function HomeworkEditor({ editor, busy, onChange, onChooseFile, onChoosePhoto, onSubmit, onClose }: { editor: EditorState | null; busy: boolean; onChange: React.Dispatch<React.SetStateAction<EditorState | null>>; onChooseFile: () => void; onChoosePhoto: (source: 'camera' | 'library') => void; onSubmit: () => void; onClose: () => void }) {
  return <Modal visible={Boolean(editor)} transparent animationType="slide" onRequestClose={onClose}><KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><View style={styles.sheet}><ScrollView keyboardShouldPersistTaps="handled"><View style={styles.modalHeader}><View style={{ flex: 1 }}><Text style={styles.modalTitle}>{hasHomeworkSubmission(editor?.item || {}) ? 'Cập nhật bài nộp' : 'Nộp bài tập'}</Text><Text style={styles.meta}>{editor?.item.assignmentTitle || editor?.item.classTitle}</Text></View><Pressable disabled={busy} onPress={onClose}><X size={22} color={base.ink} /></Pressable></View>
    <Text style={styles.inputLabel}>File bài làm</Text><Pressable disabled={busy} onPress={onChooseFile} style={styles.filePicker}><Paperclip size={18} color="#2463ae" /><Text style={styles.filePickerText}>{editor?.file ? editor.file.name : 'Chọn file từ thiết bị (tối đa 50 MB)'}</Text></Pressable><View style={styles.photoActions}><Pressable disabled={busy} onPress={() => onChoosePhoto('camera')} style={styles.photoButton}><Camera size={17} color="#2463ae" /><Text style={styles.photoText}>Chụp bài làm</Text></Pressable><Pressable disabled={busy} onPress={() => onChoosePhoto('library')} style={styles.photoButton}><ImageIcon size={17} color="#2463ae" /><Text style={styles.photoText}>Chọn ảnh</Text></Pressable></View>{editor?.item.submissionFileName && !editor.file ? <Text style={styles.fileWarning}>File hiện tại: {editor.item.submissionFileName}. Chọn file mới để thay thế và giữ bài nộp ở dạng file.</Text> : null}
    <Text style={styles.inputLabel}>Link bài làm bổ sung</Text><TextInput editable={!busy} value={editor?.url || ''} onChangeText={url => onChange(current => current ? { ...current, url } : null)} placeholder="https://drive.google.com/..." autoCapitalize="none" keyboardType="url" style={styles.input} />
    <Text style={styles.inputLabel}>Ghi chú hoặc nội dung bài làm</Text><TextInput editable={!busy} value={editor?.text || ''} onChangeText={text => onChange(current => current ? { ...current, text } : null)} placeholder="Nhập ghi chú gửi gia sư..." multiline maxLength={5000} style={[styles.input, styles.textarea]} />
    <Pressable disabled={busy} onPress={onSubmit} style={[styles.primary, styles.modalSubmit]}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Xác nhận nộp bài</Text>}</Pressable>
  </ScrollView></View></KeyboardAvoidingView></Modal>;
}

function FileRow({ label, loading, success = false, onPress }: { label: string; loading: boolean; success?: boolean; onPress: () => void }) { const color = success ? base.success : '#2463ae'; return <Pressable onPress={onPress} style={styles.file}><FileText size={17} color={color} /><Text numberOfLines={2} style={styles.fileText}>{label}</Text>{loading ? <ActivityIndicator color={color} /> : <Download size={17} color={color} />}</Pressable>; }
function Stat({ value, label }: { value: number; label: string }) { return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>; }
function ExternalRow({ label, url }: { label: string; url: string }) { return <Pressable onPress={() => void Linking.openURL(url)} style={styles.file}><ExternalLink size={17} color="#2463ae" /><Text style={styles.fileText}>{label}</Text></Pressable>; }
function matches(item: StudentHomeworkItem, filter: string) { if (filter === 'ALL') return true; if (filter === 'SUBMITTED') return ['SUBMITTED', 'LATE_SUBMITTED'].includes(item.status); if (filter === 'OVERDUE') return ['OVERDUE', 'CLOSED'].includes(item.status); if (filter === 'GRADED') return item.status === 'GRADED' || Boolean(item.gradeScore); return item.status === filter; }
function matchesSearch(item: StudentHomeworkItem, value: string) { const query = normalize(value); if (!query) return true; return [item.classTitle, item.tutorName, item.topic, item.assignmentTitle, item.assignmentDescription].some(field => normalize(field).includes(query)); }
function normalize(value?: string | null) { return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().trim(); }
function hasMeaningfulContent(item: StudentHomeworkItem) { return Boolean(item.assignmentTitle || item.assignmentDescription || item.assignmentFiles?.length || item.assignmentExternalUrl || item.assignmentFileUrl || item.materialFiles?.length || item.materialExternalUrl || item.materialUrl || item.materialDescription || hasHomeworkSubmission(item)); }
function deadline(value?: string | null) { if (!value) return 'Không có hạn'; const diff = new Date(value).getTime() - Date.now(); if (diff <= 0) return 'Đã đến hạn'; const hours = Math.ceil(diff / 3_600_000); return hours < 48 ? `Còn ${hours} giờ` : `Còn ${Math.ceil(hours / 24)} ngày`; }
function formatBytes(value: number) { if (value < 1024) return `${value} B`; if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`; return `${(value / 1024 / 1024).toFixed(1)} MB`; }

const styles = StyleSheet.create({
  content: { maxWidth: 650, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 42, flexGrow: 1 }, back: { color: base.muted, fontWeight: '700', marginBottom: 20 }, eyebrow: { color: '#2463ae', fontSize: 11, fontWeight: '900' }, heading: { color: base.ink, fontSize: 28, fontWeight: '900', marginTop: 6 }, intro: { color: base.muted, lineHeight: 20, marginTop: 7, marginBottom: 16 }, stats: { flexDirection: 'row', gap: 7, marginBottom: 12 }, stat: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 9, alignItems: 'center' }, statValue: { color: '#2463ae', fontSize: 18, fontWeight: '900' }, statLabel: { color: base.muted, fontSize: 9, marginTop: 2 }, search: { minHeight: 46, backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11 }, searchInput: { flex: 1, color: base.ink }, label: { color: base.ink, fontWeight: '900', fontSize: 12, marginTop: 8, marginBottom: 8 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 8 }, chip: { maxWidth: '100%', borderWidth: 1, borderColor: base.line, borderRadius: 7, backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 8 }, chipActive: { backgroundColor: '#2463ae', borderColor: '#2463ae' }, chipText: { color: base.ink, fontSize: 11, fontWeight: '700' }, chipTextActive: { color: '#fff', fontSize: 11, fontWeight: '800' }, count: { color: base.ink, fontSize: 17, fontWeight: '900', marginTop: 17, marginBottom: 11 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 16, marginBottom: 11, gap: 8 }, highlighted: { borderColor: '#2463ae', borderWidth: 2 }, cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'center' }, status: { color: '#2463ae', backgroundColor: '#e8f1fb', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, fontSize: 11, fontWeight: '900' }, due: { color: '#8b5a15', fontSize: 11, fontWeight: '800' }, title: { color: base.ink, fontSize: 17, lineHeight: 23, fontWeight: '900' }, className: { color: '#2463ae', fontSize: 12, fontWeight: '800' }, description: { color: base.muted, lineHeight: 20, fontSize: 13 }, note: { backgroundColor: '#f4f8fc', borderRadius: 7, padding: 10 }, noteTitle: { color: '#2463ae', fontSize: 11, fontWeight: '900', marginBottom: 4 }, metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, meta: { color: base.muted, fontSize: 11, lineHeight: 17 }, locked: { backgroundColor: '#fff6e6', borderRadius: 7, padding: 11, flexDirection: 'row', gap: 8, alignItems: 'center' }, lockedText: { color: '#8b5a15', fontSize: 12, flex: 1 }, file: { minHeight: 45, flexDirection: 'row', gap: 8, alignItems: 'center', borderWidth: 1, borderColor: base.line, borderRadius: 7, paddingHorizontal: 10 }, fileText: { color: base.ink, fontSize: 12, fontWeight: '700', flex: 1 }, submission: { backgroundColor: '#e8f5ef', borderRadius: 7, padding: 11, gap: 7 }, submissionTop: { flexDirection: 'row', alignItems: 'center', gap: 7 }, submissionTitle: { color: base.success, fontWeight: '900', fontSize: 12 }, grade: { backgroundColor: '#f2eefb', borderRadius: 7, padding: 11 }, gradeTitle: { color: '#65469a', fontWeight: '900', marginBottom: 4 }, blockReason: { color: base.muted, fontSize: 11, lineHeight: 16, borderTopWidth: 1, borderTopColor: base.line, paddingTop: 8 }, actions: { flexDirection: 'row', gap: 8, marginTop: 3 }, primary: { minHeight: 44, flex: 1, backgroundColor: '#2463ae', borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 }, primaryText: { color: '#fff', fontWeight: '900' }, dangerButton: { minHeight: 44, borderWidth: 1, borderColor: '#efb9c1', borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12 }, dangerText: { color: base.danger, fontWeight: '900', fontSize: 12 },
  errorBox: { backgroundColor: '#fff0f2', borderRadius: 8, padding: 13, gap: 6, marginTop: 10 }, error: { color: base.danger }, link: { color: '#2463ae', fontWeight: '800' }, empty: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 20 }, emptyTitle: { color: base.ink, fontWeight: '800', marginBottom: 5 }, overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,30,40,.45)' }, sheet: { maxHeight: '88%', backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, paddingBottom: 32 }, modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 18 }, modalTitle: { color: base.ink, fontSize: 20, fontWeight: '900' }, inputLabel: { color: base.ink, fontSize: 12, fontWeight: '900', marginTop: 12, marginBottom: 7 }, input: { minHeight: 47, borderWidth: 1, borderColor: base.line, borderRadius: 8, paddingHorizontal: 12, color: base.ink, backgroundColor: '#fff' }, textarea: { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' }, filePicker: { minHeight: 50, borderWidth: 1, borderColor: '#9dbce0', borderRadius: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f4f8fc' }, filePickerText: { color: '#2463ae', fontWeight: '800', flex: 1 }, photoActions: { flexDirection: 'row', gap: 8, marginTop: 8 }, photoButton: { minHeight: 42, flex: 1, borderWidth: 1, borderColor: '#9dbce0', borderRadius: 8, backgroundColor: '#f4f8fc', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, photoText: { color: '#2463ae', fontSize: 12, fontWeight: '800' }, fileWarning: { color: '#8b5a15', backgroundColor: '#fff6e6', padding: 9, borderRadius: 7, fontSize: 11, lineHeight: 16, marginTop: 7 }, modalSubmit: { marginTop: 20, minHeight: 50 },
});
