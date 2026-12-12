import React, { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Bell, CheckCheck, CheckCircle2, RefreshCw } from 'lucide-react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsApi, notificationKeys, type MobileNotification } from '../../src/api/notifications';
import { useAuth } from '../../src/auth/AuthProvider';
import { AppShell } from '../../src/components/AppShell';
import { notificationTarget } from '../../src/notifications/navigation';
import { openNotificationTarget } from '../../src/notifications/openTarget';
import { base, themeForRole } from '../../src/theme/tokens';

export default function NotificationsScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const query = useQuery({ queryKey: notificationKeys.list(0, 50), queryFn: () => notificationsApi.list(0, 50), enabled: Boolean(user), staleTime: 15_000 });
  const activeRole = user?.activeRole === 'TUTOR' ? 'TUTOR' : user?.activeRole === 'STUDENT' ? 'STUDENT' : null;
  if (!user) return <Redirect href="/(public)" />;
  const theme = themeForRole(activeRole);
  const all = query.data?.content || [];
  const items = unreadOnly ? all.filter(item => !item.read) : all;
  const unread = all.filter(item => !item.read).length;

  async function select(item: MobileNotification) {
    setBusy(`item-${item.id}`);
    try {
      if (!item.read) await notificationsApi.markRead(item.id);
      await queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      const opened = await openNotificationTarget(notificationTarget(item, activeRole));
      if (!opened) Alert.alert('Đã đánh dấu đã đọc', 'Thông báo này chưa có màn Mobile tương ứng. Bạn vẫn có thể thực hiện chức năng đầy đủ trên Web.');
    } catch (cause) { Alert.alert('Không thể mở thông báo', cause instanceof Error ? cause.message : 'Vui lòng thử lại.'); }
    finally { setBusy(null); }
  }

  async function markAll() {
    setBusy('all');
    try { await notificationsApi.markAllRead(); await queryClient.invalidateQueries({ queryKey: notificationKeys.all }); }
    catch (cause) { Alert.alert('Không thể cập nhật', cause instanceof Error ? cause.message : 'Vui lòng thử lại.'); }
    finally { setBusy(null); }
  }

  return <AppShell active="home" title="Thông báo" role={activeRole}><FlatList
    data={items}
    keyExtractor={item => String(item.id)}
    refreshing={query.isRefetching}
    onRefresh={() => void query.refetch()}
    contentContainerStyle={styles.content}
    ListHeaderComponent={<><View style={styles.header}><View style={[styles.heroIcon, { backgroundColor: theme.primarySoft }]}><Bell size={24} color={theme.primary} /></View><View style={{ flex: 1 }}><Text style={styles.heading}>Thông báo</Text><Text style={styles.intro}>{unread ? `${unread} thông báo chưa đọc` : 'Bạn đã xem tất cả thông báo'}</Text></View></View><View style={styles.actions}><Pressable onPress={() => setUnreadOnly(value => !value)} style={[styles.filter, unreadOnly && { backgroundColor: theme.primary, borderColor: theme.primary }]}><Text style={[styles.filterText, unreadOnly && styles.filterTextActive]}>{unreadOnly ? 'Đang xem chưa đọc' : 'Tất cả thông báo'}</Text></Pressable><Pressable disabled={!unread || busy === 'all'} onPress={() => void markAll()} style={[styles.markAll, !unread && styles.disabled]}>{busy === 'all' ? <ActivityIndicator color={theme.primary} /> : <CheckCheck size={16} color={theme.primary} />}<Text style={[styles.markAllText, { color: theme.primary }]}>Đọc tất cả</Text></Pressable></View>{query.isError ? <View style={styles.error}><Text style={styles.errorText}>{query.error.message}</Text><Pressable onPress={() => void query.refetch()} style={styles.retry}><RefreshCw size={15} color={theme.primary} /><Text style={[styles.retryText, { color: theme.primary }]}>Thử lại</Text></Pressable></View> : null}{query.isPending ? <ActivityIndicator color={theme.primary} style={{ margin: 30 }} /> : null}</>}
    renderItem={({ item }) => <Pressable disabled={busy === `item-${item.id}`} onPress={() => void select(item)} style={[styles.card, !item.read && { borderLeftColor: theme.primary, backgroundColor: theme.primarySoft }]}><View style={styles.cardTop}><View style={[styles.stateIcon, { backgroundColor: item.read ? '#eef2f4' : '#fff' }]}>{item.read ? <CheckCircle2 size={17} color={base.muted} /> : <Bell size={17} color={theme.primary} />}</View><View style={{ flex: 1 }}><Text style={[styles.title, !item.read && { color: theme.primary }]}>{item.title || 'Thông báo'}</Text><Text style={styles.time}>{timeText(item.createdAt)}{item.targetRole ? ` · ${roleText(item.targetRole)}` : ''}</Text></View>{busy === `item-${item.id}` ? <ActivityIndicator size="small" color={theme.primary} /> : null}</View>{item.message ? <Text style={styles.message}>{item.message}</Text> : null}<Text style={[styles.open, { color: theme.primary }]}>Chạm để xem chi tiết</Text></Pressable>}
    ListEmptyComponent={!query.isPending && !query.isError ? <View style={styles.empty}><Bell size={27} color={base.muted} /><Text style={styles.emptyTitle}>{unreadOnly ? 'Không còn thông báo chưa đọc' : 'Chưa có thông báo'}</Text><Text style={styles.intro}>Kéo xuống để kiểm tra lại.</Text></View> : null}
  /></AppShell>;
}

function timeText(value: string) { const date = new Date(value); if (Number.isNaN(date.getTime())) return value; const diff = Date.now() - date.getTime(); if (diff < 60_000) return 'Vừa xong'; if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} phút trước`; if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} giờ trước`; return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); }
function roleText(value: string) { return ({ STUDENT: 'Học viên', TUTOR: 'Gia sư', STAFF: 'Nhân viên', ADMIN: 'Quản trị' } as Record<string, string>)[value.toUpperCase()] || value; }

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 650, alignSelf: 'center', padding: 18, paddingBottom: 42, flexGrow: 1 }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }, heroIcon: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, heading: { color: base.ink, fontSize: 25, fontWeight: '900' }, intro: { color: base.muted, fontSize: 12, lineHeight: 18, marginTop: 3 }, actions: { flexDirection: 'row', gap: 8, marginBottom: 14 }, filter: { minHeight: 40, borderWidth: 1, borderColor: base.line, borderRadius: 8, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' }, filterText: { color: base.ink, fontSize: 11, fontWeight: '800' }, filterTextActive: { color: '#fff' }, markAll: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: base.line, borderRadius: 8, paddingHorizontal: 10 }, markAllText: { fontSize: 11, fontWeight: '900' }, disabled: { opacity: 0.45 }, card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderLeftWidth: 4, borderLeftColor: '#d9e0e5', borderRadius: 9, padding: 14, marginBottom: 9 }, cardTop: { flexDirection: 'row', alignItems: 'center', gap: 9 }, stateIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }, title: { color: base.ink, fontSize: 13, fontWeight: '900', lineHeight: 18 }, time: { color: base.muted, fontSize: 10, marginTop: 3 }, message: { color: base.ink, fontSize: 12, lineHeight: 18, marginTop: 9 }, open: { fontSize: 10, fontWeight: '900', marginTop: 8 }, error: { backgroundColor: '#fff0f2', borderRadius: 8, padding: 13, marginBottom: 12 }, errorText: { color: base.danger }, retry: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }, retryText: { fontWeight: '900', fontSize: 11 }, empty: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 25, alignItems: 'center' }, emptyTitle: { color: base.ink, fontWeight: '900', marginTop: 8 },
});
