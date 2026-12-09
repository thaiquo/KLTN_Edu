import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Star } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { reviewsApi } from '../../api/reviews';
import { base } from '../../theme/tokens';

export function ClassReviewCard({ classId }: { classId: number }) {
  const query = useQuery({ queryKey: ['myClassReview', classId], queryFn: () => reviewsApi.myStatus(classId) });
  const [rating, setRating] = useState(0); const [comment, setComment] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  useEffect(() => { if (query.data?.review) { setRating(query.data.review.rating); setComment(query.data.review.comment); } }, [query.data?.review]);
  async function submit() {
    const normalized = comment.trim();
    if (rating < 1 || rating > 5) return setError('Vui lòng chọn từ 1 đến 5 sao.');
    if (normalized.length < 10 || normalized.length > 1000) return setError('Nhận xét phải có từ 10 đến 1000 ký tự.');
    setBusy(true); setError(''); setSuccess('');
    try {
      if (query.data?.reviewExists) await reviewsApi.update(classId, rating, normalized);
      else await reviewsApi.create(classId, rating, normalized);
      await query.refetch(); setSuccess(query.data?.reviewExists ? 'Đã cập nhật đánh giá gia sư.' : 'Đã gửi đánh giá gia sư.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể lưu đánh giá.'); }
    finally { setBusy(false); }
  }
  return <View style={styles.card}><Text style={styles.title}>Đánh giá gia sư</Text><Text style={styles.description}>Đánh giá được xác minh từ lớp học đã hoàn thành và giúp học viên khác lựa chọn phù hợp hơn.</Text>
    {query.isPending ? <ActivityIndicator color="#2463ae" style={{ marginVertical: 15 }} /> : query.isError ? <View style={styles.errorBox}><Text style={styles.error}>{query.error.message}</Text><Pressable onPress={() => void query.refetch()}><Text style={styles.link}>Thử lại</Text></Pressable></View> : !query.data?.canReview && !query.data?.reviewExists ? <View style={styles.notice}><Text style={styles.noticeText}>{query.data?.reason || 'Bạn có thể đánh giá sau khi lớp hoàn thành và có ít nhất một buổi học hợp lệ.'}</Text></View> : <>
      <View style={styles.stars}>{[1, 2, 3, 4, 5].map(value => <Pressable key={value} disabled={busy} accessibilityLabel={`${value} sao`} onPress={() => setRating(value)} style={styles.starButton}><Star size={28} color="#d58a16" fill={value <= rating ? '#d58a16' : 'transparent'} /></Pressable>)}</View>
      <TextInput editable={!busy} value={comment} onChangeText={setComment} placeholder="Chia sẻ trải nghiệm học tập (10–1000 ký tự)..." multiline maxLength={1000} style={styles.input} />
      <Text style={styles.counter}>{comment.trim().length}/1000</Text>{error ? <Text style={styles.error}>{error}</Text> : null}{success ? <Text style={styles.success}>{success}</Text> : null}
      <Pressable disabled={busy} onPress={() => void submit()} style={[styles.button, busy && styles.disabled]}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{query.data?.reviewExists ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}</Text>}</Pressable>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 16, marginBottom: 11 }, title: { color: base.ink, fontSize: 17, fontWeight: '900' }, description: { color: base.muted, fontSize: 12, lineHeight: 18, marginTop: 5 }, stars: { flexDirection: 'row', gap: 5, marginTop: 14, marginBottom: 10 }, starButton: { padding: 3 }, input: { minHeight: 105, borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 11, color: base.ink, textAlignVertical: 'top', backgroundColor: '#fff' }, counter: { color: base.muted, fontSize: 10, textAlign: 'right', marginTop: 4 }, button: { minHeight: 47, borderRadius: 8, backgroundColor: '#2463ae', alignItems: 'center', justifyContent: 'center', marginTop: 12 }, buttonText: { color: '#fff', fontWeight: '900' }, disabled: { opacity: .6 }, notice: { backgroundColor: '#fff6e6', borderRadius: 7, padding: 12, marginTop: 12 }, noticeText: { color: '#8b5a15', fontSize: 12, lineHeight: 18 }, errorBox: { backgroundColor: '#fff0f2', borderRadius: 7, padding: 12, marginTop: 12, gap: 6 }, error: { color: base.danger, fontSize: 12, lineHeight: 18, marginTop: 6 }, success: { color: base.success, fontSize: 12, fontWeight: '800', marginTop: 6 }, link: { color: '#2463ae', fontWeight: '900' },
});
