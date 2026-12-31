import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Bell, CheckCheck, CheckCircle2, Loader2 } from 'lucide-react';
import { alertService } from '../services/alertService.js';
import { extractApiError } from '../services/api.js';
import { formatLabel } from '../utils/formatters.js';

const SEV_STYLE = {
  critical: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  warning: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  info: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
};

export default function Notifications() {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (sync = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await alertService.listNotifications({
        unreadOnly: unreadOnly ? 'true' : 'false',
        ...(sync ? { sync: 'true' } : {}),
      });
      setItems(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    load(true);
  }, [load]);

  const handleMarkRead = async (id) => {
    try {
      await alertService.markRead(id);
      await load(false);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleMarkAll = async () => {
    try {
      await alertService.markAllRead();
      await load(false);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Notifications &amp; Alerts
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {unreadCount} unread alert(s) across overdue invoices, anomalies, and processing events.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUnreadOnly((v) => !v)}
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              unreadOnly
                ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {unreadOnly ? 'Showing Unread' : 'Unread Only'}
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              <CheckCheck className="h-4 w-4" /> Mark All Read
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-14 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" /> Loading alerts...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          <Bell className="mx-auto mb-2 h-7 w-7 text-slate-400" />
          All caught up — no notifications to display.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {items.map((n) => (
            <div
              key={n.id}
              className={`flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between ${
                !n.isRead ? 'bg-brand-50/30 dark:bg-brand-950/10' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {!n.isRead && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {n.title}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${SEV_STYLE[n.severity] || SEV_STYLE.info}`}>
                    {formatLabel(n.type)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{n.message}</p>
                <p className="text-[11px] text-slate-400">
                  {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(n.id)}
                  className="inline-flex w-fit shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
