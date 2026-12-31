import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Plus, Trash2, X } from 'lucide-react';
import { extractApiError } from '../../services/api.js';
import { formatCurrency } from '../../utils/formatters.js';

const EMPTY_ITEM = { description: '', quantity: 1, unitPrice: '' };

export default function InvoiceModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  defaultCurrency = 'INR',
}) {
  const isEditing = Boolean(initialData?.id);
  const [form, setForm] = useState({
    invoiceNumber: '',
    direction: 'sales',
    partyName: '',
    partyEmail: '',
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    currency: defaultCurrency,
    taxAmount: '0',
    amountPaid: '0',
    status: 'unpaid',
    notes: '',
    lineItems: [{ ...EMPTY_ITEM }],
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialData) {
      setForm({
        invoiceNumber: initialData.invoiceNumber || '',
        direction: initialData.direction || 'sales',
        partyName: initialData.partyName || '',
        partyEmail: initialData.partyEmail || '',
        issueDate: new Date(initialData.issueDate).toISOString().slice(0, 10),
        dueDate: new Date(initialData.dueDate).toISOString().slice(0, 10),
        currency: initialData.currency || defaultCurrency,
        taxAmount: String(initialData.taxAmount ?? 0),
        amountPaid: String(initialData.amountPaid ?? 0),
        status: initialData.storedStatus || initialData.status || 'unpaid',
        notes: initialData.notes || '',
        lineItems:
          initialData.lineItems?.length > 0
            ? initialData.lineItems.map((i) => ({
                description: i.description,
                quantity: i.quantity,
                unitPrice: String(i.unitPrice),
              }))
            : [{ description: 'Invoice Amount', quantity: 1, unitPrice: String(initialData.subtotal ?? 0) }],
      });
    } else {
      setForm({
        invoiceNumber: '',
        direction: 'sales',
        partyName: '',
        partyEmail: '',
        issueDate: new Date().toISOString().slice(0, 10),
        dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        currency: defaultCurrency,
        taxAmount: '0',
        amountPaid: '0',
        status: 'unpaid',
        notes: '',
        lineItems: [{ ...EMPTY_ITEM }],
      });
    }
  }, [isOpen, initialData, defaultCurrency]);

  if (!isOpen) return null;

  const subtotalPreview = form.lineItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
    0
  );
  const taxPreview = Number(form.taxAmount) || 0;
  const totalPreview = subtotalPreview + taxPreview;

  const updateItem = (idx, key, val) => {
    setForm((prev) => ({
      ...prev,
      lineItems: prev.lineItems.map((item, i) => (i === idx ? { ...item, [key]: val } : item)),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        ...(form.invoiceNumber.trim() ? { invoiceNumber: form.invoiceNumber.trim() } : {}),
        direction: form.direction,
        partyName: form.partyName.trim(),
        partyEmail: form.partyEmail.trim(),
        issueDate: form.issueDate,
        dueDate: form.dueDate,
        currency: form.currency,
        lineItems: form.lineItems.map((li) => ({
          description: li.description.trim(),
          quantity: Number(li.quantity),
          unitPrice: String(li.unitPrice),
        })),
        taxAmount: String(form.taxAmount || '0'),
        amountPaid: String(form.amountPaid || '0'),
        status: form.status,
        notes: form.notes.trim(),
      };
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setError(extractApiError(err, 'Failed to save invoice.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isEditing ? `Edit ${initialData.invoiceNumber}` : 'Create Invoice'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Type
              </label>
              <select
                value={form.direction}
                onChange={(e) => setForm({ ...form, direction: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="sales">Sales Invoice (Customer Receivable)</option>
                <option value="purchase">Purchase Bill (Supplier Payable)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Invoice Number (optional — auto-generated)
              </label>
              <input
                placeholder="e.g. INV-2026-0001"
                value={form.invoiceNumber}
                onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {form.direction === 'purchase' ? 'Supplier Name' : 'Customer Name'}
              </label>
              <input
                required
                placeholder="Company or client name"
                value={form.partyName}
                onChange={(e) => setForm({ ...form, partyName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email (optional)
              </label>
              <input
                type="email"
                placeholder="billing@party.com"
                value={form.partyEmail}
                onChange={(e) => setForm({ ...form, partyEmail: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Issue Date
              </label>
              <input
                required
                type="date"
                value={form.issueDate}
                onChange={(e) => setForm({ ...form, issueDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Due Date
              </label>
              <input
                required
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Line Items
              </span>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    lineItems: [...prev.lineItems, { ...EMPTY_ITEM }],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
              >
                <Plus className="h-3.5 w-3.5" /> Add row
              </button>
            </div>
            <div className="space-y-2">
              {form.lineItems.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <input
                    required
                    placeholder="Item description"
                    value={item.description}
                    onChange={(e) => updateItem(idx, 'description', e.target.value)}
                    className="col-span-6 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                    className="col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    required
                    placeholder="Unit Price"
                    value={item.unitPrice}
                    onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)}
                    className="col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  {form.lineItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          lineItems: prev.lineItems.filter((_, i) => i !== idx),
                        }))
                      }
                      className="col-span-1 flex items-center justify-center text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tax Amount
              </label>
              <input
                type="text"
                value={form.taxAmount}
                onChange={(e) => setForm({ ...form, taxAmount: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Amount Paid
              </label>
              <input
                type="text"
                value={form.amountPaid}
                onChange={(e) => setForm({ ...form, amountPaid: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="draft">Draft</option>
                <option value="unpaid">Unpaid</option>
                <option value="partially_paid">Partially Paid</option>
                <option value="paid">Paid</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100 px-4 py-3 text-xs dark:bg-slate-800">
            <span>Subtotal: <strong>{formatCurrency(subtotalPreview, form.currency)}</strong></span>
            <span>Tax: <strong>{formatCurrency(taxPreview, form.currency)}</strong></span>
            <span className="text-sm">Total: <strong>{formatCurrency(totalPreview, form.currency)}</strong></span>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Save Changes' : 'Create Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
