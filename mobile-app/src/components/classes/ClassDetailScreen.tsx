import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAccount, useAppKit } from '@reown/appkit-react-native';
import { AlertTriangle, BookOpen, CalendarDays, Clock, ExternalLink, Link2, MapPin, Share2, Star, Users, Video } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { publicClassesApi, type PublicClassDetail } from '../../api/publicClasses';
import { studentLearningApi } from '../../api/studentLearning';
import { useAuth } from '../../auth/AuthProvider';
import { publicWebUrl } from '../../config/runtime';
import { base } from '../../theme/tokens';
import { dateText, dayLabel, findScheduleConflict, moneyText, scheduleText, statusLabel, timeText } from '../../utils/studentFormat';
import { sameWalletAddress, walletErrorMessage } from '../../wallet/identity';
import { ConnectionError } from '../States';
import type { UserProfile } from '../../types/session';

const ACTIVE_REQUEST_STATUSES = new Set(['PENDING', 'ACCEPTED', 'ENROLLED']);
type EnrollmentBlockerKind = 'UNAVAILABLE' | 'CLOSED' | 'PROFILE' | 'WALLET_PROFILE' | 'WALLET_CONNECT' | 'WALLET_MISMATCH' | 'CONFLICT';
type EnrollmentBlocker = { kind: EnrollmentBlockerKind; message: string };

export function ClassDetailScreen({ classId, publicShareId }: { classId?: number; publicShareId?: string }) {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const { address: connectedAddress, isConnected } = useAccount();
  const { open, disconnect } = useAppKit();
  const [joinKey, setJoinKey] = useState('');
  const [walletBusy, setWalletBusy] = useState(false);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const walletRef = useRef<{ connected: boolean; address: string | null }>({ connected: false, address: null });
  walletRef.current = { connected: Boolean(isConnected && connectedAddress), address: connectedAddress || null };
  const detail = useQuery({
    queryKey: ['publicClass', classId || publicShareId],
    queryFn: () => publicShareId ? publicClassesApi.shared(publicShareId) : publicClassesApi.detail(classId!),
    enabled: Boolean(classId || publicShareId),
  });
  const student = user?.activeRole === 'STUDENT';
  const requests = useQuery({ queryKey: ['myEnrollmentRequests'], queryFn: studentLearningApi.requests, enabled: student });
  const schedule = useQuery({ queryKey: ['studentSchedule'], queryFn: studentLearningApi.schedule, enabled: student });
  const enroll = useMutation({
    mutationFn: ({ targetClassId, payload }: { targetClassId: number; payload: Parameters<typeof studentLearningApi.enroll>[1] }) => studentLearningApi.enroll(targetClassId, payload),
    onSuccess: async () => {
      setJoinKey('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['myEnrollmentRequests'] }),
        queryClient.invalidateQueries({ queryKey: ['studentSchedule'] }),
        queryClient.invalidateQueries({ queryKey: ['publicClass'] }),
      ]);
      Alert.alert('Đã gửi yêu cầu', 'Gia sư sẽ xem và phản hồi yêu cầu của bạn.');
    },
    onError: async error => {
      await Promise.all([requests.refetch(), schedule.refetch(), detail.refetch()]);
      Alert.alert('Chưa gửi được yêu cầu', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    },
  });
  const cancel = useMutation({
    mutationFn: studentLearningApi.cancelRequest,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['myEnrollmentRequests'] }),
        queryClient.invalidateQueries({ queryKey: ['studentSchedule'] }),
      ]);
      Alert.alert('Đã hủy yêu cầu', 'Khung giờ giữ chỗ đã được giải phóng.');
    },
    onError: error => Alert.alert('Chưa hủy được yêu cầu', error instanceof Error ? error.message : 'Vui lòng thử lại.'),
  });

  if (detail.isPending) return <View style={styles.center}><ActivityIndicator color="#2463ae" size="large" /><Text style={styles.muted}>Đang tải chi tiết lớp...</Text></View>;
  if (detail.isError) return <ConnectionError message={detail.error.message} onRetry={() => void detail.refetch()} />;
  const item = detail.data;
  if (!item) return null;

  const classRequests = (requests.data || []).filter(request => request.classRoomId === item.id);
  const activeRequest = classRequests.find(request => ACTIVE_REQUEST_STATUSES.has(request.status));
  const latestRequest = classRequests[0];
  const conflict = findScheduleConflict(item.schedules || [], schedule.data?.recurringSchedules || [], item);
  const linkedWallet = user?.walletAddress || null;
  const walletConnected = Boolean(isConnected && connectedAddress);
  const walletMatches = sameWalletAddress(linkedWallet, walletConnected ? connectedAddress : null);
  const missing = student ? enrollmentMissingFields(user) : [];
  const inviteRequired = item.joinMode === 'INVITE_KEY';
  const enrollmentOpen = isEnrollmentOpen(item);
  const prerequisitesReady = !requests.isPending && !requests.isError && !schedule.isPending && !schedule.isError;
  const canSubmit = prerequisitesReady && enrollmentOpen && !activeRequest && !missing.length && walletConnected && walletMatches && !conflict
    && (!inviteRequired || Boolean(joinKey.trim())) && !enroll.isPending && !checkingEligibility;
  const enrollmentBlocker = activeRequest || requests.isPending || schedule.isPending ? null : getEnrollmentBlocker({
    requestsUnavailable: requests.isError,
    scheduleUnavailable: schedule.isError,
    enrollmentOpen,
    missing,
    linkedWallet: Boolean(linkedWallet),
    walletConnected,
    walletMatches,
    conflict,
  });
  const openWeb = () => publicWebUrl && Linking.openURL(`${publicWebUrl}/classes/${item.id}`);
  const share = () => Share.share({ message: `${item.name}\n${publicWebUrl}${item.publicShareId ? `/share/classes/${item.publicShareId}` : `/classes/${item.id}`}` });

  async function connectWallet(reconnect = false) {
    setWalletBusy(true);
    try { if (reconnect) await disconnect(); await open({ view: 'Connect' }); }
    catch (cause) { Alert.alert('Chưa kết nối được MetaMask', walletErrorMessage(cause)); }
    finally { setWalletBusy(false); }
  }

  async function confirmEnrollment() {
    if (!canSubmit) return;

    setCheckingEligibility(true);
    try {
      const [freshUser, requestResult, scheduleResult, classResult] = await Promise.all([
        refreshUser(), requests.refetch(), schedule.refetch(), detail.refetch(),
      ]);
      if (requestResult.isError || scheduleResult.isError || classResult.isError || !classResult.data) {
        throw new Error('Không thể kiểm tra đủ yêu cầu đã gửi, lịch đang giữ chỗ và trạng thái lớp. EduConnect đã dừng thao tác để tránh đăng ký trùng.');
      }

      const freshItem = classResult.data;
      const freshMissing = enrollmentMissingFields(freshUser);
      if (freshMissing.length) throw new Error(`Hồ sơ vẫn thiếu: ${freshMissing.join(', ')}.`);

      const currentWallet = walletRef.current;
      if (!currentWallet.connected || !sameWalletAddress(freshUser.walletAddress, currentWallet.address)) {
        throw new Error(`MetaMask đang kết nối không khớp ví hồ sơ ${freshUser.walletAddress || 'chưa xác minh'}.`);
      }
      if (!isEnrollmentOpen(freshItem)) {
        throw new Error('Lớp đã đóng tuyển sinh, đã bắt đầu, hết chỗ hoặc hàng chờ đã đầy.');
      }

      const duplicate = (requestResult.data || []).find(request => request.classRoomId === freshItem.id && ACTIVE_REQUEST_STATUSES.has(request.status));
      if (duplicate) throw new Error(`Bạn đã có yêu cầu ${statusLabel(duplicate.status).toLowerCase()} cho lớp này.`);

      const freshConflict = findScheduleConflict(freshItem.schedules || [], scheduleResult.data?.recurringSchedules || [], freshItem);
      if (freshConflict) throw new Error(conflictMessage(freshConflict));
      if (freshItem.joinMode === 'INVITE_KEY' && !joinKey.trim()) throw new Error('Vui lòng nhập mã mời của lớp.');

      const payload = {
        joinKey: freshItem.joinMode === 'INVITE_KEY' ? joinKey.trim() : undefined,
        studentName: freshUser.fullName,
        studentPhone: freshUser.phone!,
        studentWallet: freshUser.walletAddress!,
        studentDateOfBirth: freshUser.dateOfBirth!,
        studentAddress: formatProfileAddress(freshUser),
      };
      Alert.alert('Xác nhận gửi yêu cầu', `Bạn muốn gửi yêu cầu tham gia lớp “${freshItem.name}”?`, [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Xác nhận gửi', onPress: () => {
          const walletNow = walletRef.current;
          if (!walletNow.connected || !sameWalletAddress(payload.studentWallet, walletNow.address)) {
            Alert.alert('Ví đã thay đổi', 'MetaMask không còn ở đúng ví vừa kiểm tra. Yêu cầu chưa được gửi.');
            return;
          }
          enroll.mutate({ targetClassId: freshItem.id, payload });
        } },
      ]);
    } catch (cause) {
      Alert.alert('Chưa thể gửi yêu cầu', cause instanceof Error ? cause.message : 'Không thể kiểm tra điều kiện tham gia lớp.');
    } finally {
      setCheckingEligibility(false);
    }
  }

  return <SafeAreaView style={styles.safe} edges={['top', 'bottom']}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <View style={styles.nav}><Pressable onPress={() => router.back()}><Text style={styles.back}>← Danh sách lớp</Text></Pressable><Pressable onPress={() => void share()} style={styles.share}><Share2 size={17} color="#2463ae" /><Text style={styles.shareText}>Chia sẻ</Text></Pressable></View>
    <View style={styles.badges}><Text style={styles.badge}>{item.registration?.subjectName || 'Lớp học'}</Text><Text style={styles.mode}>{item.learningMode === 'ONLINE' ? 'ONLINE' : 'TRỰC TIẾP'}</Text></View>
    <Text style={styles.title}>{item.name}</Text><Text style={styles.description}>{item.description || 'Lớp chưa cập nhật mô tả.'}</Text>
    <View style={styles.panel}><Text style={styles.sectionTitle}>Thông tin lớp</Text>
      <Info icon={BookOpen} label="Trình độ" value={item.level?.name || 'Chưa cập nhật'} />
      <Info icon={item.learningMode === 'ONLINE' ? Video : MapPin} label="Hình thức" value={item.learningMode === 'ONLINE' ? 'Trực tuyến' : item.address || 'Chưa cập nhật địa điểm'} />
      <Info icon={CalendarDays} label="Thời gian" value={`${dateText(item.startDate)} – ${dateText(item.endDate)}`} />
      <Info icon={Clock} label="Thời lượng" value={`${item.totalSessions || 0} buổi · ${item.durationPerSessionMinutes || 0} phút/buổi`} />
      <Info icon={Users} label="Sĩ số" value={`${item.acceptedCount || 0}/${item.maxStudents} học viên · còn ${item.availableSlots ?? 0} chỗ`} />
      <Info icon={Star} label="Đánh giá gia sư" value={`${Number(item.averageRating || 0).toFixed(1)}/5 (${item.reviewCount || 0} đánh giá)`} />
    </View>
    <View style={styles.panel}><Text style={styles.sectionTitle}>Lịch học cố định</Text>{item.schedules?.length ? item.schedules.map((slot, index) => <Text key={slot.id || index} style={styles.line}>• {scheduleText(slot.dayOfWeek, slot.startTime, slot.endTime)}</Text>) : <Text style={styles.muted}>Chưa cập nhật lịch học.</Text>}</View>
    {item.topicChips?.length || item.chapters?.length ? <View style={styles.panel}><Text style={styles.sectionTitle}>Nội dung dự kiến</Text>{(item.chapters?.length ? item.chapters.map(chapter => chapter.title) : item.topicChips || []).map((topic, index) => <Text key={`${topic}-${index}`} style={styles.line}>{index + 1}. {topic}</Text>)}</View> : null}
    <View style={styles.tutor}><View style={{ flex: 1 }}><Text style={styles.kicker}>GIA SƯ PHỤ TRÁCH</Text><Text style={styles.tutorName}>{item.tutorFullName || 'Đang cập nhật'}</Text><Text style={styles.muted}>{item.registration?.categoryName || item.registration?.subjectName}</Text></View>{item.tutorProfileId ? <Pressable onPress={() => router.push({ pathname: '/tutors/[id]', params: { id: String(item.tutorProfileId) } })} style={styles.outline}><Text style={styles.outlineText}>Xem hồ sơ</Text></Pressable> : null}</View>
    <View style={styles.pricePanel}><View><Text style={styles.kicker}>HỌC PHÍ</Text><Text style={styles.price}>{moneyText(item.pricePerSession)} / buổi</Text><Text style={styles.muted}>Tổng dự kiến: {moneyText(item.totalPrice)}</Text></View></View>
    {student ? <View style={styles.readiness}><Text style={styles.sectionTitle}>Gửi yêu cầu tham gia</Text>
      {requests.isPending || schedule.isPending ? <View style={styles.checkingRow}><ActivityIndicator color="#2463ae" /><Text style={styles.muted}>Đang kiểm tra điều kiện tham gia…</Text></View> : null}
      {activeRequest ? <View style={styles.successBox}><Text style={styles.readyTitle}>{statusLabel(activeRequest.status)}</Text><Text style={styles.help}>Yêu cầu của bạn đã được ghi nhận.</Text></View> : null}
      {!activeRequest && latestRequest && ['REJECTED', 'EXPIRED'].includes(latestRequest.status) && !enrollmentBlocker ? <Text style={styles.warning}>Yêu cầu trước: {statusLabel(latestRequest.status)}{latestRequest.rejectReason ? ` · ${latestRequest.rejectReason}` : ''}.</Text> : null}
      {enrollmentBlocker ? <EnrollmentBlockerView blocker={enrollmentBlocker} walletBusy={walletBusy} onRetry={() => void Promise.all([requests.refetch(), schedule.refetch()])} onOpenProfile={() => router.push('/(app)/profile')} onConnect={() => void connectWallet()} onReconnect={() => void connectWallet(true)} /> : null}
      {!activeRequest && inviteRequired ? <View><Text style={styles.inputLabel}>Mã mời của lớp</Text><TextInput value={joinKey} onChangeText={setJoinKey} autoCapitalize="characters" placeholder="Nhập mã mời" style={styles.input} /></View> : null}
      {!activeRequest ? <Pressable disabled={!canSubmit} onPress={() => void confirmEnrollment()} style={[styles.primary, !canSubmit && styles.disabled]}>{enroll.isPending || checkingEligibility ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Gửi yêu cầu</Text>}</Pressable> : activeRequest.status === 'PENDING' ? <Pressable disabled={cancel.isPending} onPress={() => Alert.alert('Hủy yêu cầu?', 'Khung giờ giữ chỗ sẽ được giải phóng.', [{ text: 'Giữ lại', style: 'cancel' }, { text: 'Hủy yêu cầu', style: 'destructive', onPress: () => cancel.mutate(activeRequest.id) }])} style={styles.cancelButton}><Text style={styles.cancelText}>Hủy yêu cầu đang chờ</Text></Pressable> : activeRequest.agreementId ? <Pressable onPress={() => router.push({ pathname: '/(app)/contracts/[agreementId]', params: { agreementId: activeRequest.agreementId! } })} style={styles.primary}><Text style={styles.primaryText}>Mở hợp đồng trên Mobile</Text></Pressable> : null}
      {publicWebUrl ? <Pressable onPress={() => void openWeb()} style={styles.webLink}><Text style={styles.webLinkText}>Xem lớp trên Web</Text><ExternalLink size={15} color="#2463ae" /></Pressable> : null}
    </View> : <View style={styles.readiness}><Text style={styles.sectionTitle}>Bạn muốn tham gia lớp?</Text><Pressable onPress={() => router.push({ pathname: '/(auth)/sign-in', params: { returnTo: `/classes/${item.id}` } })} style={styles.primary}><Text style={styles.primaryText}>Đăng nhập Học viên</Text></Pressable></View>}
  </ScrollView></SafeAreaView>;
}

function Info({ icon: Icon, label, value }: { icon: typeof BookOpen; label: string; value: string }) { return <View style={styles.info}><Icon size={18} color="#2463ae" /><View style={{ flex: 1 }}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View></View>; }

function formatProfileAddress(user?: UserProfile | null) {
  return [user?.addressDetail, user?.commune || user?.ward, user?.district, user?.province]
    .map(part => typeof part === 'string' ? part.trim() : '')
    .filter((part, index, parts) => part && parts.indexOf(part) === index)
    .join(', ');
}

function enrollmentMissingFields(user?: UserProfile | null) {
  const invalidName = !user?.fullName || user.fullName.includes('@') || user.fullName.startsWith('Học viên');
  return [
    invalidName && 'Họ tên thật',
    !user?.phone?.trim() && 'Số điện thoại',
    !user?.dateOfBirth && 'Ngày sinh',
    !formatProfileAddress(user) && 'Địa chỉ',
    !/^0x[a-fA-F0-9]{40}$/.test(user?.walletAddress || '') && 'Ví MetaMask đã xác minh',
  ].filter(Boolean) as string[];
}

function isEnrollmentOpen(item: PublicClassDetail) {
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return item.status === 'PUBLISHED'
    && item.terminationCutoffSession == null
    && Boolean(item.startDate && item.startDate.slice(0, 10) >= todayKey)
    && !item.isBufferPoolFull
    && Number(item.availableSlots ?? 1) > 0;
}

function conflictMessage(conflict: { className?: string; dayOfWeek: number; startTime: string; endTime: string }) {
  return `Trùng lịch với “${conflict.className || 'lớp đang giữ chỗ'}” · ${dayLabel(conflict.dayOfWeek)}, ${timeText(conflict.startTime)}–${timeText(conflict.endTime)}.`;
}

function getEnrollmentBlocker(input: {
  requestsUnavailable: boolean;
  scheduleUnavailable: boolean;
  enrollmentOpen: boolean;
  missing: string[];
  linkedWallet: boolean;
  walletConnected: boolean;
  walletMatches: boolean;
  conflict: ReturnType<typeof findScheduleConflict>;
}): EnrollmentBlocker | null {
  if (input.requestsUnavailable || input.scheduleUnavailable) return { kind: 'UNAVAILABLE', message: 'Không thể kiểm tra điều kiện tham gia. Vui lòng thử lại.' };
  if (!input.enrollmentOpen) return { kind: 'CLOSED', message: 'Lớp hiện không còn nhận yêu cầu tham gia.' };
  const profileMissing = input.missing.filter(field => field !== 'Ví MetaMask đã xác minh');
  if (profileMissing.length) return { kind: 'PROFILE', message: `Vui lòng hoàn thiện: ${profileMissing.join(', ')}.` };
  if (!input.linkedWallet) return { kind: 'WALLET_PROFILE', message: 'Vui lòng liên kết ví MetaMask với tài khoản trước khi gửi.' };
  if (!input.walletConnected) return { kind: 'WALLET_CONNECT', message: 'Kết nối MetaMask để tiếp tục.' };
  if (!input.walletMatches) return { kind: 'WALLET_MISMATCH', message: 'Ví đang chọn không trùng với ví đã liên kết.' };
  if (input.conflict) return { kind: 'CONFLICT', message: conflictMessage(input.conflict) };
  return null;
}

function EnrollmentBlockerView({ blocker, walletBusy, onRetry, onOpenProfile, onConnect, onReconnect }: {
  blocker: EnrollmentBlocker;
  walletBusy: boolean;
  onRetry(): void;
  onOpenProfile(): void;
  onConnect(): void;
  onReconnect(): void;
}) {
  const danger = blocker.kind === 'UNAVAILABLE' || blocker.kind === 'WALLET_MISMATCH';
  return <View style={danger ? styles.dangerBoxRow : styles.warningBox}>
    <AlertTriangle size={17} color={danger ? base.danger : '#8b5a15'} />
    <View style={{ flex: 1 }}><Text style={danger ? styles.dangerTextCompact : styles.warningText}>{blocker.message}</Text>
      {blocker.kind === 'UNAVAILABLE' ? <Pressable onPress={onRetry} style={styles.retryButton}><Text style={styles.retryText}>Thử lại</Text></Pressable> : null}
      {blocker.kind === 'WALLET_PROFILE' ? <Pressable onPress={onOpenProfile} style={styles.inlineLink}><Text style={styles.inlineLinkText}>Mở Tài khoản để liên kết ví</Text></Pressable> : null}
      {blocker.kind === 'WALLET_CONNECT' ? <Pressable disabled={walletBusy} onPress={onConnect} style={styles.walletButton}>{walletBusy ? <ActivityIndicator color="#2463ae" /> : <Link2 size={17} color="#2463ae" />}<Text style={styles.walletButtonText}>Kết nối MetaMask</Text></Pressable> : null}
      {blocker.kind === 'WALLET_MISMATCH' ? <Pressable disabled={walletBusy} onPress={onReconnect} style={styles.dangerButton}><Text style={styles.dangerButtonText}>Chọn lại đúng ví</Text></Pressable> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: base.background }, content: { maxWidth: 680, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 45, backgroundColor: base.background }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: base.background },
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }, back: { color: base.muted, fontWeight: '700' }, share: { flexDirection: 'row', gap: 6, alignItems: 'center' }, shareText: { color: '#2463ae', fontWeight: '800' },
  badges: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, badge: { color: '#2463ae', backgroundColor: '#e8f1fb', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 6, fontSize: 11, fontWeight: '800' }, mode: { color: '#237d76', fontSize: 11, fontWeight: '900', paddingVertical: 6 },
  title: { color: base.ink, fontSize: 29, lineHeight: 36, fontWeight: '900', marginTop: 13 }, description: { color: base.muted, lineHeight: 22, marginTop: 10, marginBottom: 18 },
  panel: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 17, marginBottom: 12 }, sectionTitle: { color: base.ink, fontSize: 17, fontWeight: '900', marginBottom: 12 },
  info: { flexDirection: 'row', gap: 11, alignItems: 'center', borderTopWidth: 1, borderTopColor: base.line, paddingVertical: 11 }, infoLabel: { color: base.muted, fontSize: 11 }, infoValue: { color: base.ink, fontWeight: '700', marginTop: 3 }, line: { color: base.ink, lineHeight: 23, marginBottom: 4 }, muted: { color: base.muted, lineHeight: 20 },
  tutor: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 17, marginBottom: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }, kicker: { color: base.muted, fontSize: 10, fontWeight: '900' }, tutorName: { color: base.ink, fontSize: 18, fontWeight: '900', marginTop: 5 }, outline: { borderWidth: 1, borderColor: '#2463ae', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 }, outlineText: { color: '#2463ae', fontWeight: '800', fontSize: 12 },
  pricePanel: { backgroundColor: '#e8f1fb', borderRadius: 9, padding: 17, marginBottom: 12 }, price: { color: '#2463ae', fontWeight: '900', fontSize: 21, marginVertical: 5 },
  readiness: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 9, padding: 17, gap: 11 }, checkingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 5 }, readyTitle: { color: base.success, fontWeight: '900' }, help: { color: base.muted, fontSize: 12, lineHeight: 18, marginTop: 4 }, warning: { color: '#8b5a15', backgroundColor: '#fff6e6', padding: 11, borderRadius: 7, lineHeight: 19 },
  warningBox: { backgroundColor: '#fff6e6', padding: 11, borderRadius: 7, flexDirection: 'row', gap: 8 }, warningText: { color: '#8b5a15', flex: 1, lineHeight: 19 }, successBox: { backgroundColor: '#e7f8f1', borderRadius: 8, padding: 11 }, walletAddress: { color: base.success, fontFamily: 'monospace', fontSize: 11, lineHeight: 17, marginTop: 5 },
  dangerBox: { backgroundColor: '#fff0f2', borderWidth: 1, borderColor: '#efb7c0', borderRadius: 8, padding: 11 }, dangerBoxRow: { backgroundColor: '#fff0f2', borderWidth: 1, borderColor: '#efb7c0', borderRadius: 8, padding: 11, flexDirection: 'row', gap: 8 }, dangerTitle: { color: base.danger, fontWeight: '900' }, dangerText: { color: base.danger, fontSize: 12, lineHeight: 18, marginTop: 5 }, dangerTextCompact: { color: base.danger, fontSize: 12, lineHeight: 18 }, dangerButton: { marginTop: 10, minHeight: 42, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: base.danger }, dangerButtonText: { color: '#fff', fontWeight: '900', fontSize: 12 },
  retryButton: { marginTop: 9, minHeight: 38, borderRadius: 7, borderWidth: 1, borderColor: base.danger, alignItems: 'center', justifyContent: 'center' }, retryText: { color: base.danger, fontWeight: '900', fontSize: 12 },
  walletButton: { marginTop: 9, minHeight: 47, borderWidth: 1, borderColor: '#2463ae', borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }, walletButtonText: { color: '#2463ae', fontWeight: '900', fontSize: 12 },
  inlineLink: { minHeight: 36, justifyContent: 'center', marginTop: 4 }, inlineLinkText: { color: '#2463ae', fontWeight: '900', fontSize: 12 },
  inputLabel: { color: base.ink, fontSize: 12, fontWeight: '800', marginBottom: 6 }, input: { minHeight: 45, borderWidth: 1, borderColor: base.line, borderRadius: 8, paddingHorizontal: 12, color: base.ink, backgroundColor: '#fff' },
  primary: { minHeight: 49, backgroundColor: '#2463ae', borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 14 }, primaryText: { color: '#fff', fontWeight: '900' }, disabled: { opacity: 0.45 }, cancelButton: { minHeight: 45, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#efb7c0', borderRadius: 8 }, cancelText: { color: base.danger, fontWeight: '900' }, webLink: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, minHeight: 38 }, webLinkText: { color: '#2463ae', fontWeight: '800', fontSize: 12 },
});
