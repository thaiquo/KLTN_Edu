import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, KeyboardAvoidingView, Linking, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { AlertTriangle, Bot, ChevronDown, ChevronRight, MessageCircle, RotateCcw, Send, Sparkles, Star, X } from 'lucide-react-native';
import { router, type Href, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { aiChatApi, type AiChatResponse } from '../../api/aiChat';
import { useAuth } from '../../auth/AuthProvider';
import { publicWebUrl } from '../../config/runtime';
import { aiChatHistory } from '../../storage/aiChatHistory';
import { base, themeForRole } from '../../theme/tokens';
import { aiChatActionTarget, aiChatButtonBounds, aiChatPageType, aiChatStorageKey, aiChatToolTarget, clampAiChatButton, conversationForAi, isAiChatHistoryReady, snapAiChatButton, type AiChatButtonPosition, type AiChatNavigationTarget, type StoredAiChatMessage } from '../../utils/aiChat';

const MAX_MESSAGE_LENGTH = 1000;
const SUGGESTIONS = ['EduConnect là gì?', 'Tôi có thể làm gì ở đây?', 'Tìm gia sư phù hợp', 'Xem lớp và bài tập của tôi'];

export function AiChatWidget() {
  const { user, restoring } = useAuth();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const theme = themeForRole(user?.activeRole);
  const storageKey = useMemo(() => aiChatStorageKey(user?.id, user?.activeRole), [user?.activeRole, user?.id]);
  const storageKeyRef = useRef(storageKey);
  const scrollRef = useRef<ScrollView>(null);
  const floatingPosition = useRef(new Animated.ValueXY()).current;
  const floatingPositionRef = useRef<AiChatButtonPosition | null>(null);
  const dragOriginRef = useRef<AiChatButtonPosition>({ x: 0, y: 0 });
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<StoredAiChatMessage[]>([]);
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedMessage, setLastFailedMessage] = useState('');
  const [knowledgeState, setKnowledgeState] = useState('');
  const floatingBounds = useMemo(() => aiChatButtonBounds(width, height, insets.top, insets.bottom, user ? 68 : 8), [height, insets.bottom, insets.top, user, width]);
  const floatingPanResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
    onPanResponderGrant: () => { dragOriginRef.current = floatingPositionRef.current || { x: floatingBounds.maxX, y: floatingBounds.maxY }; },
    onPanResponderMove: (_, gesture) => {
      const next = clampAiChatButton({ x: dragOriginRef.current.x + gesture.dx, y: dragOriginRef.current.y + gesture.dy }, floatingBounds);
      floatingPositionRef.current = next;
      floatingPosition.setValue(next);
    },
    onPanResponderRelease: () => {
      const next = snapAiChatButton(floatingPositionRef.current || dragOriginRef.current, floatingBounds);
      floatingPositionRef.current = next;
      Animated.spring(floatingPosition, { toValue: next, useNativeDriver: false, damping: 19, stiffness: 210, mass: .8 }).start();
    },
    onPanResponderTerminate: () => {
      const next = snapAiChatButton(floatingPositionRef.current || dragOriginRef.current, floatingBounds);
      floatingPositionRef.current = next;
      Animated.spring(floatingPosition, { toValue: next, useNativeDriver: false, damping: 19, stiffness: 210, mass: .8 }).start();
    },
  }), [floatingBounds, floatingPosition]);

  useEffect(() => {
    const next = floatingPositionRef.current
      ? clampAiChatButton(floatingPositionRef.current, floatingBounds)
      : { x: floatingBounds.maxX, y: floatingBounds.maxY };
    floatingPositionRef.current = next;
    floatingPosition.setValue(next);
  }, [floatingBounds, floatingPosition]);

  useEffect(() => {
    storageKeyRef.current = storageKey;
    setMessages([]); setInput(''); setError(''); setSending(false); setLoadedStorageKey(null);
    let active = true;
    void aiChatHistory.load(storageKey).then(items => { if (active && storageKeyRef.current === storageKey) { setMessages(items); setLoadedStorageKey(storageKey); } });
    return () => { active = false; };
  }, [storageKey]);

  useEffect(() => { if (isAiChatHistoryReady(loadedStorageKey, storageKey)) void aiChatHistory.save(storageKey, messages); }, [loadedStorageKey, messages, storageKey]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const refresh = () => void aiChatApi.knowledgeStatus().then(status => { if (active) setKnowledgeState(status.state || (status.available ? 'READY' : 'FAILED')); })
      .catch(() => { if (active) setKnowledgeState('FAILED'); });
    refresh();
    const timer = setInterval(refresh, 15_000);
    return () => { active = false; clearInterval(timer); };
  }, [open]);

  useEffect(() => { if (open) requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true })); }, [messages, open, sending]);

  async function openTarget(target: AiChatNavigationTarget | null) {
    if (!target) return;
    if (target.href) { setOpen(false); router.push(target.href as Href); return; }
    if (target.webPath && publicWebUrl) { setOpen(false); await Linking.openURL(`${publicWebUrl}${target.webPath}`); return; }
    setError('Chưa cấu hình địa chỉ Web để mở chức năng nâng cao.');
  }

  async function submit(raw = input, retry = false) {
    const safe = raw.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!safe || sending || !isAiChatHistoryReady(loadedStorageKey, storageKey)) return;
    const requestKey = storageKey;
    const conversation = conversationForAi(messages);
    if (!retry) setMessages(current => [...current, { id: uniqueId('user'), role: 'USER', content: safe }]);
    setInput(''); setError(''); setLastFailedMessage(''); setSending(true);
    try {
      const response = await aiChatApi.send({ message: safe, conversation, pageContext: { currentRoute: pathname.slice(0, 160), pageType: aiChatPageType(pathname) } });
      if (storageKeyRef.current !== requestKey) return;
      setMessages(current => [...current, responseMessage(response)]);
    } catch (cause) {
      if (storageKeyRef.current !== requestKey) return;
      setError(cause instanceof Error ? cause.message : 'Không thể kết nối trợ lý EduConnect.');
      setLastFailedMessage(safe);
      setMessages(current => [...current, { id: uniqueId('error'), role: 'ASSISTANT', content: 'Tôi đang gặp sự cố kết nối. Bạn vui lòng thử lại sau ít phút.', error: true }]);
    } finally { if (storageKeyRef.current === requestKey) setSending(false); }
  }

  if (restoring) return null;
  return <>
    <Animated.View {...floatingPanResponder.panHandlers} style={[styles.floating, { backgroundColor: theme.primary, transform: floatingPosition.getTranslateTransform() }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Mở trợ lý EduConnect" accessibilityHint="Chạm để mở hoặc giữ và kéo để di chuyển" onPress={() => setOpen(true)} style={styles.floatingButton}><MessageCircle size={25} color="#fff" /></Pressable>
    </Animated.View>
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
      <KeyboardAvoidingView style={styles.modal} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.header, { paddingTop: insets.top, minHeight: 68 + insets.top }]}><View style={[styles.botIcon, { backgroundColor: theme.primary }]}><Sparkles size={18} color="#fff" /></View><View style={styles.headerCopy}><Text style={styles.headerTitle}>Trợ lý EduConnect</Text><Text style={[styles.status, { color: knowledgeState === 'READY' ? base.success : '#a46512' }]}>{knowledgeState === 'READY' ? 'Sẵn sàng hỗ trợ' : knowledgeState === 'INDEXING' ? 'Đang đồng bộ tri thức' : 'Hỗ trợ giới hạn'}</Text></View><Pressable accessibilityLabel="Đóng trợ lý" hitSlop={10} onPress={() => setOpen(false)} style={styles.close}><X size={21} color={base.muted} /></Pressable></View>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.messages} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
          {knowledgeState && knowledgeState !== 'READY' ? <View style={styles.warning}>{knowledgeState === 'INDEXING' ? <ActivityIndicator size="small" color="#9a650f" /> : <AlertTriangle size={17} color="#9a650f" />}<Text style={styles.warningText}>{knowledgeState === 'INDEXING' ? 'Kho tri thức đang cập nhật. Các câu hỏi dữ liệu cá nhân vẫn hoạt động.' : 'Kho tri thức tạm thời chưa sẵn sàng. Trợ lý sẽ không suy diễn khi thiếu nguồn.'}</Text></View> : null}
          {!isAiChatHistoryReady(loadedStorageKey, storageKey) ? <ActivityIndicator color={theme.primary} style={{ marginTop: 24 }} /> : null}
          {isAiChatHistoryReady(loadedStorageKey, storageKey) && messages.length === 0 ? <View style={styles.welcome}><View style={styles.welcomeTitle}><Bot size={17} color={theme.primary} /><Text style={styles.strong}>Xin chào</Text></View><Text style={styles.body}>Tôi có thể hỗ trợ bạn tìm hiểu EduConnect, tìm gia sư/lớp và xem dữ liệu học tập theo quyền tài khoản.</Text><View style={styles.chips}>{SUGGESTIONS.map(item => <Pressable key={item} disabled={sending} onPress={() => void submit(item)} style={styles.suggestion}><Text style={styles.suggestionText}>{item}</Text></Pressable>)}</View></View> : null}
          {messages.map(message => <MessageBubble key={message.id} message={message} color={theme.primary} onAction={id => void openTarget(aiChatActionTarget(id, Boolean(user)))} onTool={(type, id) => void openTarget(aiChatToolTarget(type, id))} />)}
          {sending ? <View style={styles.loadingBubble}><ActivityIndicator size="small" color={theme.primary} /><Text style={styles.loadingText}>Đang trả lời...</Text></View> : null}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 6 : 10) }]}>{error ? <View style={styles.errorRow}><Text style={styles.errorText}>{error}</Text>{lastFailedMessage ? <Pressable disabled={sending} onPress={() => void submit(lastFailedMessage, true)} style={styles.retry}><RotateCcw size={14} color={base.danger} /><Text style={styles.retryText}>Thử lại</Text></Pressable> : null}</View> : null}<View style={styles.composer}><TextInput value={input} onChangeText={value => setInput(value.slice(0, MAX_MESSAGE_LENGTH))} editable={!sending && loadedStorageKey === storageKey} multiline maxLength={MAX_MESSAGE_LENGTH} placeholder="Nhập câu hỏi..." placeholderTextColor="#8b99a4" style={styles.input} /><Pressable accessibilityLabel="Gửi câu hỏi" disabled={sending || !input.trim() || loadedStorageKey !== storageKey} onPress={() => void submit()} style={[styles.send, { backgroundColor: sending || !input.trim() || loadedStorageKey !== storageKey ? '#b8c2ca' : theme.primary }]}>{sending ? <ActivityIndicator size="small" color="#fff" /> : <Send size={18} color="#fff" />}</Pressable></View><Text style={styles.counter}>{input.length}/{MAX_MESSAGE_LENGTH}</Text></View>
      </KeyboardAvoidingView>
    </Modal>
  </>;
}

function MessageBubble({ message, color, onAction, onTool }: { message: StoredAiChatMessage; color: string; onAction(id: string): void; onTool(type: string, id: unknown): void }) {
  const user = message.role === 'USER';
  const [sourcesOpen, setSourcesOpen] = useState(false);
  return <View style={[styles.bubbleRow, user && styles.bubbleRowUser]}><View style={[styles.bubble, user ? { backgroundColor: color, borderColor: color } : message.error ? styles.errorBubble : styles.assistantBubble]}><Text selectable style={[styles.bubbleText, user && { color: '#fff' }, message.error && { color: base.danger }]}>{message.content}</Text>
    {!user && message.toolResult ? <ToolResult result={message.toolResult} onAction={onAction} onTool={onTool} color={color} /> : null}
    {!user && message.sources?.length ? <View style={styles.sourceBox}><Pressable onPress={() => setSourcesOpen(value => !value)} style={styles.sourceButton}><Text style={[styles.sourceButtonText, { color }]}>{sourcesOpen ? 'Ẩn nguồn' : 'Xem nguồn'}</Text><ChevronDown size={13} color={color} style={{ transform: [{ rotate: sourcesOpen ? '180deg' : '0deg' }] }} /></Pressable>{sourcesOpen ? message.sources.map((source, index) => <View key={`${source.title}-${index}`} style={{ marginTop: 5 }}><Text style={styles.sourceTitle}>{source.title || 'Nguồn EduConnect'}</Text>{source.section ? <Text style={styles.sourceSection}>{source.section}</Text> : null}</View>) : null}</View> : null}
    {!user && message.actions?.length ? <View style={styles.chips}>{message.actions.map(action => <Pressable key={action.id} onPress={() => onAction(action.id)} style={styles.action}><Text style={[styles.actionText, { color }]}>{action.label}</Text></Pressable>)}</View> : null}
  </View></View>;
}

function ToolResult({ result, onAction, onTool, color }: { result: Record<string, unknown>; onAction(id: string): void; onTool(type: string, id: unknown): void; color: string }) {
  const type = String(result.type || '');
  const items = Array.isArray(result.items) ? result.items.filter(isRecord) : [];
  if (!type || !items.length) return null;
  const matching = type === 'TUTOR_MATCHES' || type === 'CLASS_MATCHES';
  const meta = privateMeta(type);
  if (!matching && !meta) return null;
  return <View style={styles.toolBox}><View style={styles.toolHeader}><Text style={styles.toolTitle}>{matching ? (type === 'TUTOR_MATCHES' ? 'Gia sư phù hợp' : 'Lớp phù hợp') : meta?.title}</Text>{Number.isFinite(Number(result.totalCount)) ? <Text style={styles.total}>{String(result.totalCount)}</Text> : null}</View>{items.slice(0, 5).map((item, index) => matching ? <MatchCard key={index} type={type} item={item} color={color} onTool={onTool} /> : <PrivateCard key={index} type={type} item={item} meta={meta!} color={color} onAction={onAction} />)}</View>;
}

function MatchCard({ type, item, color, onTool }: { type: string; item: Record<string, unknown>; color: string; onTool(type: string, id: unknown): void }) {
  const tutor = type === 'TUTOR_MATCHES';
  const title = String((tutor ? item.displayName : item.title) || (tutor ? 'Gia sư EduConnect' : 'Lớp học EduConnect'));
  const detail = [tutor ? item.matchedSubject : item.subjectName, tutor ? item.matchedLevel : item.levelName, item.teachingMode].filter(Boolean).join(' · ');
  const reasons = Array.isArray(item.matchingReasons) ? item.matchingReasons.filter(value => typeof value === 'string').slice(0, 2) : [];
  const score = Number(item.matchPercentage);
  return <View style={styles.resultCard}><View style={styles.resultTop}><View style={{ flex: 1 }}><Text style={styles.resultTitle}>{title}</Text>{detail ? <Text style={[styles.resultDetail, { color }]}>{detail}</Text> : null}</View>{Number.isFinite(score) ? <Text style={styles.score}>{Math.round(score)}%</Text> : null}</View>{Number.isFinite(Number(item.averageRating)) ? <View style={styles.rating}><Star size={12} color="#d98c10" fill="#d98c10" /><Text style={styles.tag}>{Number(item.averageRating).toFixed(1)}</Text></View> : null}{reasons.map((reason, index) => <Text key={index} style={styles.reason}>• {String(reason)}</Text>)}<Pressable onPress={() => onTool(tutor ? 'VIEW_TUTOR' : 'VIEW_CLASS', tutor ? item.tutorId : item.classId)} style={styles.resultAction}><Text style={[styles.actionText, { color }]}>{tutor ? 'Xem hồ sơ' : 'Xem lớp'}</Text><ChevronRight size={13} color={color} /></Pressable></View>;
}

function PrivateCard({ type, item, meta, color, onAction }: { type: string; item: Record<string, unknown>; meta: { title: string; action: string; button: string }; color: string; onAction(id: string): void }) {
  const title = privateTitle(type, item);
  const subtitle = [item.className, item.sessionDate, item.status].filter(value => value && String(value) !== title).join(' · ');
  return <View style={styles.resultCard}><Text style={styles.resultTitle}>{title}</Text>{subtitle ? <Text style={styles.resultSubtitle}>{subtitle}</Text> : null}<Pressable onPress={() => onAction(meta.action)} style={styles.resultAction}><Text style={[styles.actionText, { color }]}>{meta.button}</Text><ChevronRight size={13} color={color} /></Pressable></View>;
}

function privateMeta(type: string) {
  const map: Record<string, { title: string; action: string; button: string }> = {
    STUDENT_CLASSES: { title: 'Lớp của tôi', action: 'OPEN_STUDENT_CLASSES', button: 'Mở lớp' }, TUTOR_CLASSES: { title: 'Lớp đang dạy', action: 'OPEN_TUTOR_CLASSES', button: 'Mở lớp' }, STUDENT_SCHEDULE: { title: 'Lịch học', action: 'OPEN_STUDENT_SCHEDULE', button: 'Mở lịch' }, TUTOR_SCHEDULE: { title: 'Lịch dạy', action: 'OPEN_TUTOR_SCHEDULE', button: 'Mở lịch' }, STUDENT_HOMEWORK: { title: 'Bài tập', action: 'OPEN_STUDENT_HOMEWORK', button: 'Mở bài tập' }, TUTOR_PENDING_HOMEWORK: { title: 'Chờ chấm bài', action: 'OPEN_TUTOR_HOMEWORK', button: 'Mở chấm bài' }, STUDENT_ENROLLMENT_REQUESTS: { title: 'Yêu cầu tham gia', action: 'OPEN_STUDENT_CLASSES', button: 'Mở lớp' }, TUTOR_ENROLLMENT_REQUESTS: { title: 'Yêu cầu học viên', action: 'OPEN_TUTOR_ENROLLMENT_REQUESTS', button: 'Mở yêu cầu' }, STUDENT_CONTRACTS: { title: 'Hợp đồng', action: 'OPEN_STUDENT_CONTRACTS', button: 'Mở hợp đồng' }, TUTOR_CONTRACTS: { title: 'Hợp đồng', action: 'OPEN_TUTOR_CONTRACTS', button: 'Mở hợp đồng' }, PAYMENT_STATUS: { title: 'Thanh toán ký quỹ', action: 'OPEN_STUDENT_WALLET', button: 'Mở ví' }, TUTOR_SETTLEMENTS: { title: 'Quyết toán', action: 'OPEN_TUTOR_CONTRACTS', button: 'Mở quyết toán' }, TUTOR_AVAILABILITY: { title: 'Lịch rảnh', action: 'OPEN_TUTOR_AVAILABILITY', button: 'Mở lịch rảnh' },
  };
  return map[type] || null;
}

function privateTitle(type: string, item: Record<string, unknown>) { if (type.includes('SCHEDULE')) return String(item.topic || item.className || 'Buổi học'); if (type.includes('HOMEWORK')) return String(item.title || item.className || 'Bài tập'); if (type.includes('REQUESTS')) return String(item.className || 'Yêu cầu tham gia lớp'); if (type.includes('CONTRACT') || type === 'PAYMENT_STATUS') return String(item.className || 'Hợp đồng EduConnect'); return String(item.title || item.className || 'Dữ liệu EduConnect'); }
function responseMessage(response: AiChatResponse): StoredAiChatMessage { return { id: uniqueId('assistant'), role: 'ASSISTANT', content: response.message || 'Tôi chưa thể phản hồi lúc này. Vui lòng thử lại sau.', intent: response.intent, sources: Array.isArray(response.sources) ? response.sources : [], actions: Array.isArray(response.actions) ? response.actions : [], toolResult: isRecord(response.toolResult) ? response.toolResult : null }; }
function uniqueId(prefix: string) { return `${Date.now()}-${prefix}-${Math.random().toString(36).slice(2, 8)}`; }
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === 'object' && !Array.isArray(value); }

const styles = StyleSheet.create({
  floating: { position: 'absolute', left: 0, top: 0, zIndex: 900, elevation: 12, width: 55, height: 55, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#ffffffcc', shadowColor: '#10263d', shadowOpacity: .25, shadowRadius: 9, shadowOffset: { width: 0, height: 5 } }, floatingButton: { width: '100%', height: '100%', borderRadius: 28, alignItems: 'center', justifyContent: 'center' }, modal: { flex: 1, backgroundColor: '#f5f8fa' }, header: { minHeight: 68, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: base.line, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 11 }, botIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }, headerCopy: { flex: 1 }, headerTitle: { color: base.ink, fontSize: 15, fontWeight: '900' }, status: { fontSize: 11, fontWeight: '800', marginTop: 2 }, close: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#f1f4f6', alignItems: 'center', justifyContent: 'center' }, messages: { padding: 14, paddingBottom: 22, flexGrow: 1 }, warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderWidth: 1, borderColor: '#f0d39a', backgroundColor: '#fff8e8', borderRadius: 10, padding: 10, marginBottom: 12 }, warningText: { flex: 1, color: '#7b5414', fontSize: 11, lineHeight: 16, fontWeight: '700' }, welcome: { borderWidth: 1, borderColor: base.line, backgroundColor: '#fff', borderRadius: 16, padding: 14 }, welcomeTitle: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 7 }, strong: { color: base.ink, fontWeight: '900', fontSize: 14 }, body: { color: base.muted, fontSize: 13, lineHeight: 19 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 11 }, suggestion: { borderWidth: 1, borderColor: base.line, backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 10, paddingVertical: 7 }, suggestionText: { color: base.ink, fontSize: 11, fontWeight: '800' }, bubbleRow: { alignItems: 'flex-start', marginTop: 10 }, bubbleRowUser: { alignItems: 'flex-end' }, bubble: { maxWidth: '88%', borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 }, assistantBubble: { backgroundColor: '#fff', borderColor: base.line }, errorBubble: { backgroundColor: '#fff2f3', borderColor: '#f2c6cc' }, bubbleText: { color: base.ink, fontSize: 13, lineHeight: 19 }, loadingBubble: { alignSelf: 'flex-start', marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: base.line, backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 }, loadingText: { color: base.muted, fontWeight: '700', fontSize: 12 }, sourceBox: { marginTop: 9 }, sourceButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#edf5ff', borderRadius: 14, paddingHorizontal: 9, paddingVertical: 5 }, sourceButtonText: { fontSize: 10, fontWeight: '900' }, sourceTitle: { color: base.ink, fontSize: 10, fontWeight: '800' }, sourceSection: { color: base.muted, fontSize: 9, marginTop: 1 }, action: { borderWidth: 1, borderColor: '#c9ddf5', backgroundColor: '#edf5ff', borderRadius: 15, paddingHorizontal: 9, paddingVertical: 5 }, actionText: { fontSize: 10, fontWeight: '900' }, toolBox: { marginTop: 10, backgroundColor: '#f3f6f8', borderRadius: 13, padding: 9 }, toolHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }, toolTitle: { color: base.muted, fontSize: 10, fontWeight: '900', textTransform: 'uppercase' }, total: { color: base.muted, backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2, fontSize: 9, fontWeight: '900' }, resultCard: { borderWidth: 1, borderColor: '#e3e9ed', backgroundColor: '#fff', borderRadius: 11, padding: 10, marginTop: 6 }, resultTop: { flexDirection: 'row', gap: 7 }, resultTitle: { color: base.ink, fontSize: 12, fontWeight: '900', lineHeight: 16 }, resultDetail: { fontSize: 10, fontWeight: '800', marginTop: 2 }, resultSubtitle: { color: base.muted, fontSize: 10, lineHeight: 15, marginTop: 3 }, score: { color: base.success, backgroundColor: '#e9f7f1', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 3, fontSize: 9, fontWeight: '900' }, rating: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 }, tag: { color: base.muted, fontSize: 10, fontWeight: '800' }, reason: { color: base.muted, fontSize: 10, lineHeight: 15, marginTop: 3 }, resultAction: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 7 }, footer: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: base.line, paddingHorizontal: 12, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 6 : 10 }, errorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff0f2', borderRadius: 9, padding: 9, marginBottom: 8 }, errorText: { color: base.danger, fontSize: 10, lineHeight: 14, flex: 1, fontWeight: '700' }, retry: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff', borderRadius: 8, padding: 6 }, retryText: { color: base.danger, fontSize: 10, fontWeight: '900' }, composer: { minHeight: 48, maxHeight: 104, flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderWidth: 1, borderColor: base.line, borderRadius: 17, backgroundColor: '#f7f9fa', paddingLeft: 12, paddingRight: 6, paddingVertical: 5 }, input: { flex: 1, minHeight: 37, maxHeight: 88, color: base.ink, fontSize: 13, lineHeight: 18, paddingTop: 9, paddingBottom: 8 }, send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }, counter: { color: base.muted, fontSize: 9, textAlign: 'right', marginTop: 3, marginRight: 5 },
});
