import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Radar,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { alertService } from '../services/alertService.js';
import { extractApiError } from '../services/api.js';
import { formatCurrency, formatDate, formatLabel } from '../utils/formatters.js';

const SEVERITY_BADGE = {
  high: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  medium: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

const STATUS_BADGE = {
  pending_review: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  confirmed_issue: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  false_positive: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  resolved: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
};

export default function Anomalies() {
  const { hasPermission } = useAuth();
  const canReview = hasPermission('anomalies:review');

  const [anomalies, setAnomalies] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState(null);
  const [reviewForm, setReviewForm] = useState({ reviewStatus: 'resolved', reviewNotes: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = statusFilter ? { reviewStatus: statusFilter } : {};
      const res = await alertService.listAnomalies(params);
      setAnomalies(res.data.anomalies);
      setPendingCount(res.data.pendingCount);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load anomalies.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleScan = async () => {
    setScanning(true);
    setError('');
    setMessage('');
    try {
      const res = await alertService.runScan();
      setMessage(
        `Scanned ${res.data.scannedTransactions} transactions. Found ${res.data.detectedTotal} pattern(s) (${res.data.newAlertsCreated} new alert(s) added).`
      );
      await load();
    } catch (err) {
      setError(extractApiError(err, 'Scan failed.'));
    } finally {
      setScanning(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      await alertService.reviewAnomaly(selected.id, reviewForm);
      setSelected(null);
      setMessage(`Updated review status for ${selected.transactionCode}.`);
      await load();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Anomaly Detection &amp; Review
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Explainable review alerts for unusual spending, duplicates, and unexpected vendors.
          </p>
        </div>
        <button
          type="button"
          onClick={handleScan}
          disabled={scanning}
          className="inline-flex w-fit items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />}
          {scanning ? 'Scanning Ledger...' : 'Run Anomaly Scan'}
        </button>
      </div>

      {/* Neutral Disclaimer */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <span>
          Automated anomaly flags are <strong>review alerts only</strong> — they highlight statistical outliers or duplicate patterns for human verification and never represent proof of fraud.
        </span>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: '', label: 'All Alerts' },
          { id: 'pending_review', label: `Pending Review (${pendingCount})` },
          { id: 'confirmed_issue', label: 'Confirmed Issues' },
          { id: 'false_positive', label: 'False Positives' },
          { id: 'resolved', label: 'Resolved' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setStatusFilter(t.id)}
            className={`border-b-2 px-4 py-2.5 text-xs font-medium transition ${
              statusFilter === t.id
                ? 'border-brand-600 text-brand-600 dark:border-brand-400 dark:text-brand-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-14 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" /> Loading alerts...
        </div>
      ) : anomalies.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          No anomaly alerts found. Click <strong>Run Anomaly Scan</strong> to analyze your ledger transactions.
        </div>
      ) : (
        <div className="space-y-3">
          {anomalies.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {formatLabel(a.anomalyType)}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${SEVERITY_BADGE[a.severity] || SEVERITY_BADGE.medium}`}>
                      {a.severity}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[a.reviewStatus] || STATUS_BADGE.pending_review}`}>
                      {formatLabel(a.reviewStatus)}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      Score: {(a.detectionScore * 100).toFixed(0)}%
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {a.explanation}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Ref: <code className="font-mono">{a.transactionCode || '—'}</code> · {a.counterparty || 'Unspecified'} · {formatDate(a.transactionDate)} ·{' '}
                    <strong>{formatCurrency(a.amount, a.currency)}</strong>
                  </p>
                  {a.reviewNotes && (
                    <p className="rounded-lg bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      Review note: {a.reviewNotes}
                    </p>
                  )}
                </div>

                {canReview && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(a);
                      setReviewForm({
                        reviewStatus: a.reviewStatus === 'pending_review' ? 'resolved' : a.reviewStatus,
                        reviewNotes: a.reviewNotes || '',
                      });
                    }}
                    className="w-fit shrink-0 rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Review Alert
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Review Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Review Alert ({selected.transactionCode})
              </h2>
              <button type="button" onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Review Decision
                </label>
                <select
                  value={reviewForm.reviewStatus}
                  onChange={(e) => setReviewForm({ ...reviewForm, reviewStatus: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="resolved">Resolved</option>
                  <option value="false_positive">False Positive (Expected)</option>
                  <option value="confirmed_issue">Confirmed Issue</option>
                  <option value="pending_review">Keep Pending Review</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Reviewer Notes
                </label>
                <textarea
                  rows={3}
                  value={reviewForm.reviewNotes}
                  onChange={(e) => setReviewForm({ ...reviewForm, reviewNotes: e.target.value })}
                  placeholder="Document verification findings..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
