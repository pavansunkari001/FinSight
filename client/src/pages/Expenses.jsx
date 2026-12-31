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
import { AlertCircle, ArrowDownRight, ArrowUpRight, Loader2, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { financeService } from '../services/financeService.js';
import { extractApiError } from '../services/api.js';
import DateRangeFilter from '../components/common/DateRangeFilter.jsx';
import { formatCompactCurrency, formatCurrency, formatLabel } from '../utils/formatters.js';

export default function Expenses() {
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
      const res = await financeService.getExpenses({ ...dateFilter, groupBy });
      setData(res.data);
      setCurrency(res.currency || organization?.currency || 'INR');
    } catch (err) {
      setError(extractApiError(err, 'Could not load expense analytics.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter, groupBy, organization?.currency]);

  useEffect(() => {
    load();
  }, [load]);

  const comp = data?.comparison;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Expense Intelligence
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Understand what drove spending changes across categories and vendors.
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
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" /> Analyzing expenses...
        </div>
      ) : (
        <>
          {/* Driver Explanation Banner */}
          <div className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 p-5 text-sm text-slate-800 dark:border-brand-900/60 dark:bg-brand-950/30 dark:text-slate-200">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand-600 dark:text-brand-400" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">
                Period Expense Driver Explanation ({data?.period?.label})
              </p>
              <p className="mt-1 text-xs leading-relaxed">
                {data?.driverSummary} Total spending:{' '}
                <strong>{formatCurrency(data?.totals?.totalExpenses, currency)}</strong> vs prior{' '}
                <strong>{formatCurrency(comp?.previousAmount, currency)}</strong>
                {comp?.percentageChange !== null && comp?.percentageChange !== undefined && (
                  <> ({comp.percentageChange > 0 ? '+' : ''}{comp.percentageChange.toFixed(1)}%)</>
                )}
                .
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Trend Chart */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                Expense Trend ({formatLabel(groupBy)})
              </h2>
              <div className="h-64">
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
                    <Bar dataKey="totalExpenses" name="Expenses" fill="#ef4444" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Vendor-wise Breakdown */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
                Top Vendors by Spend
              </h2>
              {(data?.byVendor || []).length === 0 ? (
                <p className="text-xs text-slate-500">No vendor expenses recorded in this period.</p>
              ) : (
                <div className="space-y-3">
                  {data.byVendor.slice(0, 8).map((v) => (
                    <div key={v.vendor}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {v.vendor}
                        </span>
                        <span className="whitespace-nowrap text-slate-600 dark:text-slate-400">
                          {formatCurrency(v.amount, currency)} ({v.sharePct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-rose-500" style={{ width: `${Math.min(100, v.sharePct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Category Comparison Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Category-wise Comparison (Current vs Previous Period)
              </h2>
            </div>
            {(data?.byCategory || []).length === 0 ? (
              <p className="p-6 text-xs text-slate-500">No expense categories to compare.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-6 py-3">Category</th>
                      <th className="px-6 py-3 text-right">Current Period</th>
                      <th className="px-6 py-3 text-right">Previous Period</th>
                      <th className="px-6 py-3 text-right">Change</th>
                      <th className="px-6 py-3 text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.byCategory.map((row) => (
                      <tr key={row.category}>
                        <td className="px-6 py-3 font-medium text-slate-900 dark:text-white">
                          {formatLabel(row.category)}
                        </td>
                        <td className="px-6 py-3 text-right font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(row.currentAmount, currency)}
                        </td>
                        <td className="px-6 py-3 text-right text-slate-500">
                          {formatCurrency(row.previousAmount, currency)}
                        </td>
                        <td className="px-6 py-3 text-right">
                          <span
                            className={`inline-flex items-center gap-0.5 font-medium ${
                              row.absoluteChange > 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : row.absoluteChange < 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-500'
                            }`}
                          >
                            {row.absoluteChange > 0 ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : row.absoluteChange < 0 ? (
                              <ArrowDownRight className="h-3.5 w-3.5" />
                            ) : null}
                            {row.absoluteChange > 0 ? '+' : ''}
                            {formatCurrency(row.absoluteChange, currency)}
                            {row.percentageChange !== null && row.percentageChange !== undefined
                              ? ` (${row.percentageChange.toFixed(1)}%)`
                              : ''}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right text-slate-500">
                          {row.sharePct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
