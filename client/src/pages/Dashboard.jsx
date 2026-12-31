import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  DollarSign,
  Loader2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { financeService } from '../services/financeService.js';
import { extractApiError } from '../services/api.js';
import DateRangeFilter from '../components/common/DateRangeFilter.jsx';
import {
  CHART_COLORS,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatLabel,
} from '../utils/formatters.js';

export default function Dashboard() {
  const { organization } = useAuth();
  const [dateFilter, setDateFilter] = useState({ period: 'this_month', startDate: '', endDate: '' });
  const [data, setData] = useState(null);
  const [currency, setCurrency] = useState(organization?.currency || 'INR');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    if (dateFilter.period === 'custom' && (!dateFilter.startDate || !dateFilter.endDate)) return;
    setLoading(true);
    setError('');
    try {
      const res = await financeService.getSummary(dateFilter);
      setData(res.data);
      setCurrency(res.currency || organization?.currency || 'INR');
    } catch (err) {
      setError(extractApiError(err, 'Could not load dashboard metrics.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter, organization?.currency]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Financial Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Live backend-calculated performance for <strong>{organization?.name}</strong>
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
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" />
          Calculating financial summary...
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Net Revenue"
              value={formatCurrency(kpis?.totalRevenue, currency)}
              icon={TrendingUp}
              growth={kpis?.revenueGrowth}
              tone="emerald"
            />
            <KpiCard
              title="Total Expenses"
              value={formatCurrency(kpis?.totalExpenses, currency)}
              icon={TrendingDown}
              growth={kpis?.expenseGrowth}
              invertTrend
              tone="rose"
            />
            <KpiCard
              title="Net Profit"
              value={formatCurrency(kpis?.netProfit, currency)}
              icon={DollarSign}
              growth={kpis?.profitGrowth}
              subtitle={
                kpis?.profitMarginPct !== null && kpis?.profitMarginPct !== undefined
                  ? `Margin: ${kpis.profitMarginPct.toFixed(1)}%`
                  : 'No revenue baseline'
              }
              tone={kpis?.netProfit >= 0 ? 'brand' : 'rose'}
            />
            <KpiCard
              title="Cash Balance (All-Time)"
              value={formatCurrency(kpis?.cashBalance, currency)}
              icon={Wallet}
              subtitle={`${kpis?.transactionCount || 0} txn(s) in period`}
              tone="slate"
            />
          </div>

          {/* Charts Row */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Revenue vs Expenses Area Chart */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Revenue vs Expenses (6-Month Trend)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Computed from authoritative Decimal128 ledger records
                  </p>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.monthlyTrend || []}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      stroke="#94a3b8"
                      tickFormatter={(v) => formatCompactCurrency(v, currency)}
                    />
                    <Tooltip
                      formatter={(val, name) => [formatCurrency(val, currency), formatLabel(name)]}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#10b981"
                      strokeWidth={2}
                      fill="url(#revGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="expenses"
                      stroke="#ef4444"
                      strokeWidth={2}
                      fill="url(#expGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Expense Distribution Pie Chart */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Expense Distribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Breakdown by category ({data?.period?.label})
              </p>

              {(data?.expenseDistribution || []).length === 0 ? (
                <div className="flex h-64 items-center justify-center text-xs text-slate-500">
                  No expenses in selected period.
                </div>
              ) : (
                <>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.expenseDistribution}
                          dataKey="amount"
                          nameKey="category"
                          innerRadius={48}
                          outerRadius={76}
                          paddingAngle={2}
                        >
                          {data.expenseDistribution.map((entry, idx) => (
                            <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val, name) => [formatCurrency(val, currency), formatLabel(name)]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {data.expenseDistribution.slice(0, 5).map((item, idx) => (
                      <li key={item.category} className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          {formatLabel(item.category)}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-white">
                          {item.sharePct.toFixed(1)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>

          {/* Recent Transactions + Insights */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Recent Transactions */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Recent Transactions
                </h2>
                <Link
                  to="/transactions"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                >
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {(data?.recentTransactions || []).length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No transactions yet. Add one or import a CSV in the Transactions page.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                      <tr>
                        <th className="px-6 py-3">Date</th>
                        <th className="px-6 py-3">Counterparty / Description</th>
                        <th className="px-6 py-3">Category</th>
                        <th className="px-6 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {data.recentTransactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="whitespace-nowrap px-6 py-3 text-slate-500">
                            {formatDate(tx.transactionDate)}
                          </td>
                          <td className="px-6 py-3">
                            <p className="font-medium text-slate-900 dark:text-white">
                              {tx.counterparty || formatLabel(tx.category)}
                            </p>
                            <p className="truncate text-[11px] text-slate-500 max-w-xs">
                              {tx.description || tx.transactionId}
                            </p>
                          </td>
                          <td className="px-6 py-3">
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {formatLabel(tx.category)}
                            </span>
                          </td>
                          <td
                            className={`whitespace-nowrap px-6 py-3 text-right font-semibold ${
                              tx.type === 'income'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : tx.type === 'expense' || tx.type === 'refund'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : tx.type === 'expense' || tx.type === 'refund' ? '-' : ''}
                            {formatCurrency(tx.amount, tx.currency || currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Evidence-Based Insights */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Financial Insights
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Deterministic observations from your records
              </p>

              <div className="mt-4 space-y-3">
                {(data?.insights || []).map((insight, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl border p-3.5 text-xs ${
                      insight.type === 'positive'
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                        : insight.type === 'warning'
                          ? 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200'
                          : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      {insight.type === 'positive' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : insight.type === 'warning' ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {insight.title}
                    </div>
                    <p className="mt-1 leading-relaxed opacity-90">{insight.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({ title, value, icon: Icon, growth, subtitle, invertTrend = false, tone = 'brand' }) {
  const iconTone = {
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400',
    brand: 'bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300',
    slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  }[tone];

  const pct = growth?.percentageChange;
  const isPositive = pct !== null && pct !== undefined && pct > 0;
  const isGood = invertTrend ? !isPositive : isPositive;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</span>
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconTone}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-3 text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
        {value}
      </p>
      <div className="mt-2 flex items-center gap-1.5 text-xs">
        {pct !== null && pct !== undefined ? (
          <span
            className={`inline-flex items-center gap-0.5 font-medium ${
              pct === 0
                ? 'text-slate-500'
                : isGood
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {pct >= 0 ? (
              <ArrowUpRight className="h-3.5 w-3.5" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" />
            )}
            {Math.abs(pct).toFixed(1)}% vs prior
          </span>
        ) : growth?.status === 'no_prior_baseline' ? (
          <span className="text-slate-500">No prior-period baseline</span>
        ) : (
          <span className="text-slate-500">{subtitle || '—'}</span>
        )}
      </div>
    </div>
  );
}
