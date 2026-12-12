import type { AiChatConversationItem } from '../api/aiChat';

export type AiChatNavigationTarget = { href?: string; webPath?: string };
export type StoredAiChatMessage = AiChatConversationItem & {
  id: string;
  error?: boolean;
  intent?: string | null;
  sources?: Array<{ title?: string | null; section?: string | null; type?: string | null }>;
  actions?: Array<{ id: string; label: string }>;
  toolResult?: Record<string, unknown> | null;
};

const MOBILE_ACTIONS: Record<string, AiChatNavigationTarget> = {
  OPEN_HOME: { href: '/(app)' },
  OPEN_TUTOR_MARKETPLACE: { href: '/tutors' },
  OPEN_CLASS_MARKETPLACE: { href: '/classes' },
  OPEN_LOGIN: { href: '/(auth)/sign-in' },
  OPEN_REGISTER: { href: '/(auth)/register' },
  OPEN_STUDENT_CLASSES: { href: '/(app)/my-classes' },
  OPEN_STUDENT_SCHEDULE: { href: '/(app)/schedule' },
  OPEN_STUDENT_HOMEWORK: { href: '/(app)/homework' },
  OPEN_STUDENT_ENROLLMENT_REQUESTS: { href: '/(app)/my-classes' },
  OPEN_STUDENT_CONTRACTS: { href: '/(app)/contracts' },
  OPEN_STUDENT_WALLET: { href: '/(app)/profile' },
  OPEN_TUTOR_CLASSES: { href: '/(app)/teaching' },
  OPEN_TUTOR_HOMEWORK: { href: '/(app)/teaching' },
  OPEN_TUTOR_SCHEDULE: { webPath: '/dashboard?tab=schedule' },
  OPEN_TUTOR_ENROLLMENT_REQUESTS: { webPath: '/dashboard?tab=requests' },
  OPEN_TUTOR_CONTRACTS: { webPath: '/dashboard?tab=contracts' },
  OPEN_TUTOR_AVAILABILITY: { webPath: '/dashboard?tab=schedule' },
};

export function aiChatStorageKey(userId?: number | null, activeRole?: string | null) {
  if (userId == null) return 'educonnect.ai-chat.v1:GUEST';
  return `educonnect.ai-chat.v1:${userId}:${String(activeRole || 'UNKNOWN').toUpperCase()}`;
}

export function isAiChatHistoryReady(loadedStorageKey: string | null, currentStorageKey: string) {
  return loadedStorageKey === currentStorageKey;
}

export type AiChatButtonBounds = { minX: number; maxX: number; minY: number; maxY: number };
export type AiChatButtonPosition = { x: number; y: number };

export function aiChatButtonBounds(width: number, height: number, safeTop: number, safeBottom: number, reservedBottom: number, size = 55): AiChatButtonBounds {
  const margin = 8;
  const minX = margin;
  const maxX = Math.max(minX, width - size - margin);
  const minY = Math.max(margin, safeTop + margin);
  const maxY = Math.max(minY, height - safeBottom - reservedBottom - size - margin);
  return { minX, maxX, minY, maxY };
}

export function clampAiChatButton(position: AiChatButtonPosition, bounds: AiChatButtonBounds): AiChatButtonPosition {
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, position.x)),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, position.y)),
  };
}

export function snapAiChatButton(position: AiChatButtonPosition, bounds: AiChatButtonBounds): AiChatButtonPosition {
  const clamped = clampAiChatButton(position, bounds);
  return { x: clamped.x <= (bounds.minX + bounds.maxX) / 2 ? bounds.minX : bounds.maxX, y: clamped.y };
}

export function aiChatPageType(pathname: string) {
  if (pathname === '/' || pathname.includes('(public)')) return 'HOME';
  if (pathname.startsWith('/tutors')) return 'TUTOR_MARKETPLACE';
  if (pathname.startsWith('/classes')) return 'CLASS_MARKETPLACE';
  if (pathname.includes('messages')) return 'HUMAN_MESSAGES';
  if (pathname.includes('contracts')) return 'CONTRACTS';
  if (pathname.includes('homework')) return 'HOMEWORK';
  return 'GENERAL';
}

export function aiChatActionTarget(actionId?: string | null, authenticated = false): AiChatNavigationTarget | null {
  if (!actionId) return null;
  const target = MOBILE_ACTIONS[actionId];
  if (!target) return null;
  if (actionId === 'OPEN_HOME' && !authenticated) return { href: '/(public)' };
  return target;
}

export function aiChatToolTarget(type?: string | null, id?: unknown): AiChatNavigationTarget | null {
  if (!/^\d+$/.test(String(id ?? ''))) return null;
  if (type === 'VIEW_TUTOR') return { href: `/tutors/${id}` };
  if (type === 'VIEW_CLASS') return { href: `/classes/${id}` };
  return null;
}

export function conversationForAi(messages: StoredAiChatMessage[], maxItems = 8): AiChatConversationItem[] {
  return messages.filter(item => (item.role === 'USER' || item.role === 'ASSISTANT') && !item.error)
    .slice(-maxItems).map(item => ({ role: item.role, content: item.content.slice(0, 1200) }));
}
