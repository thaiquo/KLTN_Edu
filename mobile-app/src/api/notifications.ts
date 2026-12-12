import { api } from './client';

export interface MobileNotification {
  id: number;
  type: string;
  title?: string | null;
  message?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  targetRole?: string | null;
  read: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationPage {
  content: MobileNotification[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
}

export const notificationKeys = {
  all: ['notifications'] as const,
  list: (page = 0, size = 30) => ['notifications', 'list', page, size] as const,
  unread: ['notifications', 'unread-count'] as const,
};

export const notificationsApi = {
  list: (page = 0, size = 30) => api.request<NotificationPage>(`/api/notifications?page=${page}&size=${size}`),
  unreadCount: () => api.request<{ count: number }>('/api/notifications/unread-count'),
  markRead: (id: number) => api.request<MobileNotification>(`/api/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => api.request<{ count: number }>('/api/notifications/read-all', { method: 'PATCH' }),
};
