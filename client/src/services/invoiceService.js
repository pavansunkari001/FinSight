import api from './api.js';

export const invoiceService = {
  list: (params = {}) => api.get('/invoices', { params }).then((r) => r.data),
  getOverdue: () => api.get('/invoices/overdue').then((r) => r.data),
  getSummary: () => api.get('/invoices/summary').then((r) => r.data),
  getParties: (direction = 'sales') =>
    api.get('/invoices/parties', { params: { direction } }).then((r) => r.data),
  create: (payload) => api.post('/invoices', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/invoices/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/invoices/${id}`).then((r) => r.data),
};
