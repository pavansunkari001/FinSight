import api from './api.js';

export const aiService = {
  chat: (payload) => api.post('/agent/chat', payload).then((r) => r.data),
  listConversations: () => api.get('/agent/conversations').then((r) => r.data),
  getConversation: (id) => api.get(`/agent/conversations/${id}`).then((r) => r.data),
  deleteConversation: (id) => api.delete(`/agent/conversations/${id}`).then((r) => r.data),
  ragAsk: (payload) => api.post('/rag/ask', payload).then((r) => r.data),
  ragSearch: (payload) => api.post('/rag/search', payload).then((r) => r.data),
};
