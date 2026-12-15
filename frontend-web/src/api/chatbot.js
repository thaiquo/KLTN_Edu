import { apiRequest } from './client';

export async function sendChatMessage({ message, conversation = [], pageContext = null }) {
  return apiRequest('/api/ai/chat', {
    method: 'POST',
    body: JSON.stringify({
      message,
      conversation,
      pageContext
    })
  });
}

export async function getChatKnowledgeStatus() {
  return apiRequest('/api/ai/chat/knowledge-status');
}

export async function getAdminChatKnowledgeStatus() {
  return apiRequest('/api/ai/admin/chatbot-knowledge/status');
}

export async function reindexAdminChatKnowledge() {
  return apiRequest('/api/ai/admin/chatbot-knowledge/reindex', {
    method: 'POST'
  });
}

const knowledgeBase = '/api/ai/admin/chatbot-knowledge/documents';

export const listAdminKnowledgeDocuments = () => apiRequest(knowledgeBase);
export const searchAdminKnowledgeDocuments = ({ query = '', status = 'ALL', origin = 'ALL', page = 0, size = 8 } = {}) => {
  const params = new URLSearchParams({ query, status, origin, page: String(page), size: String(size) });
  return apiRequest(`${knowledgeBase}/search?${params}`);
};
export const getAdminKnowledgeDocument = (slug) => apiRequest(`${knowledgeBase}/${encodeURIComponent(slug)}`);
export const createAdminKnowledgeDocument = (body) => apiRequest(knowledgeBase, {
  method: 'POST', body: JSON.stringify(body)
});
export const saveAdminKnowledgeDocument = (slug, body) => apiRequest(`${knowledgeBase}/${encodeURIComponent(slug)}`, {
  method: 'PUT', body: JSON.stringify(body)
});
export const listAdminKnowledgeVersions = (slug) => apiRequest(`${knowledgeBase}/${encodeURIComponent(slug)}/versions`);
export const getAdminKnowledgeVersion = (slug, version) => apiRequest(`${knowledgeBase}/${encodeURIComponent(slug)}/versions/${version}`);
export const publishAdminKnowledgeDocument = (slug, version) => apiRequest(`${knowledgeBase}/${encodeURIComponent(slug)}/publish/${version}`, { method: 'POST' });
export const hideAdminKnowledgeDocument = (slug) => apiRequest(`${knowledgeBase}/${encodeURIComponent(slug)}/hide`, { method: 'POST' });
export const deleteAdminKnowledgeDocument = (slug) => apiRequest(`${knowledgeBase}/${encodeURIComponent(slug)}`, { method: 'DELETE' });
