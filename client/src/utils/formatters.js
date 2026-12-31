export const formatCurrency = (amount, currency = 'INR') => {
  const num = Number(amount ?? 0);
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0);
};

export const formatCompactCurrency = (amount, currency = 'INR') => {
  const num = Number(amount ?? 0);
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number.isFinite(num) ? num : 0);
};

export const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const formatLabel = (str) =>
  String(str || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const TRANSACTION_CATEGORIES = [
  'sales',
  'marketing',
  'rent',
  'salaries',
  'utilities',
  'transport',
  'software',
  'equipment',
  'inventory',
  'taxes',
  'other',
];

export const TRANSACTION_TYPES = ['income', 'expense', 'transfer', 'refund'];

export const PAYMENT_METHODS = ['bank_transfer', 'upi', 'card', 'cash', 'cheque', 'other'];

export const CHART_COLORS = [
  '#3b66f5',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#64748b',
  '#14b8a6',
  '#f97316',
  '#84cc16',
];
