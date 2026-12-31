import api from './api.js';

export const financeService = {
  getSummary: (params = {}) => api.get('/finance/summary', { params }).then((r) => r.data),
  getRevenue: (params = {}) => api.get('/finance/revenue', { params }).then((r) => r.data),
  getExpenses: (params = {}) => api.get('/finance/expenses', { params }).then((r) => r.data),
  getCashFlow: (params = {}) => api.get('/finance/cash-flow', { params }).then((r) => r.data),

  listTransactions: (params = {}) => api.get('/transactions', { params }).then((r) => r.data),
  createTransaction: (payload) => api.post('/transactions', payload).then((r) => r.data),
  updateTransaction: (id, payload) => api.put(`/transactions/${id}`, payload).then((r) => r.data),
  deleteTransaction: (id) => api.delete(`/transactions/${id}`).then((r) => r.data),
  importTransactionsCsv: (csvContent) =>
    api.post('/transactions/import', { csvContent }).then((r) => r.data),
  exportTransactionsCsv: async (params = {}) => {
    const res = await api.get('/transactions/export', {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `finsight-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
