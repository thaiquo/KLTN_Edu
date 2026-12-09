import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, ImageIcon, Send, Video, X } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../../src/auth/AuthProvider';
import { chatApi } from '../../../src/api/chat';
import { AppShell } from '../../../src/components/AppShell';
import { base } from '../../../src/theme/tokens';
import { chatMessagePreview, isChatRealtimeFrame, mergeChatMessages, realtimeMessage } from '../../../src/chat/chatSync';
import type { ChatMessage, LocalChatFile } from '../../../src/api/chat';
import { useChatViewPresence } from '../../../src/chat/useChatViewPresence';
import { communityApi } from '../../../src/api/community';

type PendingMedia = { kind: 'IMAGE' | 'VIDEO'; files: Array<LocalChatFile & { size: number; preview: string }> };

export default function ConversationDetail() {
  const { user, realtime } = useAuth();
  const { conversationId, name } = useLocalSearchParams<{ conversationId: string; name?: string }>();
  const client = useQueryClient();
  const [content, setContent] = useState('');
  const [pendingMedia, setPendingMedia] = useState<PendingMedia | null>(null);
  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
  useChatViewPresence(Boolean(conversationId && user?.activeRole === 'STUDENT'));
  const query = useInfiniteQuery({
    queryKey: ['chatMessages', conversationId],
    queryFn: ({ pageParam }) => chatApi.messages(conversationId, pageParam, 30),
    initialPageParam: 0,
    getNextPageParam: page => page.last ? undefined : page.page + 1,
    enabled: Boolean(conversationId && user?.activeRole === 'STUDENT'),
  });
  const messages = useMemo(() => mergeChatMessages(query.data?.pages.flatMap(page => page.content) || [], liveMessages), [liveMessages, query.data?.pages]);
  const send = useMutation({
    mutationFn: ({ text, media }: { text: string; media: PendingMedia | null }) => media
      ? chatApi.sendAttachment(conversationId, media.files.map(({ uri, name: fileName, type }) => ({ uri, name: fileName, type })), text)
      : chatApi.send(conversationId, text),
    onSuccess: async saved => { setContent(''); setPendingMedia(null); setLiveMessages(current => mergeChatMessages(current, [saved])); await client.invalidateQueries({ queryKey: ['chatConversations'] }); },
  });
  useEffect(() => {
    if (!conversationId || user?.activeRole !== 'STUDENT') return;
    void chatApi.markRead(conversationId).then(() => client.invalidateQueries({ queryKey: ['chatConversations'] })).catch(() => {});
  }, [client, conversationId, user?.activeRole]);
  useEffect(() => {
    if (!conversationId || user?.activeRole !== 'STUDENT') return;
    const offEvent = realtime.subscribe(frame => {
      if (frame.channel !== 'chat' || !isChatRealtimeFrame(frame.payload)) return;
      const incoming = realtimeMessage(frame.payload);
      void client.invalidateQueries({ queryKey: ['chatConversations'] });
      if (incoming.conversationId !== conversationId) return;
      setLiveMessages(current => mergeChatMessages(current, [incoming]));
      if (incoming.senderId !== user.id) void chatApi.markRead(conversationId).then(() => client.invalidateQueries({ queryKey: ['chatConversations'] })).catch(() => {});
    });
    const offRecovery = realtime.onRecovery(() => {
      setLiveMessages([]);
      void query.refetch();
      void client.invalidateQueries({ queryKey: ['chatConversations'] });
    });
    return () => { offEvent(); offRecovery(); };
  }, [client, conversationId, query.refetch, realtime, user?.activeRole, user?.id]);
  if (!user) return <Redirect href="/(public)" />;
  if (user.activeRole !== 'STUDENT') return <Redirect href="/(app)" />;
  const submit = () => { const text = content.trim(); if ((text || pendingMedia) && text.length <= 3000 && !send.isPending) send.mutate({ text, media: pendingMedia }); };
  const pickMedia = async (kind: PendingMedia['kind']) => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: kind === 'IMAGE' ? ['images'] : ['videos'],
      allowsMultipleSelection: kind === 'IMAGE',
      selectionLimit: kind === 'IMAGE' ? 5 : 1,
      quality: .9,
    });
    if (result.canceled) return;
    const maxBytes = kind === 'IMAGE' ? 10 * 1024 * 1024 : 40 * 1024 * 1024;
    const allowedTypes = kind === 'IMAGE' ? new Set(['image/jpeg', 'image/png', 'image/webp']) : new Set(['video/mp4', 'video/webm']);
    if (result.assets.length > (kind === 'IMAGE' ? 5 : 1) || result.assets.some(asset => (asset.fileSize || 0) > maxBytes || !allowedTypes.has(asset.mimeType || ''))) {
      Alert.alert('Tệp chưa hợp lệ', kind === 'IMAGE' ? 'Chọn tối đa 5 ảnh JPG/PNG/WEBP, mỗi ảnh không quá 10 MB.' : 'Chỉ hỗ trợ video MP4/WEBM không quá 40 MB.');
      return;
    }
    setPendingMedia({ kind, files: result.assets.map((asset, index) => ({
      uri: asset.uri,
      preview: asset.uri,
      name: asset.fileName || `educonnect-${Date.now()}-${index}.${kind === 'IMAGE' ? 'jpg' : 'mp4'}`,
      type: asset.mimeType || (kind === 'IMAGE' ? 'image/jpeg' : 'video/mp4'),
      size: asset.fileSize || 0,
    })) });
  };
  return <AppShell active="messages" title={name || 'Cuộc trò chuyện'} role="STUDENT"><KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={62}>
    <FlatList data={messages} keyExtractor={item => item.id} contentContainerStyle={styles.list} refreshing={query.isRefetching} onRefresh={() => void query.refetch()} ListHeaderComponent={query.hasNextPage ? <Pressable disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} style={styles.older}>{query.isFetchingNextPage ? <ActivityIndicator color="#2463ae" /> : <Text style={styles.olderText}>Tải tin nhắn cũ hơn</Text>}</Pressable> : null} renderItem={({ item }) => {
      const mine = item.senderId === user.id;
      return <MessageBubble item={item} mine={mine} />;
    }} ListEmptyComponent={query.isPending ? <View style={styles.state}><ActivityIndicator color="#2463ae" /><Text style={styles.muted}>Đang tải cuộc trò chuyện…</Text></View> : query.isError ? <View style={styles.state}><Text style={styles.error}>Không thể tải tin nhắn</Text><Text style={styles.muted}>{query.error instanceof Error ? query.error.message : 'Kéo xuống để thử lại.'}</Text></View> : <View style={styles.state}><Text style={styles.muted}>Chưa có tin nhắn trong cuộc trò chuyện này.</Text></View>} />
    {send.isError ? <Text style={styles.sendError}>{send.error instanceof Error ? send.error.message : 'Chưa gửi được tin nhắn.'}</Text> : null}
    {pendingMedia ? <View style={styles.pending}><ScrollView horizontal contentContainerStyle={styles.pendingList}>{pendingMedia.files.map((file, index) => <View key={`${file.uri}-${index}`} style={styles.pendingItem}>{pendingMedia.kind === 'IMAGE' ? <Image source={{ uri: file.preview }} style={styles.pendingImage} /> : <View style={styles.pendingVideo}><Video size={25} color="#2463ae" /><Text numberOfLines={1} style={styles.pendingName}>{file.name}</Text></View>}</View>)}</ScrollView><Pressable accessibilityLabel="Bỏ tệp đã chọn" onPress={() => setPendingMedia(null)} style={styles.removeMedia}><X size={17} color="#fff" /></Pressable></View> : null}
    <View style={styles.composer}><View style={styles.mediaButtons}><Pressable accessibilityLabel="Chọn ảnh" disabled={send.isPending} onPress={() => void pickMedia('IMAGE')} style={styles.mediaButton}><ImageIcon size={19} color="#2463ae" /></Pressable><Pressable accessibilityLabel="Chọn video" disabled={send.isPending} onPress={() => void pickMedia('VIDEO')} style={styles.mediaButton}><Video size={19} color="#2463ae" /></Pressable></View><TextInput value={content} onChangeText={setContent} placeholder={pendingMedia ? 'Thêm lời nhắn…' : 'Nhập tin nhắn…'} multiline maxLength={3000} style={styles.input} /><Pressable accessibilityLabel="Gửi tin nhắn" disabled={(!content.trim() && !pendingMedia) || send.isPending} onPress={submit} style={[styles.send, ((!content.trim() && !pendingMedia) || send.isPending) && styles.disabled]}>{send.isPending ? <ActivityIndicator color="#fff" /> : <Send size={19} color="#fff" />}</Pressable></View>
  </KeyboardAvoidingView></AppShell>;
}

function formatTime(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
function MessageBubble({ item, mine }: { item: ChatMessage; mine: boolean }) {
  const attachments = item.attachments || [];
  const openShared = async () => {
    const publicId = item.sharedResourcePublicId;
    if (!publicId || !item.sharedResourceType) return;
    try {
      if (item.sharedResourceType === 'CLASS') router.push({ pathname: '/classes/shared/[publicShareId]', params: { publicShareId: publicId } });
      else {
        const post = await communityApi.shared(publicId);
        router.push({ pathname: '/community/[id]', params: { id: String(post.id) } });
      }
    } catch (error) { Alert.alert('Nội dung không còn khả dụng', error instanceof Error ? error.message : 'Không thể mở nội dung được chia sẻ.'); }
  };
  return <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
    {item.type === 'IMAGE' && attachments.length ? <View style={styles.images}>{attachments.map((file, index) => file.url ? <Pressable key={file.id || index} onPress={() => void Linking.openURL(file.url!)}><Image source={{ uri: file.url }} style={styles.image} /></Pressable> : null)}</View> : null}
    {item.type === 'VIDEO' && attachments[0]?.url ? <Pressable onPress={() => void Linking.openURL(attachments[0].url!)} style={styles.mediaLink}><Video size={17} color={mine ? '#fff' : '#2463ae'} /><Text style={[styles.mediaText, mine && styles.mineText]}>{attachments[0].fileName || 'Mở video'}</Text><ExternalLink size={14} color={mine ? '#fff' : '#2463ae'} /></Pressable> : null}
    {item.type === 'SHARED_RESOURCE' ? <Pressable onPress={() => void openShared()} style={styles.shared}><ImageIcon size={17} color={mine ? '#fff' : '#2463ae'} /><Text style={[styles.mediaText, mine && styles.mineText]}>{item.sharedResourceType === 'CLASS' ? 'Mở lớp học được chia sẻ' : 'Mở bài viết được chia sẻ'}</Text><ExternalLink size={14} color={mine ? '#fff' : '#2463ae'} /></Pressable> : null}
    {item.content ? <Text style={[styles.message, mine && styles.mineText]}>{item.content}</Text> : item.type === 'TEXT' ? <Text style={[styles.message, mine && styles.mineText]}>{chatMessagePreview(item)}</Text> : null}
    <Text style={[styles.time, mine && styles.mineTime]}>{formatTime(item.createdAt)}</Text>
  </View>;
}
const styles = StyleSheet.create({
  container: { flex: 1 }, list: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, flexGrow: 1 }, bubble: { maxWidth: '82%', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 9, marginBottom: 9 }, mine: { alignSelf: 'flex-end', backgroundColor: '#2463ae', borderBottomRightRadius: 3 }, theirs: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderBottomLeftRadius: 3 }, message: { color: base.ink, lineHeight: 20 }, mineText: { color: '#fff' }, time: { color: base.muted, fontSize: 9, marginTop: 5 }, mineTime: { color: '#dceafb' }, state: { alignItems: 'center', justifyContent: 'center', padding: 30, gap: 9 }, muted: { color: base.muted, textAlign: 'center' }, error: { color: base.danger, fontWeight: '900' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderTopWidth: 1, borderTopColor: base.line, backgroundColor: '#fff', padding: 10 }, input: { flex: 1, maxHeight: 120, minHeight: 44, borderWidth: 1, borderColor: base.line, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 10, color: base.ink, backgroundColor: base.background }, send: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#2463ae', alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: 0.45 }, sendError: { color: base.danger, backgroundColor: '#fff0f2', paddingHorizontal: 13, paddingVertical: 6, fontSize: 11 }, mediaButtons: { flexDirection: 'row', gap: 3 }, mediaButton: { width: 35, height: 44, alignItems: 'center', justifyContent: 'center' }, pending: { minHeight: 76, borderTopWidth: 1, borderTopColor: base.line, backgroundColor: '#fff', padding: 8 }, pendingList: { gap: 8, paddingRight: 42 }, pendingItem: { width: 62, height: 62, borderRadius: 8, overflow: 'hidden', backgroundColor: '#e8f1fb' }, pendingImage: { width: 62, height: 62 }, pendingVideo: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 4 }, pendingName: { color: base.muted, fontSize: 8, marginTop: 3 }, removeMedia: { position: 'absolute', right: 9, top: 9, width: 28, height: 28, borderRadius: 14, backgroundColor: base.danger, alignItems: 'center', justifyContent: 'center' },
  older: { alignSelf: 'center', minHeight: 38, justifyContent: 'center', paddingHorizontal: 15, marginBottom: 14, borderWidth: 1, borderColor: base.line, borderRadius: 18, backgroundColor: '#fff' }, olderText: { color: '#2463ae', fontSize: 12, fontWeight: '900' }, images: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 7 }, image: { width: 126, height: 126, borderRadius: 8, backgroundColor: base.line }, mediaLink: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 5 }, mediaText: { color: '#2463ae', fontWeight: '800', flexShrink: 1 }, shared: { flexDirection: 'row', alignItems: 'center', gap: 7, borderBottomWidth: 1, borderBottomColor: 'rgba(100,115,127,.25)', paddingBottom: 8, marginBottom: 7 },
});
