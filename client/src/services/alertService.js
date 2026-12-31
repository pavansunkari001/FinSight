import api from './api.js';

export const alertService = {
  listAnomalies: (params = {}) => api.get('/anomalies', { params }).then((r) => r.data),
  runScan: () => api.post('/anomalies/scan').then((r) => r.data),
  reviewAnomaly: (id, payload) => api.patch(`/anomalies/${id}/review`, payload).then((r) => r.data),

  listNotifications: (params = {}) => api.get('/notifications', { params }).then((r) => r.data),
  markRead: (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => api.patch('/notifications/read-all').then((r) => r.data),
};
