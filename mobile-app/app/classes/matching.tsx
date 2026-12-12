import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react-native';
import { useAuth } from '../../src/auth/AuthProvider';
import { aiClassesApi, aiResultAsClass, type AiClassGrounding, type AiClassMatchResponse, type AiClassRequirement, type AiClarification } from '../../src/api/aiClasses';
import { AppShell } from '../../src/components/AppShell';
import { ClassCard } from '../../src/components/classes/ClassCard';
import { base } from '../../src/theme/tokens';
import { mergeAiClassOptional, patchAiClassRequirement } from '../../src/utils/aiClassMatching';

const example = 'Em muốn tìm lớp Toán lớp 12 online, học buổi tối để ôn thi tốt nghiệp, khoảng 250 nghìn một buổi.';
type Step = 'INPUT' | 'REVIEW' | 'RESULTS';

export default function AiClassMatching() {
  const { user } = useAuth();
  const [step, setStep] = useState<Step>('INPUT');
  const [message, setMessage] = useState('');
  const [analyzed, setAnalyzed] = useState<AiClassRequirement | null>(null);
  const [grounding, setGrounding] = useState<AiClassGrounding | null>(null);
  const [result, setResult] = useState<AiClassMatchResponse | null>(null);
  const [freeText, setFreeText] = useState<Record<string, string>>({});
  const [optional, setOptional] = useState({ learningGoal: '', weakTopics: '', classPreferences: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  if (!user) return <Redirect href={{ pathname: '/(auth)/sign-in', params: { returnTo: '/classes/matching' } }} />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/classes" />;

  async function ground(requirement: AiClassRequirement) {
    const grounded = await aiClassesApi.ground(requirement);
    setGrounding(grounded); setStep('REVIEW');
    return grounded;
  }
  async function analyze() {
    const input = message.trim();
    if (input.length < 10) return setError('Hãy mô tả rõ môn học, trình độ hoặc mục tiêu của bạn.');
    setLoading(true); setError(''); setResult(null); setGrounding(null); setOptional({ learningGoal: '', weakTopics: '', classPreferences: '' });
    try {
      const analysis = await aiClassesApi.analyze(input);
      if (analysis.status === 'INVALID' || !analysis.requirement) { setStep('INPUT'); return setError('Nội dung chưa giống nhu cầu tìm lớp. Hãy nêu môn học, trình độ hoặc mục tiêu.'); }
      setAnalyzed(analysis.requirement); await ground(analysis.requirement);
    } catch (cause) { setStep('INPUT'); setError(friendlyError(cause)); }
    finally { setLoading(false); }
  }
  async function clarify(item: AiClarification, option: { name?: string; value?: string; code?: string }) {
    if (!analyzed) return;
    const next = patchAiClassRequirement(analyzed, item, option);
    setLoading(true); setError(''); setAnalyzed(next);
    try { await ground(next); } catch (cause) { setError(friendlyError(cause)); }
    finally { setLoading(false); }
  }
  async function match() {
    if (!grounding?.coreSearchReady || !grounding.requirement.subject?.id || !grounding.requirement.level?.id || !grounding.requirement.teachingMode) return setError('Cần bổ sung môn học, trình độ và hình thức trước khi tìm lớp.');
    setLoading(true); setError('');
    try {
      const finalRequirement = mergeAiClassOptional(grounding.requirement, optional);
      setResult(await aiClassesApi.match(finalRequirement)); setStep('RESULTS');
    } catch (cause) { setError(friendlyError(cause)); }
    finally { setLoading(false); }
  }
  function reset() { setStep('INPUT'); setAnalyzed(null); setGrounding(null); setResult(null); setError(''); setFreeText({}); }

  const requirement = grounding?.requirement;
  const ready = Boolean(grounding?.coreSearchReady && requirement?.subject?.id && requirement.level?.id && requirement.teachingMode);
  const classes = useMemo(() => (result?.results || []).map(aiResultAsClass), [result]);

  return <AppShell active="explore" title="AI tìm lớp" role="STUDENT"><FlatList
    data={step === 'RESULTS' ? classes : []}
    keyExtractor={item => String(item.id)}
    renderItem={({ item, index }) => { const ai = result!.results[index]; return <View><View style={styles.match}><Text style={styles.matchText}>Phù hợp {Math.round(ai.matchPercentage || 0)}%</Text>{ai.matchingReasons?.slice(0, 3).map((reason, reasonIndex) => <Text key={`yes-${reasonIndex}`} style={styles.reason}>✓ {reason}</Text>)}{ai.mismatchReasons?.slice(0, 2).map((reason, reasonIndex) => <Text key={`no-${reasonIndex}`} style={styles.caveat}>• {reason}</Text>)}</View><ClassCard item={item} /></View>; }}
    contentContainerStyle={styles.content}
    ListHeaderComponent={<>
      <Pressable onPress={() => router.back()}><Text style={styles.back}>← Quay lại Tìm lớp</Text></Pressable>
      <View style={styles.titleRow}><Sparkles color="#2463ae" size={24} /><Text style={styles.title}>Tìm lớp bằng AI</Text></View>
      <Text style={styles.intro}>Cùng luồng với Web: AI phân tích, đối chiếu danh mục thật, cho bạn làm rõ rồi mới xếp hạng lớp đang mở.</Text>
      {step === 'INPUT' ? <InputStage message={message} loading={loading} onChange={setMessage} onExample={() => setMessage(example)} onAnalyze={() => void analyze()} /> : null}
      {step === 'REVIEW' && requirement ? <ReviewStage requirement={requirement} grounding={grounding!} loading={loading} ready={ready} freeText={freeText} optional={optional} onFreeText={setFreeText} onOptional={setOptional} onClarify={(item, value) => void clarify(item, value)} onMatch={() => void match()} onReset={reset} /> : null}
      {error ? <View style={styles.errorBox}><Text style={styles.error}>{error}</Text></View> : null}
      {step === 'RESULTS' && result ? <><View style={styles.resultHead}><Text style={styles.results}>{result.results.length} lớp phù hợp</Text><Text style={styles.resultMeta}>{result.eligibleCandidates}/{result.totalCandidates} lớp vượt điều kiện cốt lõi</Text></View><Pressable onPress={reset} style={styles.secondaryWide}><Text style={styles.secondaryText}>Tìm nhu cầu khác</Text></Pressable></> : null}
    </>}
    ListEmptyComponent={step === 'RESULTS' && !loading && result ? <View style={styles.empty}><Text style={styles.emptyTitle}>Chưa có lớp phù hợp</Text><Text style={styles.intro}>Thử mô tả ngân sách hoặc lịch học linh hoạt hơn.</Text></View> : null}
  /></AppShell>;
}

function InputStage({ message, loading, onChange, onExample, onAnalyze }: { message: string; loading: boolean; onChange: (value: string) => void; onExample: () => void; onAnalyze: () => void }) {
  return <><TextInput multiline maxLength={3000} editable={!loading} value={message} onChangeText={onChange} placeholder={example} placeholderTextColor="#8999a4" style={styles.input} /><Text style={styles.counter}>{message.length}/3000</Text><View style={styles.actions}><Pressable disabled={loading} onPress={onExample} style={styles.secondary}><Text style={styles.secondaryText}>Dùng ví dụ</Text></Pressable><Pressable disabled={loading} onPress={onAnalyze} style={[styles.primary, loading && styles.disabled]}>{loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Phân tích nhu cầu</Text>}</Pressable></View></>;
}

function ReviewStage({ requirement, grounding, loading, ready, freeText, optional, onFreeText, onOptional, onClarify, onMatch, onReset }: { requirement: AiClassRequirement; grounding: AiClassGrounding; loading: boolean; ready: boolean; freeText: Record<string, string>; optional: { learningGoal: string; weakTopics: string; classPreferences: string }; onFreeText: React.Dispatch<React.SetStateAction<Record<string, string>>>; onOptional: React.Dispatch<React.SetStateAction<{ learningGoal: string; weakTopics: string; classPreferences: string }>>; onClarify: (item: AiClarification, value: { name?: string; value?: string; code?: string }) => void; onMatch: () => void; onReset: () => void }) {
  return <><View style={styles.review}><Text style={styles.reviewTitle}>AI đã hiểu nhu cầu</Text><Info label="Môn học" value={requirement.subject?.name || 'Cần bổ sung'} /><Info label="Trình độ" value={requirement.level?.name || 'Cần bổ sung'} /><Info label="Hình thức" value={modeLabel(requirement.teachingMode)} /><Info label="Ngân sách" value={budgetLabel(requirement.budget)} /><Info label="Lịch học" value={scheduleLabel(requirement.availableSchedules)} /><Info label="Mục tiêu" value={requirement.learningGoal || 'Chưa nêu'} /><Info label="Nội dung cần cải thiện" value={requirement.weakTopics?.join(', ') || 'Chưa nêu'} /><Info label="Ưu tiên lớp" value={requirement.classPreferences?.join(', ') || 'Chưa nêu'} /></View>
    {grounding.clarifications?.length ? <View style={styles.section}><Text style={styles.sectionTitle}>Thông tin cần làm rõ</Text>{grounding.clarifications.map((item, index) => <View key={`${item.field}-${index}`} style={styles.clarification}><Text style={styles.label}>{item.question || clarificationQuestion(item.field)}{item.blocking ? ' *' : ''}</Text><View style={styles.options}>{item.options?.map((option, optionIndex) => <Pressable disabled={loading} key={`${option.id || option.value || option.name}-${optionIndex}`} onPress={() => onClarify(item, option)} style={styles.option}><Text style={styles.optionText}>{option.name || option.value || option.code}</Text></Pressable>)}</View>{item.freeTextAllowed ? <View style={styles.freeRow}><TextInput value={freeText[item.field] || ''} onChangeText={value => onFreeText(current => ({ ...current, [item.field]: value }))} placeholder="Nhập bổ sung" style={styles.smallInput} /><Pressable onPress={() => { const value = freeText[item.field]?.trim(); if (value) onClarify(item, { name: value, value }); }} style={styles.useButton}><Text style={styles.useText}>Dùng</Text></Pressable></View> : null}</View>)}</View> : null}
    <View style={styles.section}><Text style={styles.sectionTitle}>Bổ sung nếu bạn muốn</Text>{!requirement.learningGoal ? <Optional label="Mục tiêu học tập" value={optional.learningGoal} onChange={learningGoal => onOptional(current => ({ ...current, learningGoal }))} /> : null}{!requirement.weakTopics?.length ? <Optional label="Nội dung cần cải thiện" value={optional.weakTopics} onChange={weakTopics => onOptional(current => ({ ...current, weakTopics }))} /> : null}{!requirement.classPreferences?.length ? <Optional label="Ưu tiên cho lớp học" value={optional.classPreferences} onChange={classPreferences => onOptional(current => ({ ...current, classPreferences }))} /> : null}</View>
    {!ready ? <View style={styles.warning}><AlertTriangle size={17} color="#8b5a15" /><Text style={styles.warningText}>Cần làm rõ môn học, trình độ và hình thức học.</Text></View> : <View style={styles.ready}><CheckCircle2 size={17} color={base.success} /><Text style={styles.readyText}>Đã đủ thông tin cốt lõi để tìm lớp.</Text></View>}
    <Pressable disabled={!ready || loading} onPress={onMatch} style={[styles.primaryWide, (!ready || loading) && styles.disabled]}>{loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Tìm lớp phù hợp</Text>}</Pressable><Pressable disabled={loading} onPress={onReset} style={styles.secondaryWide}><Text style={styles.secondaryText}>Nhập lại nhu cầu</Text></Pressable></>;
}

function Info({ label, value }: { label: string; value: string }) { return <View style={styles.info}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>; }
function Optional({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <View style={styles.optional}><Text style={styles.label}>{label}</Text><TextInput multiline value={value} onChangeText={onChange} placeholder="Có thể để trống; ngăn cách nhiều ý bằng dấu phẩy" style={styles.smallInput} /></View>; }
function modeLabel(value?: string | null) { return value === 'ONLINE' ? 'Trực tuyến' : value === 'OFFLINE' ? 'Trực tiếp' : 'Cần bổ sung'; }
function budgetLabel(value?: AiClassRequirement['budget']) { if (!value) return 'Chưa nêu'; const money = (amount?: number | null) => amount == null ? '' : `${Number(amount).toLocaleString('vi-VN')}đ`; if (value.min && value.max) return `${money(value.min)} – ${money(value.max)} / buổi`; if (value.target) return `${value.approximate ? 'Khoảng ' : ''}${money(value.target)} / buổi`; if (value.min) return `Từ ${money(value.min)} / buổi`; return `Đến ${money(value.max)} / buổi`; }
function scheduleLabel(values?: AiClassRequirement['availableSchedules']) { if (!values?.length) return 'Chưa nêu'; return values.map(item => `${item.dayOfWeek === 8 ? 'CN' : item.dayOfWeek ? `T${item.dayOfWeek}` : 'Linh hoạt'} ${item.startTime && item.endTime ? `${item.startTime}-${item.endTime}` : item.timeOfDayHint || ''}`.trim()).join('; '); }
function clarificationQuestion(field: string) { return ({ SUBJECT: 'Bạn muốn học môn nào?', LEVEL: 'Bạn muốn học ở trình độ nào?', TEACHING_MODE: 'Bạn muốn học online hay trực tiếp?', LOCATION: 'Bạn muốn học trực tiếp ở khu vực nào?' } as Record<string, string>)[field] || 'Bạn muốn bổ sung thông tin nào?'; }
function friendlyError(cause: unknown) { const status = cause && typeof cause === 'object' && 'status' in cause ? Number(cause.status) : -1; if (status === 0) return 'Không thể kết nối máy chủ. Kiểm tra mạng rồi thử lại.'; if (status === 429) return 'AI đang đạt giới hạn tạm thời. Vui lòng thử lại sau.'; if (status === 503) return 'Dịch vụ AI đang bận. Vui lòng thử lại sau.'; return cause instanceof Error ? cause.message : 'Không thể tìm lớp bằng AI lúc này.'; }

const styles = StyleSheet.create({
  content: { maxWidth: 650, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 42, flexGrow: 1 }, back: { color: base.muted, fontWeight: '700', fontSize: 13, marginBottom: 20 }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 }, title: { color: base.ink, fontSize: 27, fontWeight: '900', flex: 1 }, intro: { color: base.muted, fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 14 }, input: { minHeight: 150, borderWidth: 1, borderColor: base.line, borderRadius: 9, backgroundColor: '#fff', padding: 14, color: base.ink, textAlignVertical: 'top' }, counter: { color: base.muted, fontSize: 10, textAlign: 'right', marginTop: 5 }, actions: { flexDirection: 'row', gap: 8, marginTop: 10 }, secondary: { minHeight: 46, borderWidth: 1, borderColor: base.line, borderRadius: 8, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' }, secondaryText: { color: '#2463ae', fontWeight: '800', fontSize: 12 }, primary: { minHeight: 46, flex: 1, backgroundColor: '#2463ae', borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }, primaryWide: { minHeight: 49, backgroundColor: '#2463ae', borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 13 }, primaryText: { color: '#fff', fontWeight: '900' }, secondaryWide: { minHeight: 46, borderWidth: 1, borderColor: base.line, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 9 }, disabled: { opacity: 0.5 }, errorBox: { backgroundColor: '#fff0f2', borderRadius: 8, padding: 14, marginTop: 12 }, error: { color: base.danger, lineHeight: 20 }, review: { borderWidth: 1, borderColor: base.line, borderRadius: 9, backgroundColor: '#fff', padding: 14 }, reviewTitle: { color: base.ink, fontSize: 17, fontWeight: '900', marginBottom: 6 }, info: { borderTopWidth: 1, borderColor: base.line, paddingVertical: 9 }, infoLabel: { color: base.muted, fontSize: 10, fontWeight: '800' }, infoValue: { color: base.ink, fontSize: 13, lineHeight: 19, fontWeight: '700', marginTop: 2 }, section: { marginTop: 18, gap: 10 }, sectionTitle: { color: base.ink, fontSize: 17, fontWeight: '900' }, clarification: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 12 }, label: { color: base.ink, fontSize: 12, fontWeight: '800', marginBottom: 6 }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, option: { backgroundColor: '#e8f1fb', borderRadius: 7, paddingHorizontal: 10, paddingVertical: 8 }, optionText: { color: '#2463ae', fontSize: 11, fontWeight: '800' }, freeRow: { flexDirection: 'row', gap: 7, marginTop: 9 }, smallInput: { flex: 1, minHeight: 45, borderWidth: 1, borderColor: base.line, borderRadius: 8, backgroundColor: '#fff', paddingHorizontal: 11, paddingVertical: 9, color: base.ink, textAlignVertical: 'top' }, useButton: { minWidth: 55, backgroundColor: '#2463ae', borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, useText: { color: '#fff', fontWeight: '900' }, optional: { gap: 3 }, warning: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#fff6e6', borderRadius: 8, padding: 11, marginTop: 14 }, warningText: { color: '#8b5a15', fontSize: 12, flex: 1 }, ready: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#e8f5ef', borderRadius: 8, padding: 11, marginTop: 14 }, readyText: { color: base.success, fontSize: 12, fontWeight: '800' }, resultHead: { marginTop: 20, marginBottom: 11 }, results: { color: base.ink, fontSize: 19, fontWeight: '900' }, resultMeta: { color: base.muted, fontSize: 11, marginTop: 4 }, match: { backgroundColor: '#e8f5ef', borderRadius: 8, padding: 11, marginBottom: 7 }, matchText: { color: base.success, fontWeight: '900' }, reason: { color: '#215943', fontSize: 11, marginTop: 4, lineHeight: 17 }, caveat: { color: '#8b5a15', fontSize: 11, marginTop: 4, lineHeight: 17 }, empty: { padding: 20, backgroundColor: '#fff', borderRadius: 8 }, emptyTitle: { color: base.ink, fontWeight: '800' },
});
