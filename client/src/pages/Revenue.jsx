import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, Loader2, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { financeService } from '../services/financeService.js';
import { extractApiError } from '../services/api.js';
import DateRangeFilter from '../components/common/DateRangeFilter.jsx';
import { formatCompactCurrency, formatCurrency, formatLabel } from '../utils/formatters.js';

export default function Revenue() {
  const { organization } = useAuth();
  const [dateFilter, setDateFilter] = useState({ period: 'this_month', startDate: '', endDate: '' });
  const [groupBy, setGroupBy] = useState('month');
  const [data, setData] = useState(null);
  const [currency, setCurrency] = useState(organization?.currency || 'INR');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (dateFilter.period === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    setLoading(true);
    setError('');
    try {
      const res = await financeService.getRevenue({ ...dateFilter, groupBy });
      setData(res.data);
      setCurrency(res.currency || organization?.currency || 'INR');
    } catch (err) {
      setError(extractApiError(err, 'Could not load revenue analytics.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter, groupBy, organization?.currency]);

  useEffect(() => {
    load();
  }, [load]);

  const g = data?.growth;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Revenue Analytics
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Growth comparisons, customer-wise revenue, and category performance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="month">Monthly</option>
            <option value="quarter">Quarterly</option>
            <option value="year">Annual</option>
          </select>
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-16 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" /> Loading revenue analytics...
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Net Revenue" value={formatCurrency(data?.totals?.netRevenue, currency)} sub={g?.explanation} />
            <Stat
              label="Gross Income / Refunds"
              value={formatCurrency(data?.totals?.grossIncome, currency)}
              sub={`Refunds: ${formatCurrency(data?.totals?.refunds, currency)}`}
            />
            <Stat
              label="Revenue Growth %"
              value={
                g?.percentageChange !== null && g?.percentageChange !== undefined
                  ? `${g.percentageChange > 0 ? '+' : ''}${g.percentageChange.toFixed(2)}%`
                  : 'N/A'
              }
              sub={`Previous: ${formatCurrency(g?.previousAmount, currency)}`}
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Revenue Trend ({formatLabel(groupBy)})
              </h2>
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.trend || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="#94a3b8"
                    tickFormatter={(v) => formatCompactCurrency(v, currency)}
                  />
                  <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                  <Bar dataKey="netRevenue" name="Net Revenue" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                Customer-wise Revenue
              </h2>
              {(data?.byCustomer || []).length === 0 ? (
                <p className="text-xs text-slate-500">No income transactions in this period.</p>
              ) : (
                <div className="space-y-3">
                  {data.byCustomer.map((c) => (
                    <div key={c.customer}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{c.customer}</span>
                        <span className="text-slate-600 dark:text-slate-400">
                          {formatCurrency(c.amount, currency)} ({c.sharePct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, c.sharePct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                Revenue by Category
              </h2>
              {(data?.byCategory || []).length === 0 ? (
                <p className="text-xs text-slate-500">No revenue categories in this period.</p>
              ) : (
                <div className="space-y-3">
                  {data.byCategory.map((c) => (
                    <div key={c.category} className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs last:border-0 dark:border-slate-800">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {formatLabel(c.category)}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(c.amount, currency)} ({c.sharePct.toFixed(1)}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">{value}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub}</p>
    </div>
  );
}
