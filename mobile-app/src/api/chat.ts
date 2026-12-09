import { api } from './client';

export interface ChatConversation {
  id: string;
  counterpartUserId?: number;
  counterpartDisplayName?: string;
  counterpartEmail?: string;
  counterpartAvatarUrl?: string | null;
  counterpartRole?: string | null;
  lastMessage: string;
  lastMessageTime: string;
  updatedAt: string;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: number;
  recipientId?: number;
  type?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'SHARED_RESOURCE';
  content: string;
  sharedResourceType?: 'CLASS' | 'COMMUNITY_POST' | null;
  sharedResourcePublicId?: string | null;
  attachments?: ChatAttachment[];
  isRead?: boolean;
  createdAt: string;
}

export interface ChatAttachment {
  id?: string | null;
  fileName?: string | null;
  contentType?: string | null;
  size?: number | null;
  url?: string | null;
}

export interface ChatMessagePage {
  content: ChatMessage[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface ChatRealtimeFrame {
  type: 'NEW_MESSAGE';
  payload: {
    messageId: string;
    conversationId: string;
    senderUserId: number;
    type?: ChatMessage['type'];
    content: string;
    sharedResourceType?: ChatMessage['sharedResourceType'];
    sharedResourcePublicId?: string | null;
    attachments?: ChatAttachment[];
    createdAt: string;
    read?: boolean;
  };
}

export interface LocalChatFile {
  uri: string;
  name: string;
  type: string;
}

export const chatApi = {
  direct: (recipientUserId: number) => api.request<ChatConversation>('/api/chat/conversations/direct', {
    method: 'POST', body: JSON.stringify({ recipientUserId }),
  }),
  conversations: () => api.request<ChatConversation[]>('/api/chat/conversations'),
  messages: (id: string, page = 0, size = 30) => api.request<ChatMessagePage>(`/api/chat/conversations/${encodeURIComponent(id)}/messages?page=${page}&size=${size}`),
  send: (conversationId: string, content: string) => api.request<ChatMessage>('/api/chat/messages', {
    method: 'POST', body: JSON.stringify({ conversationId, content }),
  }),
  sendAttachment: (conversationId: string, files: LocalChatFile[], caption?: string) => {
    const form = new FormData();
    files.forEach(file => form.append('files', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob));
    if (caption?.trim()) form.append('caption', caption.trim());
    return api.request<ChatMessage>(`/api/chat/conversations/${encodeURIComponent(conversationId)}/attachments`, {
      method: 'POST', body: form, timeoutMs: 60000,
    });
  },
  markRead: (id: string) => api.request(`/api/chat/conversations/${encodeURIComponent(id)}/read`, {
    method: 'POST', body: JSON.stringify({}),
  }),
  setViewActive: (clientId: string, active: boolean) => api.request<{ active: boolean }>('/api/notifications/chat-view-context', {
    method: 'PUT', body: JSON.stringify({ clientId, active }),
  }),
};
