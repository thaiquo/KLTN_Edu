import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell, X } from 'lucide-react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { notificationsApi, notificationKeys, type MobileNotification } from '../api/notifications';
import { useAuth } from '../auth/AuthProvider';
import { base, themeForRole } from '../theme/tokens';
import { notificationTarget } from './navigation';
import { openNotificationTarget } from './openTarget';

type NotificationFrame = {
  eventType?: string; notificationId?: number; recipientUserId?: number; notificationType?: string;
  title?: string; message?: string; referenceType?: string; referenceId?: string;
  targetRole?: string; createdAt?: string;
};

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user, realtime } = useAuth();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<MobileNotification | null>(null);

  useEffect(() => {
    if (!user) { setToast(null); return; }
    const refresh = () => void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    const offEvent = realtime.subscribe(frame => {
      if (frame.channel !== 'notifications' || !frame.payload || typeof frame.payload !== 'object') return;
      const payload = frame.payload as NotificationFrame;
      if (payload.eventType !== 'NOTIFICATION_CREATED' || !payload.notificationId || !payload.notificationType) return;
      if (payload.recipientUserId != null && Number(payload.recipientUserId) !== user.id) return;
      refresh();
      setToast({
        id: Number(payload.notificationId), type: payload.notificationType,
        title: payload.title || 'Thông báo mới', message: payload.message || null,
        referenceType: payload.referenceType || null, referenceId: payload.referenceId || null,
        targetRole: payload.targetRole || null, read: false, createdAt: payload.createdAt || new Date().toISOString(),
      });
    });
    const offRecovery = realtime.onRecovery(refresh);
    return () => { offEvent(); offRecovery(); };
  }, [queryClient, realtime, user?.activeRole, user?.id]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function openToast() {
    if (!toast || !user) return;
    const selected = toast; setToast(null);
    if (!selected.read) await notificationsApi.markRead(selected.id).catch(() => undefined);
    await queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    await openNotificationTarget(notificationTarget(selected, user.activeRole));
  }

  const theme = themeForRole(user?.activeRole);
  return <View style={styles.root}>{children}{toast && user ? <Pressable onPress={() => void openToast()} style={[styles.toast, { top: insets.top + 8, borderLeftColor: theme.primary }]} accessibilityRole="button" accessibilityLabel={`${toast.title || 'Thông báo'}. ${toast.message || ''}`}>
    <View style={[styles.icon, { backgroundColor: theme.primarySoft }]}><Bell size={18} color={theme.primary} /></View><View style={styles.copy}><Text numberOfLines={1} style={styles.title}>{toast.title || 'Thông báo mới'}</Text>{toast.message ? <Text numberOfLines={2} style={styles.message}>{toast.message}</Text> : null}<Text style={[styles.tap, { color: theme.primary }]}>Chạm để xem</Text></View><Pressable hitSlop={10} onPress={event => { event.stopPropagation(); setToast(null); }}><X size={18} color={base.muted} /></Pressable>
  </Pressable> : null}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 }, toast: { position: 'absolute', left: 12, right: 12, zIndex: 1000, elevation: 12, minHeight: 78, backgroundColor: '#fff', borderRadius: 10, borderLeftWidth: 4, borderWidth: 1, borderColor: base.line, padding: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 10, shadowColor: '#14202b', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } }, icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, copy: { flex: 1 }, title: { color: base.ink, fontWeight: '900', fontSize: 13 }, message: { color: base.muted, fontSize: 11, lineHeight: 16, marginTop: 3 }, tap: { fontSize: 10, fontWeight: '900', marginTop: 4 },
});
