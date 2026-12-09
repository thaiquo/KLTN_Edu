import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { AlertTriangle, ChevronRight, Clock3, FileWarning, Paperclip, RefreshCw, Scale, Send, X } from 'lucide-react-native';
import { useAuth } from '../../../src/auth/AuthProvider';
import { studentDisputesApi, type DisputeUploadAsset, type EligibleDisputeSession, type StudentDispute } from '../../../src/api/studentDisputes';
import { AppShell } from '../../../src/components/AppShell';
import { base } from '../../../src/theme/tokens';
import { DISPUTE_MIME_TYPES, disputeStatus, formatDisputeTime, MAX_DISPUTE_REASON, validateDisputeDraft } from '../../../src/disputes/presentation';

type ViewMode = 'ELIGIBLE' | 'HISTORY';

export default function StudentDisputes() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ classroomId?: string }>();
  const classroomId = params.classroomId && Number.isFinite(Number(params.classroomId)) ? Number(params.classroomId) : undefined;
  const [mode, setMode] = useState<ViewMode>('ELIGIBLE');
  const [editor, setEditor] = useState<EligibleDisputeSession | null>(null);
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<DisputeUploadAsset | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const enabled = user?.activeRole === 'STUDENT';
  const eligible = useQuery({
    queryKey: ['studentDisputeEligible', classroomId],
    queryFn: () => studentDisputesApi.eligible({ classroomId }),
    enabled,
  });
  const history = useQuery({ queryKey: ['studentDisputes'], queryFn: () => studentDisputesApi.list(), enabled });
  const data = useMemo(() => mode === 'ELIGIBLE' ? eligible.data?.content || [] : history.data?.content || [], [eligible.data?.content, history.data?.content, mode]);
  const activeQuery = mode === 'ELIGIBLE' ? eligible : history;

  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;

  function startDispute(item: EligibleDisputeSession) {
    setReason('');
    setFile(null);
    setEditor(item);
  }

  async function chooseEvidence() {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: [...DISPUTE_MIME_TYPES], copyToCacheDirectory: true });
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      const selected: DisputeUploadAsset = {
        uri: asset.uri,
        name: asset.name,
        mimeType: (asset.mimeType || '').split(';', 1)[0].toLowerCase(),
        size: asset.size,
        file: asset.file,
      };
      const error = validateDisputeDraft('Nội dung tạm', selected);
      if (error) return Alert.alert('File minh chứng chưa hợp lệ', error);
      setFile(selected);
    } catch (cause) {
      Alert.alert('Không thể chọn file', cause instanceof Error ? cause.message : 'Vui lòng thử lại.');
    }
  }

  async function submit() {
    if (!editor || submitting) return;
    const validation = validateDisputeDraft(reason, file);
    if (validation) return Alert.alert('Chưa thể gửi khiếu nại', validation);
    setSubmitting(true);
    try {
      const normalizedReason = reason.trim();
      const result = file
        ? await studentDisputesApi.openWithFile(editor.agreementId, editor.sessionId, normalizedReason, file)
        : await studentDisputesApi.openText(editor.agreementId, editor.sessionId, normalizedReason);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['studentDisputeEligible'] }),
        queryClient.invalidateQueries({ queryKey: ['studentDisputes'] }),
      ]);
      setEditor(null);
      setReason('');
      setFile(null);
      setMode('HISTORY');
      Alert.alert('Đã tiếp nhận khiếu nại', `Buổi #${editor.sessionId} đang được giữ quyết toán và chờ hệ thống xác nhận on-chain (${result.transactionStatus}). Bạn có thể theo dõi tiến trình trong Lịch sử.`);
    } catch (cause) {
      Alert.alert('Chưa gửi được khiếu nại', cause instanceof Error ? cause.message : 'Vui lòng kiểm tra thời hạn và thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return <AppShell active="contracts" title="Khiếu nại buổi học" role="STUDENT">
    <FlatList<EligibleDisputeSession | StudentDispute>
      data={data}
      keyExtractor={item => mode === 'ELIGIBLE' ? `${(item as EligibleDisputeSession).agreementId}-${(item as EligibleDisputeSession).sessionId}` : (item as StudentDispute).id}
      refreshing={activeQuery.isRefetching}
      onRefresh={() => void activeQuery.refetch()}
      contentContainerStyle={styles.content}
      ListHeaderComponent={<>
        <Text style={styles.eyebrow}>BẢO VỆ QUYỀN LỢI HỌC VIÊN</Text>
        <Text style={styles.title}>Khiếu nại buổi học</Text>
        <Text style={styles.intro}>Chỉ các buổi cả hai đã điểm danh, quyết toán đã được đề xuất và còn trong hạn 24 giờ mới có thể gửi đơn. Việc gửi đơn không yêu cầu mở MetaMask; backend EduConnect ghi mã băm bằng chứng và giữ riêng khoản quyết toán của bạn trên blockchain.</Text>
        {classroomId ? <View style={styles.scope}><Text style={styles.scopeText}>Đang lọc theo lớp #{classroomId}</Text><Pressable onPress={() => router.replace('/(app)/disputes')}><Text style={styles.clear}>Xem tất cả</Text></Pressable></View> : null}
        <View style={styles.tabs}>
          <Tab active={mode === 'ELIGIBLE'} label={`Có thể khiếu nại (${eligible.data?.totalElements ?? 0})`} onPress={() => setMode('ELIGIBLE')} />
          <Tab active={mode === 'HISTORY'} label={`Lịch sử (${history.data?.totalElements ?? 0})`} onPress={() => setMode('HISTORY')} />
        </View>
        {mode === 'ELIGIBLE' ? <View style={styles.warning}><Clock3 size={18} color="#8b5a15" /><Text style={styles.warningText}>Hạn hiển thị do máy chủ quyết định. Nếu thời hạn vừa hết, máy chủ sẽ từ chối an toàn dù màn hình chưa kịp làm mới.</Text></View> : null}
      </>}
      renderItem={({ item }) => mode === 'ELIGIBLE'
        ? <EligibleCard item={item as EligibleDisputeSession} onOpen={startDispute} />
        : <HistoryCard item={item as StudentDispute} />}
      ListEmptyComponent={activeQuery.isPending
        ? <State loading text="Đang kiểm tra dữ liệu khiếu nại…" />
        : activeQuery.isError
          ? <State error text={activeQuery.error instanceof Error ? activeQuery.error.message : 'Không thể tải dữ liệu.'} onRetry={() => void activeQuery.refetch()} />
          : <State text={mode === 'ELIGIBLE' ? 'Hiện không có buổi nào đủ điều kiện khiếu nại.' : 'Bạn chưa gửi khiếu nại buổi học nào.'} />}
    />
    <Modal visible={Boolean(editor)} transparent animationType="slide" onRequestClose={() => !submitting && setEditor(null)}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modal}>
          <View style={styles.modalHead}><View><Text style={styles.modalTitle}>Mở khiếu nại Buổi #{editor?.sessionId}</Text><Text numberOfLines={1} style={styles.modalClass}>{editor?.className || `Lớp #${editor?.classroomId}`}</Text></View><Pressable disabled={submitting} onPress={() => setEditor(null)} style={styles.close}><X size={21} color={base.ink} /></Pressable></View>
          <ScrollView keyboardShouldPersistTaps="handled">
            <View style={styles.dangerNote}><AlertTriangle size={18} color={base.danger} /><Text style={styles.dangerText}>Chỉ gửi thông tin đúng sự thật. Sau khi tiếp nhận, khoản quyết toán của riêng buổi này sẽ được tạm giữ để Staff/Admin thẩm định.</Text></View>
            <Text style={styles.label}>Lý do chi tiết</Text>
            <TextInput value={reason} onChangeText={setReason} maxLength={MAX_DISPUTE_REASON} multiline textAlignVertical="top" placeholder="Mô tả diễn biến, thời điểm và nội dung cần xem xét…" style={styles.input} editable={!submitting} />
            <Text style={styles.counter}>{reason.length}/{MAX_DISPUTE_REASON}</Text>
            <Text style={styles.label}>Minh chứng (không bắt buộc)</Text>
            {file ? <View style={styles.file}><Paperclip size={17} color="#2463ae" /><View style={{ flex: 1 }}><Text numberOfLines={1} style={styles.fileName}>{file.name}</Text><Text style={styles.fileMeta}>{file.size ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : file.mimeType}</Text></View><Pressable disabled={submitting} onPress={() => setFile(null)}><X size={19} color={base.danger} /></Pressable></View>
              : <Pressable disabled={submitting} onPress={() => void chooseEvidence()} style={styles.pick}><Paperclip size={18} color="#2463ae" /><Text style={styles.pickText}>Chọn ảnh, video, audio hoặc tài liệu</Text></Pressable>}
            <Text style={styles.help}>Tối đa 50 MB. Hệ thống lưu file bảo mật và ghi SHA-256 để đối chiếu tính toàn vẹn.</Text>
            <Pressable disabled={submitting} onPress={() => void submit()} style={[styles.submit, submitting && styles.disabled]}>{submitting ? <ActivityIndicator color="#fff" /> : <Send size={18} color="#fff" />}<Text style={styles.submitText}>{submitting ? 'Đang gửi và ghi nhận…' : 'Xác nhận gửi khiếu nại'}</Text></Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </AppShell>;
}

function Tab({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) { return <Pressable onPress={onPress} style={[styles.tab, active && styles.tabActive]}><Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text></Pressable>; }

function EligibleCard({ item, onOpen }: { item: EligibleDisputeSession; onOpen: (item: EligibleDisputeSession) => void }) {
  return <View style={styles.card}><View style={styles.cardHead}><View style={styles.icon}><FileWarning size={21} color="#bb3f52" /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.className || `Lớp học #${item.classroomId}`}</Text><Text style={styles.cardSub}>Buổi #{item.sessionId}</Text></View></View><View style={styles.deadline}><Clock3 size={15} color="#8b5a15" /><Text style={styles.deadlineText}>Hạn gửi: {formatDisputeTime(item.disputeDeadline)}</Text></View><Pressable onPress={() => onOpen(item)} style={styles.openButton}><Text style={styles.openButtonText}>Gửi khiếu nại buổi này</Text><ChevronRight size={18} color="#fff" /></Pressable></View>;
}

function HistoryCard({ item }: { item: StudentDispute }) {
  const tone = disputeStatus(item.status);
  return <Pressable onPress={() => router.push({ pathname: '/(app)/disputes/[disputeId]', params: { disputeId: item.id } })} style={styles.card}><View style={styles.cardHead}><View style={[styles.icon, { backgroundColor: tone.background }]}><Scale size={21} color={tone.foreground} /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle}>{item.className || `Lớp học #${item.classroomId || '—'}`}</Text><Text style={styles.cardSub}>Buổi #{item.sessionId} · {formatDisputeTime(item.submittedAt)}</Text></View><ChevronRight size={19} color={base.muted} /></View><View style={[styles.status, { backgroundColor: tone.background }]}><Text style={[styles.statusText, { color: tone.foreground }]}>{tone.label}</Text></View><Text numberOfLines={2} style={styles.reason}>{item.reason}</Text></Pressable>;
}

function State({ loading, error, text, onRetry }: { loading?: boolean; error?: boolean; text: string; onRetry?: () => void }) { return <View style={styles.state}>{loading ? <ActivityIndicator color="#2463ae" /> : error ? <AlertTriangle size={30} color={base.danger} /> : <Scale size={30} color={base.muted} />}<Text style={[styles.stateText, error && { color: base.danger }]}>{text}</Text>{onRetry ? <Pressable onPress={onRetry} style={styles.retry}><RefreshCw size={16} color="#fff" /><Text style={styles.retryText}>Thử lại</Text></Pressable> : null}</View>; }

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 18, paddingBottom: 42 }, eyebrow: { color: '#2463ae', fontSize: 10, fontWeight: '900', marginTop: 5 }, title: { color: base.ink, fontSize: 28, fontWeight: '900', marginTop: 6 }, intro: { color: base.muted, lineHeight: 20, marginTop: 8 }, scope: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#e8f1fb', borderRadius: 8, padding: 10, marginTop: 12 }, scopeText: { color: '#245a9b', fontWeight: '800', fontSize: 12 }, clear: { color: '#2463ae', fontWeight: '900', fontSize: 12 }, tabs: { flexDirection: 'row', gap: 8, marginTop: 17, marginBottom: 12 }, tab: { flex: 1, paddingVertical: 11, paddingHorizontal: 8, borderWidth: 1, borderColor: base.line, borderRadius: 8, backgroundColor: '#fff', alignItems: 'center' }, tabActive: { backgroundColor: '#2463ae', borderColor: '#2463ae' }, tabText: { color: base.muted, fontSize: 12, fontWeight: '800' }, tabTextActive: { color: '#fff' }, warning: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: '#fff8e8', borderWidth: 1, borderColor: '#f0d69e', borderRadius: 8, padding: 11, marginBottom: 12 }, warningText: { color: '#805820', flex: 1, fontSize: 11, lineHeight: 17 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 15, marginBottom: 11 }, cardHead: { flexDirection: 'row', alignItems: 'center', gap: 11 }, icon: { width: 42, height: 42, borderRadius: 9, backgroundColor: '#fff0f2', alignItems: 'center', justifyContent: 'center' }, cardTitle: { color: base.ink, fontWeight: '900', fontSize: 15 }, cardSub: { color: base.muted, fontSize: 11, marginTop: 4 }, deadline: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 13, backgroundColor: '#fff8e8', padding: 9, borderRadius: 7 }, deadlineText: { color: '#8b5a15', fontWeight: '800', fontSize: 11 }, openButton: { marginTop: 11, minHeight: 44, borderRadius: 8, backgroundColor: '#bb3f52', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, openButtonText: { color: '#fff', fontWeight: '900', fontSize: 13 }, status: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, marginTop: 12 }, statusText: { fontWeight: '900', fontSize: 11 }, reason: { color: base.muted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  state: { alignItems: 'center', padding: 32, gap: 10 }, stateText: { color: base.muted, textAlign: 'center', lineHeight: 19 }, retry: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#2463ae', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 }, retryText: { color: '#fff', fontWeight: '900' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12,25,34,0.42)' }, modal: { maxHeight: '90%', backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, paddingBottom: Platform.OS === 'ios' ? 28 : 20 }, modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 13 }, modalTitle: { color: base.ink, fontWeight: '900', fontSize: 19 }, modalClass: { color: base.muted, marginTop: 4, maxWidth: 290 }, close: { width: 38, height: 38, borderRadius: 19, backgroundColor: base.background, alignItems: 'center', justifyContent: 'center' }, dangerNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 8, padding: 11, backgroundColor: '#fff0f2', marginBottom: 15 }, dangerText: { color: '#8d3948', fontSize: 11, lineHeight: 17, flex: 1 }, label: { color: base.ink, fontWeight: '900', fontSize: 13, marginBottom: 7 }, input: { minHeight: 126, borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 12, color: base.ink, backgroundColor: '#fff', lineHeight: 20 }, counter: { color: base.muted, textAlign: 'right', fontSize: 10, marginTop: 4, marginBottom: 13 }, pick: { minHeight: 48, borderWidth: 1, borderStyle: 'dashed', borderColor: '#8ab1dd', borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#f6faff' }, pickText: { color: '#2463ae', fontWeight: '800', fontSize: 12 }, file: { minHeight: 56, borderWidth: 1, borderColor: '#8ab1dd', borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 10, backgroundColor: '#f6faff' }, fileName: { color: base.ink, fontWeight: '800', fontSize: 12 }, fileMeta: { color: base.muted, fontSize: 10, marginTop: 3 }, help: { color: base.muted, fontSize: 10, lineHeight: 15, marginTop: 6 }, submit: { minHeight: 50, borderRadius: 8, backgroundColor: '#bb3f52', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 18 }, submitText: { color: '#fff', fontWeight: '900' }, disabled: { opacity: 0.55 },
});
