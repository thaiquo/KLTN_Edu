import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { useAuth } from '../../src/auth/AuthProvider';
import { aiClassesApi, aiResultAsClass, type AiClassGrounding, type AiClassMatchResponse } from '../../src/api/aiClasses';
import { AppShell } from '../../src/components/AppShell';
import { ClassCard } from '../../src/components/classes/ClassCard';
import { base } from '../../src/theme/tokens';

const example = 'Em muốn tìm lớp Toán lớp 12 online, học buổi tối để ôn thi tốt nghiệp, khoảng 250 nghìn một buổi.';

export default function AiClassMatching() {
  const { user } = useAuth();
  const [message, setMessage] = useState('');
  const [grounding, setGrounding] = useState<AiClassGrounding | null>(null);
  const [result, setResult] = useState<AiClassMatchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  if (!user) return <Redirect href={{ pathname: '/(auth)/sign-in', params: { returnTo: '/classes/matching' } }} />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/classes" />;
  async function analyze() {
    const input = message.trim();
    if (input.length < 10) return setError('Hãy mô tả rõ môn học, trình độ hoặc mục tiêu của bạn.');
    setLoading(true); setError(''); setResult(null);
    try {
      const analysis = await aiClassesApi.analyze(input);
      if (analysis.status === 'INVALID' || !analysis.requirement) throw new Error('Nội dung chưa giống nhu cầu tìm lớp học.');
      const grounded = await aiClassesApi.ground(analysis.requirement);
      setGrounding(grounded);
      if (!grounded.coreSearchReady) {
        const questions = (grounded.clarifications || []).filter(item => item.blocking).map(item => item.question).filter(Boolean).join(' ');
        throw new Error(questions || 'Hãy bổ sung môn học, trình độ và hình thức học rõ hơn.');
      }
      setResult(await aiClassesApi.match(grounded.requirement));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể tìm lớp bằng AI lúc này.'); }
    finally { setLoading(false); }
  }
  const classes = (result?.results || []).map(aiResultAsClass);
  return <AppShell active="explore" title="AI tìm lớp" role="STUDENT"><FlatList data={classes} keyExtractor={item => String(item.id)} renderItem={({ item, index }) => <View><View style={styles.match}><Text style={styles.matchText}>Phù hợp {result?.results[index]?.matchPercentage || 0}%</Text><Text style={styles.reason}>{result?.results[index]?.matchingReasons?.slice(0, 2).join(' · ')}</Text></View><ClassCard item={item} /></View>} contentContainerStyle={styles.content}
    ListHeaderComponent={<><Pressable onPress={() => router.back()}><Text style={styles.back}>← Quay lại Tìm lớp</Text></Pressable><View style={styles.titleRow}><Sparkles color="#2463ae" size={24} /><Text style={styles.title}>Tìm lớp bằng AI</Text></View><Text style={styles.intro}>AI chỉ xếp hạng các lớp thật đang có trong EduConnect.</Text><TextInput multiline maxLength={3000} value={message} onChangeText={setMessage} placeholder={example} placeholderTextColor="#8999a4" style={styles.input} /><View style={styles.actions}><Pressable onPress={() => setMessage(example)} style={styles.secondary}><Text style={styles.secondaryText}>Dùng ví dụ</Text></Pressable><Pressable disabled={loading} onPress={() => void analyze()} style={styles.primary}>{loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Phân tích và tìm lớp</Text>}</Pressable></View>{grounding?.requirement ? <View style={styles.summary}><Text style={styles.summaryTitle}>AI đã hiểu</Text><Text style={styles.summaryText}>{[grounding.requirement.subject?.name, grounding.requirement.level?.name, grounding.requirement.teachingMode === 'ONLINE' ? 'Online' : grounding.requirement.teachingMode === 'OFFLINE' ? 'Trực tiếp' : null].filter(Boolean).join(' · ')}</Text></View> : null}{error ? <View style={styles.errorBox}><Text style={styles.error}>{error}</Text></View> : null}{result ? <Text style={styles.results}>{result.results.length} lớp phù hợp từ {result.totalCandidates} ứng viên</Text> : null}</>}
    ListEmptyComponent={!loading && result ? <View style={styles.empty}><Text style={styles.emptyTitle}>Chưa có lớp phù hợp</Text><Text style={styles.intro}>Thử mô tả ngân sách hoặc lịch học linh hoạt hơn.</Text></View> : null}
  /></AppShell>;
}

const styles = StyleSheet.create({
  content: { maxWidth: 620, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 36, flexGrow: 1 }, back: { color: base.muted, fontWeight: '700', fontSize: 13, marginBottom: 20 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 }, title: { color: base.ink, fontSize: 27, fontWeight: '900' }, intro: { color: base.muted, fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 14 },
  input: { minHeight: 140, borderWidth: 1, borderColor: base.line, borderRadius: 9, backgroundColor: '#fff', padding: 14, color: base.ink, textAlignVertical: 'top' }, actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  secondary: { minHeight: 46, borderWidth: 1, borderColor: base.line, borderRadius: 8, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' }, secondaryText: { color: base.ink, fontWeight: '700', fontSize: 12 }, primary: { minHeight: 46, flex: 1, backgroundColor: '#2463ae', borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }, primaryText: { color: '#fff', fontWeight: '800' },
  summary: { backgroundColor: '#e8f1fb', borderRadius: 8, padding: 14, marginTop: 14 }, summaryTitle: { color: '#2463ae', fontWeight: '900', fontSize: 12 }, summaryText: { color: base.ink, marginTop: 5, fontWeight: '700' }, errorBox: { backgroundColor: '#fff0f2', borderRadius: 8, padding: 14, marginTop: 12 }, error: { color: base.danger, lineHeight: 20 }, results: { color: base.ink, fontSize: 18, fontWeight: '900', marginTop: 22, marginBottom: 12 },
  match: { backgroundColor: '#e8f5ef', borderRadius: 8, padding: 11, marginBottom: 7 }, matchText: { color: base.success, fontWeight: '900' }, reason: { color: base.muted, fontSize: 11, marginTop: 4 }, empty: { padding: 20, backgroundColor: '#fff', borderRadius: 8 }, emptyTitle: { color: base.ink, fontWeight: '800' },
});
