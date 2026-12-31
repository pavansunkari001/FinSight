import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { invoiceService } from '../services/invoiceService.js';
import { extractApiError } from '../services/api.js';
import InvoiceModal from '../components/invoices/InvoiceModal.jsx';
import { formatCurrency, formatDate, formatLabel } from '../utils/formatters.js';

const STATUS_BADGES = {
  paid: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  unpaid: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  partially_paid: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  overdue: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  draft: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  cancelled: 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
};

export default function Invoices() {
  const { organization, hasPermission } = useAuth();
  const canWrite = hasPermission('invoices:write');
  const canDelete = hasPermission('invoices:delete');
  const currency = organization?.currency || 'INR';

  const [tab, setTab] = useState('all'); // all | overdue | customers | suppliers
  const [summary, setSummary] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [parties, setParties] = useState([]);
  const [filters, setFilters] = useState({ q: '', direction: '', status: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const sumPromise = invoiceService.getSummary();
      if (tab === 'customers' || tab === 'suppliers') {
        const [sumRes, partyRes] = await Promise.all([
          sumPromise,
          invoiceService.getParties(tab === 'customers' ? 'sales' : 'purchase'),
        ]);
        setSummary(sumRes.data);
        setParties(partyRes.data.parties);
      } else if (tab === 'overdue') {
        const [sumRes, ovRes] = await Promise.all([sumPromise, invoiceService.getOverdue()]);
        setSummary(sumRes.data);
        setInvoices(ovRes.data.invoices);
      } else {
        const params = Object.fromEntries(
          Object.entries({ ...filters, limit: 50 }).filter(([, v]) => v !== '')
        );
        const [sumRes, listRes] = await Promise.all([sumPromise, invoiceService.list(params)]);
        setSummary(sumRes.data);
        setInvoices(listRes.data.invoices);
      }
    } catch (err) {
      setError(extractApiError(err, 'Failed to load invoices.'));
    } finally {
      setLoading(false);
    }
  }, [tab, filters]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (payload) => {
    if (editing?.id) await invoiceService.update(editing.id, payload);
    else await invoiceService.create(payload);
    setEditing(null);
    await load();
  };

  const handleMarkPaid = async (inv) => {
    try {
      await invoiceService.update(inv.id, { status: 'paid', amountPaid: String(inv.totalAmount) });
      await load();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleDelete = async (inv) => {
    if (!window.confirm(`Delete invoice ${inv.invoiceNumber}?`)) return;
    try {
      await invoiceService.remove(inv.id);
      await load();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Invoice Management
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Track customer receivables, supplier payables, and overdue balances.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" /> Create Invoice
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Outstanding Receivables" value={formatCurrency(summary?.outstandingReceivables, currency)} />
        <SummaryCard label="Outstanding Payables" value={formatCurrency(summary?.outstandingPayables, currency)} />
        <SummaryCard
          label={`Overdue (${summary?.overdueCount || 0})`}
          value={formatCurrency(summary?.overdueAmount, currency)}
          danger={(summary?.overdueCount || 0) > 0}
        />
        <SummaryCard label="Paid Invoices" value={String(summary?.paidCount || 0)} />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: 'all', label: 'All Invoices' },
          { id: 'overdue', label: `Overdue (${summary?.overdueCount || 0})` },
          { id: 'customers', label: 'Customers' },
          { id: 'suppliers', label: 'Suppliers' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              tab === t.id
                ? 'border-brand-600 text-brand-600 dark:border-brand-400 dark:text-brand-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'all' && (
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              placeholder="Search invoice # or party..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <select
            value={filters.direction}
            onChange={(e) => setFilters({ ...filters, direction: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">Sales &amp; Purchase</option>
            <option value="sales">Sales (Receivable)</option>
            <option value="purchase">Purchase (Payable)</option>
          </select>
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="unpaid">Unpaid</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="overdue">Overdue</option>
            <option value="paid">Paid</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" /> Loading...
          </div>
        ) : tab === 'customers' || tab === 'suppliers' ? (
          parties.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">No {tab} found yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase tracking-wider text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-6 py-3">Name</th>
                    <th className="px-6 py-3 text-right">Invoices</th>
                    <th className="px-6 py-3 text-right">Total Billed</th>
                    <th className="px-6 py-3 text-right">Outstanding</th>
                    <th className="px-6 py-3 text-right">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {parties.map((p) => (
                    <tr key={p.name}>
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-900 dark:text-white">{p.name}</p>
                        {p.email && <p className="text-[11px] text-slate-500">{p.email}</p>}
                      </td>
                      <td className="px-6 py-3.5 text-right">{p.invoiceCount}</td>
                      <td className="px-6 py-3.5 text-right font-medium">{formatCurrency(p.totalBilled, currency)}</td>
                      <td className="px-6 py-3.5 text-right">{formatCurrency(p.outstandingBalance, currency)}</td>
                      <td className={`px-6 py-3.5 text-right font-semibold ${p.overdueCount > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                        {p.overdueCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : invoices.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">
            {tab === 'overdue' ? 'Great! No overdue invoices.' : 'No invoices found.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase tracking-wider text-slate-500 dark:bg-slate-800/60">
                <tr>
                  <th className="px-5 py-3">Invoice #</th>
                  <th className="px-5 py-3">Party</th>
                  <th className="px-5 py-3">Due Date</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3 text-right">Balance Due</th>
                  {(canWrite || canDelete) && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <p className="font-mono font-semibold text-slate-900 dark:text-white">{inv.invoiceNumber}</p>
                      <p className="text-[10px] uppercase text-slate-400">{inv.direction}</p>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-800 dark:text-slate-200">
                      {inv.partyName}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <p className="text-slate-700 dark:text-slate-300">{formatDate(inv.dueDate)}</p>
                      {inv.isOverdue && (
                        <p className="text-[10px] font-medium text-rose-600">
                          {inv.daysOverdue} day(s) overdue
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`rounded-full px-2 py-0.5 font-medium ${STATUS_BADGES[inv.status] || STATUS_BADGES.unpaid}`}>
                        {formatLabel(inv.status)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-medium">
                      {formatCurrency(inv.totalAmount, inv.currency)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold">
                      {formatCurrency(inv.balanceDue, inv.currency)}
                    </td>
                    {(canWrite || canDelete) && (
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canWrite && inv.balanceDue > 0 && inv.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => handleMarkPaid(inv)}
                              title="Mark Paid"
                              className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditing(inv);
                                setModalOpen(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-brand-600 dark:hover:bg-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(inv)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <InvoiceModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSubmit={handleSave}
        initialData={editing}
        defaultCurrency={currency}
      />
    </div>
  );
}

function SummaryCard({ label, value, danger = false }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-2 text-lg font-semibold ${danger ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
        {value}
      </p>
    </div>
  );
}
