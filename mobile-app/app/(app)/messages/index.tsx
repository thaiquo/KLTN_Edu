import React, { useEffect } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, MessageCircle, RefreshCw } from 'lucide-react-native';
import { useAuth } from '../../../src/auth/AuthProvider';
import { chatApi } from '../../../src/api/chat';
import { AppShell } from '../../../src/components/AppShell';
import { base } from '../../../src/theme/tokens';
import { useChatViewPresence } from '../../../src/chat/useChatViewPresence';

export default function StudentMessages() {
  const { user, realtime } = useAuth();
  const client = useQueryClient();
  useChatViewPresence(user?.activeRole === 'STUDENT');
  const query = useQuery({ queryKey: ['chatConversations'], queryFn: chatApi.conversations, enabled: user?.activeRole === 'STUDENT' });
  useEffect(() => {
    if (user?.activeRole !== 'STUDENT') return;
    const refresh = () => { void client.invalidateQueries({ queryKey: ['chatConversations'] }); };
    const offEvent = realtime.subscribe(frame => { if (frame.channel === 'chat') refresh(); });
    const offRecovery = realtime.onRecovery(refresh);
    return () => { offEvent(); offRecovery(); };
  }, [client, realtime, user?.activeRole]);
  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;
  return <AppShell active="messages" title="Tin nhắn" role="STUDENT"><FlatList
    data={query.data || []} keyExtractor={item => item.id} refreshing={query.isRefetching} onRefresh={() => void query.refetch()} contentContainerStyle={styles.content}
    ListHeaderComponent={<><Text style={styles.eyebrow}>TRAO ĐỔI HỌC TẬP</Text><Text style={styles.title}>Tin nhắn</Text><Text style={styles.intro}>Trao đổi trực tiếp với gia sư bằng dữ liệu tin nhắn EduConnect.</Text></>}
    renderItem={({ item }) => <Pressable onPress={() => router.push({ pathname: '/(app)/messages/[conversationId]', params: { conversationId: item.id, name: item.counterpartDisplayName || item.counterpartEmail || 'Cuộc trò chuyện' } })} style={styles.row}>
      <View style={styles.avatar}><MessageCircle size={21} color="#2463ae" /></View><View style={styles.rowText}><View style={styles.heading}><Text numberOfLines={1} style={styles.name}>{item.counterpartDisplayName || item.counterpartEmail || 'Người dùng EduConnect'}</Text>{item.unreadCount > 0 ? <View style={styles.unread}><Text style={styles.unreadText}>{item.unreadCount > 99 ? '99+' : item.unreadCount}</Text></View> : null}</View><Text numberOfLines={1} style={styles.message}>{item.lastMessage || 'Chưa có tin nhắn'}</Text><Text style={styles.time}>{formatTime(item.lastMessageTime || item.updatedAt)}</Text></View><ChevronRight size={18} color={base.muted} />
    </Pressable>}
    ListEmptyComponent={query.isPending ? <View style={styles.state}><ActivityIndicator color="#2463ae" /><Text style={styles.muted}>Đang tải tin nhắn…</Text></View> : query.isError ? <View style={styles.state}><Text style={styles.error}>Chưa tải được tin nhắn</Text><Text style={styles.muted}>{query.error instanceof Error ? query.error.message : 'Vui lòng thử lại.'}</Text><Pressable onPress={() => void query.refetch()} style={styles.retry}><RefreshCw size={16} color="#fff" /><Text style={styles.retryText}>Thử lại</Text></Pressable></View> : <View style={styles.state}><MessageCircle size={35} color={base.muted} /><Text style={styles.empty}>Chưa có cuộc trò chuyện</Text><Text style={styles.muted}>Bạn có thể bắt đầu trao đổi từ hồ sơ gia sư trên EduConnect.</Text></View>}
  /></AppShell>;
}

function formatTime(value?: string) { if (!value) return ''; const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 18, paddingBottom: 42 }, eyebrow: { color: '#2463ae', fontSize: 11, fontWeight: '900', marginTop: 7 }, title: { color: base.ink, fontSize: 29, fontWeight: '900', marginTop: 7 }, intro: { color: base.muted, lineHeight: 20, marginTop: 8, marginBottom: 18 },
  row: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 14, marginBottom: 9, flexDirection: 'row', alignItems: 'center', gap: 12 }, avatar: { width: 43, height: 43, borderRadius: 22, backgroundColor: '#e8f1fb', alignItems: 'center', justifyContent: 'center' }, rowText: { flex: 1 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, name: { color: base.ink, fontWeight: '900', flex: 1 }, message: { color: base.muted, fontSize: 12, marginTop: 4 }, time: { color: '#8c98a2', fontSize: 10, marginTop: 5 }, unread: { backgroundColor: '#2463ae', minWidth: 21, height: 21, borderRadius: 11, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' }, unreadText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  state: { alignItems: 'center', padding: 31, gap: 9 }, muted: { color: base.muted, textAlign: 'center', lineHeight: 19 }, empty: { color: base.ink, fontSize: 16, fontWeight: '900' }, error: { color: base.danger, fontSize: 16, fontWeight: '900' }, retry: { marginTop: 5, flexDirection: 'row', gap: 7, alignItems: 'center', backgroundColor: '#2463ae', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 }, retryText: { color: '#fff', fontWeight: '900' },
});
