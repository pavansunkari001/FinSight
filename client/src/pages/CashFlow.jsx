import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, Info, Loader2, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { financeService } from '../services/financeService.js';
import { extractApiError } from '../services/api.js';
import DateRangeFilter from '../components/common/DateRangeFilter.jsx';
import { formatCompactCurrency, formatCurrency } from '../utils/formatters.js';

export default function CashFlow() {
  const { organization } = useAuth();
  const [dateFilter, setDateFilter] = useState({ period: 'this_month', startDate: '', endDate: '' });
  const [data, setData] = useState(null);
  const [currency, setCurrency] = useState(organization?.currency || 'INR');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (dateFilter.period === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    setLoading(true);
    setError('');
    try {
      const res = await financeService.getCashFlow(dateFilter);
      setData(res.data);
      setCurrency(res.currency || organization?.currency || 'INR');
    } catch (err) {
      setError(extractApiError(err, 'Failed to load cash-flow intelligence.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter, organization?.currency]);

  useEffect(() => {
    load();
  }, [load]);

  const t = data?.totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Cash-Flow Intelligence
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Historical inflows/outflows, open receivables/payables, and baseline statistical projections.
          </p>
        </div>
        <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-16 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" /> Calculating cash flow...
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card label="Total Cash Inflow" value={formatCurrency(t?.totalInflow, currency)} positive />
            <Card label="Total Cash Outflow" value={formatCurrency(t?.totalOutflow, currency)} />
            <Card label="Net Cash Flow" value={formatCurrency(t?.netCashFlow, currency)} positive={(t?.netCashFlow || 0) >= 0} />
            <Card label="Cash Balance (All-Time)" value={formatCurrency(t?.cashBalance, currency)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Card label="Outstanding Receivables" value={formatCurrency(t?.outstandingReceivables, currency)} />
            <Card label="Upcoming Payables" value={formatCurrency(t?.upcomingPayables, currency)} />
            <Card label="Overdue Amount" value={formatCurrency(t?.overdueAmount, currency)} />
          </div>

          {/* Historical Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <Wallet className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Monthly Cash Inflow vs Outflow (6 Months)
              </h2>
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.monthlyTrend || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="#94a3b8"
                    tickFormatter={(v) => formatCompactCurrency(v, currency)}
                  />
                  <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                  <Legend />
                  <Bar dataKey="inflow" name="Inflow" fill="#10b981" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="outflow" name="Outflow" fill="#ef4444" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Statistical Baseline Forecast */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  3-Month Projected Cash Position (Statistical Baseline Estimate)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {data?.forecast?.disclaimer}
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase tracking-wider text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-2.5">Month (Estimate)</th>
                    <th className="px-4 py-2.5 text-right">Est. Inflow</th>
                    <th className="px-4 py-2.5 text-right">Est. Outflow</th>
                    <th className="px-4 py-2.5 text-right">Est. Net Change</th>
                    <th className="px-4 py-2.5 text-right">Est. Ending Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(data?.forecast?.months || []).map((m) => (
                    <tr key={m.month}>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {m.month} <span className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">Estimate</span>
                      </td>
                      <td className="px-4 py-3 text-right">{formatCurrency(m.projectedInflow, currency)}</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(m.projectedOutflow, currency)}</td>
                      <td className="px-4 py-3 text-right font-medium">{formatCurrency(m.projectedNetCashFlow, currency)}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatCurrency(m.estimatedEndingBalance, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="mt-4 list-disc space-y-1 pl-5 text-[11px] text-slate-500 dark:text-slate-400">
              {(data?.forecast?.assumptions || []).map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function Card({ label, value, positive = false }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-2 text-lg font-semibold ${positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
        {value}
      </p>
    </div>
  );
}
