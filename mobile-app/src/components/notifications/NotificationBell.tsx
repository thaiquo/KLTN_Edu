import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell } from 'lucide-react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { notificationsApi, notificationKeys } from '../../api/notifications';
import { base } from '../../theme/tokens';

export function NotificationBell({ color }: { color: string }) {
  const query = useQuery({ queryKey: notificationKeys.unread, queryFn: notificationsApi.unreadCount, staleTime: 15_000 });
  const count = query.data?.count || 0;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Thông báo${count ? `, ${count} chưa đọc` : ''}`} onPress={() => router.push('/(app)/notifications')} style={styles.button}>
    {query.isPending ? <ActivityIndicator size="small" color={color} /> : <Bell size={20} color={color} />}
    {count > 0 ? <View style={styles.badge}><Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text></View> : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: base.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }, badge: { position: 'absolute', right: -4, top: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#e54858', paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' }, badgeText: { color: '#fff', fontSize: 8, fontWeight: '900' },
});
