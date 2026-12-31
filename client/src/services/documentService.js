import api from './api.js';

export const documentService = {
  list: (params = {}) => api.get('/documents', { params }).then((r) => r.data),
  getById: (id) => api.get(`/documents/${id}`).then((r) => r.data),
  upload: (file, documentType, notes = '') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', documentType);
    if (notes) formData.append('notes', notes);
    return api
      .post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  reprocess: (id) => api.post(`/documents/${id}/reprocess`).then((r) => r.data),
  remove: (id) => api.delete(`/documents/${id}`).then((r) => r.data),
  download: async (doc) => {
    const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: doc.mimeType }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', doc.originalName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
