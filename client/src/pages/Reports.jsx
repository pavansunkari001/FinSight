import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { reportService } from '../services/reportService.js';
import { extractApiError } from '../services/api.js';
import { formatCurrency, formatDate, formatLabel } from '../utils/formatters.js';

const REPORT_TYPES = [
  'monthly',
  'quarterly',
  'annual',
  'revenue',
  'expense',
  'profit_loss',
  'cash_flow',
  'invoice_summary',
  'anomaly_summary',
];

export default function Reports() {
  const { hasPermission } = useAuth();
  const canGenerate = hasPermission('reports:generate');

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ reportType: 'monthly', period: 'this_month', title: '' });
  const [preview, setPreview] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await reportService.list();
      setReports(res.data.reports);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load reports.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    setError('');
    setSuccess('');
    try {
      const res = await reportService.generate(form);
      setSuccess(`Generated "${res.data.report.title}". Ready to preview or export as PDF/CSV.`);
      setForm({ ...form, title: '' });
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Failed to generate report.'));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Financial Report Generator
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Authoritative backend-calculated reports with AI executive narrative, PDF, and CSV exports.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {canGenerate && (
        <form
          onSubmit={handleGenerate}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4"
        >
          <select
            value={form.reportType}
            onChange={(e) => setForm({ ...form, reportType: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {REPORT_TYPES.map((t) => (
              <option key={t} value={t}>
                {formatLabel(t)} Report
              </option>
            ))}
          </select>
          <select
            value={form.period}
            onChange={(e) => setForm({ ...form, period: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="this_month">This Month</option>
            <option value="last_month">Last Month</option>
            <option value="this_quarter">This Quarter</option>
            <option value="this_year">This Year</option>
            <option value="all_time">All Time</option>
          </select>
          <input
            placeholder="Custom title (optional)"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {generating ? 'Generating...' : 'Generate Report'}
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="flex items-center justify-center p-12 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" /> Loading reports...
          </div>
        ) : reports.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <FileSpreadsheet className="mx-auto mb-2 h-7 w-7 text-slate-400" />
            No reports generated yet. Generate your first financial report above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase tracking-wider text-slate-500 dark:bg-slate-800/60">
                <tr>
                  <th className="px-5 py-3">Report Title</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Period</th>
                  <th className="px-5 py-3">Generated</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {reports.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-white">{r.title}</td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">{formatLabel(r.reportType)}</td>
                    <td className="px-5 py-3.5 text-slate-500">{r.periodLabel}</td>
                    <td className="px-5 py-3.5 text-slate-500">{formatDate(r.createdAt)}</td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreview(r)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </button>
                        <button
                          type="button"
                          onClick={() => reportService.download(r, 'pdf')}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1 font-medium text-white hover:bg-brand-700"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => reportService.download(r, 'csv')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                        >
                          CSV
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Report Preview Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">{preview.title}</h2>
                <p className="text-xs text-slate-500">{preview.periodLabel} · {preview.currency}</p>
              </div>
              <button type="button" onClick={() => setPreview(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
              <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-4 leading-relaxed text-slate-800 dark:border-brand-900/60 dark:bg-brand-950/30 dark:text-slate-200">
                <p className="mb-1 font-semibold">Executive Summary</p>
                {preview.aiNarrative}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-slate-500">Net Revenue</p>
                  <p className="mt-1 text-base font-semibold">{formatCurrency(preview.sections.revenueSummary.netRevenue, preview.currency)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-slate-500">Total Expenses</p>
                  <p className="mt-1 text-base font-semibold">{formatCurrency(preview.sections.expenseSummary.totalExpenses, preview.currency)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-slate-500">Net Profit</p>
                  <p className="mt-1 text-base font-semibold">{formatCurrency(preview.sections.netProfit.amount, preview.currency)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-slate-500">Cash Balance</p>
                  <p className="mt-1 text-base font-semibold">{formatCurrency(preview.sections.cashFlowAnalysis.cashBalance, preview.currency)}</p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="font-semibold">Expense Driver Analysis</p>
                <p className="mt-1 text-slate-600 dark:text-slate-400">{preview.sections.expenseSummary.driverSummary}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
