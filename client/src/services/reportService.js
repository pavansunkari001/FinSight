import api from './api.js';

export const reportService = {
  list: () => api.get('/reports').then((r) => r.data),
  getById: (id) => api.get(`/reports/${id}`).then((r) => r.data),
  generate: (payload) => api.post('/reports', payload).then((r) => r.data),
  download: async (report, format = 'pdf') => {
    const res = await api.get(`/reports/${report._id || report.id}/export`, {
      params: { format },
      responseType: 'blob',
    });
    const mime = format === 'csv' ? 'text/csv;charset=utf-8;' : 'application/pdf';
    const url = window.URL.createObjectURL(new Blob([res.data], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${report.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50)}.${format}`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
