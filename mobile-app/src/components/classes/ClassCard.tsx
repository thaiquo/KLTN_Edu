import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, Clock, MapPin, Star, Users, Video } from 'lucide-react-native';
import { router } from 'expo-router';
import type { PublicClassCard } from '../../api/publicClasses';
import { base } from '../../theme/tokens';
import { dateText, moneyText, scheduleText } from '../../utils/studentFormat';

export function ClassCard({ item }: { item: PublicClassCard }) {
  const firstSchedule = item.schedules?.[0];
  const remaining = item.availableSlots ?? Math.max(0, item.maxStudents - Number(item.acceptedCount || 0));
  return <Pressable onPress={() => router.push({ pathname: '/classes/[id]', params: { id: String(item.id) } })} style={styles.card}>
    <View style={styles.top}><View style={styles.subject}><Text numberOfLines={1} style={styles.subjectText}>{item.registration?.subjectName || item.level?.name || 'Lớp học'}</Text></View><Text style={styles.mode}>{item.learningMode === 'ONLINE' ? 'ONLINE' : 'TRỰC TIẾP'}</Text></View>
    <Text style={styles.title}>{item.name}</Text>
    <Text style={styles.tutor}>Gia sư {item.tutorFullName || 'đang cập nhật'}</Text>
    <View style={styles.meta}>
      {item.learningMode === 'ONLINE' ? <Video size={15} color={base.muted} /> : <MapPin size={15} color={base.muted} />}
      <Text style={styles.metaText}>{item.learningMode === 'ONLINE' ? 'Học trực tuyến' : item.address || 'Địa điểm sẽ cập nhật'}</Text>
    </View>
    {firstSchedule ? <View style={styles.meta}><Clock size={15} color={base.muted} /><Text style={styles.metaText}>{scheduleText(firstSchedule.dayOfWeek, firstSchedule.startTime, firstSchedule.endTime)}{(item.schedules?.length || 0) > 1 ? ` +${(item.schedules?.length || 1) - 1} lịch` : ''}</Text></View> : null}
    <View style={styles.meta}><CalendarDays size={15} color={base.muted} /><Text style={styles.metaText}>Khai giảng {dateText(item.startDate)} · {item.totalSessions || 0} buổi</Text></View>
    <View style={styles.row}><View style={styles.meta}><Users size={15} color={base.muted} /><Text style={styles.metaText}>Còn {remaining}/{item.maxStudents} chỗ</Text></View><View style={styles.meta}><Star size={15} color="#d28a16" fill="#d28a16" /><Text style={styles.metaText}>{Number(item.averageRating || 0).toFixed(1)} ({item.reviewCount || 0})</Text></View></View>
    <View style={styles.footer}><View><Text style={styles.price}>{moneyText(item.pricePerSession)}</Text><Text style={styles.per}>mỗi buổi</Text></View><Text style={styles.detail}>Xem chi tiết →</Text></View>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 17, marginBottom: 12, gap: 9 },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'center' },
  subject: { backgroundColor: '#e8f1fb', borderRadius: 6, paddingHorizontal: 9, paddingVertical: 6, flexShrink: 1 },
  subjectText: { color: '#2463ae', fontSize: 11, fontWeight: '800' }, mode: { color: '#237d76', fontSize: 10, fontWeight: '900' },
  title: { color: base.ink, fontSize: 18, lineHeight: 24, fontWeight: '800' }, tutor: { color: '#2463ae', fontSize: 13, fontWeight: '700' },
  meta: { flexDirection: 'row', gap: 7, alignItems: 'center', flexShrink: 1 }, metaText: { color: base.muted, fontSize: 12, lineHeight: 18, flexShrink: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  footer: { borderTopWidth: 1, borderTopColor: base.line, paddingTop: 12, marginTop: 2, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  price: { color: base.ink, fontWeight: '900', fontSize: 17 }, per: { color: base.muted, fontSize: 10 }, detail: { color: '#2463ae', fontWeight: '800', fontSize: 13 },
});
