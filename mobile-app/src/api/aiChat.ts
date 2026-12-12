import { api } from './client';

export type AiChatRole = 'USER' | 'ASSISTANT';
export type AiChatConversationItem = { role: AiChatRole; content: string };
export type AiChatAction = { id: string; label: string };
export type AiChatSource = { title?: string | null; section?: string | null; type?: string | null };

export interface AiChatResponse {
  message?: string | null;
  intent?: string | null;
  sources?: AiChatSource[];
  actions?: AiChatAction[];
  toolResult?: Record<string, unknown> | null;
}

export interface AiKnowledgeStatus {
  state?: 'READY' | 'INDEXING' | 'FAILED' | string;
  available?: boolean;
  syncInProgress?: boolean;
}

export const aiChatApi = {
  send: (payload: { message: string; conversation: AiChatConversationItem[]; pageContext: { currentRoute: string; pageType: string } }) =>
    api.request<AiChatResponse>('/api/ai/chat', { method: 'POST', body: JSON.stringify(payload), timeoutMs: 60_000 }),
  knowledgeStatus: () => api.request<AiKnowledgeStatus>('/api/ai/chat/knowledge-status', { timeoutMs: 15_000 }),
};
