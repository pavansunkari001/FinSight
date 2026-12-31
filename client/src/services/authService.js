import api from './api.js';

export const authService = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  getMe: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (payload) => api.patch('/auth/profile', payload).then((r) => r.data),
  changePassword: (payload) => api.post('/auth/change-password', payload).then((r) => r.data),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }).then((r) => r.data),
  resetPassword: (payload) => api.post('/auth/reset-password', payload).then((r) => r.data),

  getOrganization: () => api.get('/organization').then((r) => r.data),
  updateOrganization: (payload) => api.patch('/organization', payload).then((r) => r.data),
  listMembers: () => api.get('/organization/members').then((r) => r.data),
  addMember: (payload) => api.post('/organization/members', payload).then((r) => r.data),
  updateMember: (memberId, payload) =>
    api.patch(`/organization/members/${memberId}`, payload).then((r) => r.data),

  getAuditLogs: (params = {}) => api.get('/audit-logs', { params }).then((r) => r.data),
  getHealth: () => api.get('/health').then((r) => r.data),
};
