import type { ChatMessage, ChatRealtimeFrame } from '../api/chat';

export function isChatRealtimeFrame(value: unknown): value is ChatRealtimeFrame {
  if (!value || typeof value !== 'object') return false;
  const frame = value as Partial<ChatRealtimeFrame>;
  const payload = frame.payload as Partial<ChatRealtimeFrame['payload']> | undefined;
  return frame.type === 'NEW_MESSAGE' && typeof payload?.messageId === 'string'
    && typeof payload.conversationId === 'string' && typeof payload.senderUserId === 'number';
}
export function realtimeMessage(frame: ChatRealtimeFrame): ChatMessage {
  return {
    id: frame.payload.messageId,
    conversationId: frame.payload.conversationId,
    senderId: frame.payload.senderUserId,
    type: frame.payload.type || 'TEXT',
    content: frame.payload.content || '',
    sharedResourceType: frame.payload.sharedResourceType,
    sharedResourcePublicId: frame.payload.sharedResourcePublicId,
    attachments: frame.payload.attachments || [],
    isRead: Boolean(frame.payload.read),
    createdAt: frame.payload.createdAt,
  };
}
export function mergeChatMessages(...groups: ChatMessage[][]) {
  const map = new Map<string, ChatMessage>();
  groups.flat().forEach(message => map.set(message.id, message));
  return [...map.values()].sort((a, b) => {
    const time = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return time || a.id.localeCompare(b.id);
  });
}

export function chatMessagePreview(message: Pick<ChatMessage, 'type' | 'content' | 'attachments'>) {
  if (message.type === 'IMAGE') return message.attachments?.length && message.attachments.length > 1 ? `${message.attachments.length} hình ảnh` : 'Hình ảnh';
  if (message.type === 'VIDEO') return 'Video';
  if (message.type === 'SHARED_RESOURCE') return 'Nội dung được chia sẻ';
  return message.content || 'Tin nhắn mới';
}

