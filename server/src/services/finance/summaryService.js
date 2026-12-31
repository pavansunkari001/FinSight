import mongoose from 'mongoose';
import { Transaction } from '../../models/Transaction.js';
import { getInvoiceSummaryStats } from './invoiceService.js';
import { formatMonthKey, resolveDateRange } from '../../utils/dateRanges.js';
import {
  calculateGrowth,
  minorToNumber,
  toDecimalString,
  toMinorUnits,
} from '../../utils/money.js';

export const getFinancialSummary = async (organizationId, options = {}) => {
  const range = resolveDateRange(options);
  const orgObjectId = new mongoose.Types.ObjectId(organizationId);
  const sixMonthsAgo = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 5, 1)
  );

  const [currentTxns, prevTxns, allTimeTxns, trendTxns, recentTxns, invoiceStats] = await Promise.all([
    Transaction.find({
      organizationId: orgObjectId,
      transactionDate: { $gte: range.start, $lte: range.end },
    }).lean(),
    range.previousStart
      ? Transaction.find({
          organizationId: orgObjectId,
          transactionDate: { $gte: range.previousStart, $lte: range.previousEnd },
        }).lean()
      : Promise.resolve([]),
    Transaction.find({ organizationId: orgObjectId }).select('type amount').lean(),
    Transaction.find({
      organizationId: orgObjectId,
      transactionDate: { $gte: sixMonthsAgo, $lte: new Date() },
    })
      .sort({ transactionDate: 1 })
      .lean(),
    Transaction.find({ organizationId: orgObjectId })
      .sort({ transactionDate: -1, createdAt: -1 })
      .limit(8)
      .lean(),
    getInvoiceSummaryStats(organizationId),
  ]);

  let incomeMinor = 0n;
  let refundMinor = 0n;
  let expenseMinor = 0n;
  const expenseByCat = new Map();

  for (const tx of currentTxns) {
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') incomeMinor += amt;
    else if (tx.type === 'refund') refundMinor += amt;
    else if (tx.type === 'expense') {
      expenseMinor += amt;
      expenseByCat.set(tx.category, (expenseByCat.get(tx.category) || 0n) + amt);
    }
  }

  let prevIncomeMinor = 0n;
  let prevRefundMinor = 0n;
  let prevExpenseMinor = 0n;
  for (const tx of prevTxns) {
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') prevIncomeMinor += amt;
    else if (tx.type === 'refund') prevRefundMinor += amt;
    else if (tx.type === 'expense') prevExpenseMinor += amt;
  }

  const netRevenueMinor = incomeMinor - refundMinor;
  const prevNetRevenueMinor = prevIncomeMinor - prevRefundMinor;
  const netProfitMinor = netRevenueMinor - expenseMinor;
  const prevNetProfitMinor = prevNetRevenueMinor - prevExpenseMinor;

  // All-time cash balance = cumulative income - refunds - expenses
  let cashBalanceMinor = 0n;
  for (const tx of allTimeTxns) {
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') cashBalanceMinor += amt;
    else if (tx.type === 'refund' || tx.type === 'expense') cashBalanceMinor -= amt;
  }

  const revenueGrowth = calculateGrowth(netRevenueMinor, prevNetRevenueMinor);
  const expenseGrowth = calculateGrowth(expenseMinor, prevExpenseMinor);
  const profitGrowth = calculateGrowth(netProfitMinor, prevNetProfitMinor);

  const profitMarginPct =
    netRevenueMinor > 0n
      ? Number((netProfitMinor * 10000n) / netRevenueMinor) / 100
      : null;

  // Monthly revenue vs expense vs profit trend (last 6 months)
  const monthlyMap = new Map();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - i, 1));
    const key = formatMonthKey(d);
    monthlyMap.set(key, { month: key, revenue: 0n, refunds: 0n, expenses: 0n });
  }

  for (const tx of trendTxns) {
    const key = formatMonthKey(tx.transactionDate);
    const entry = monthlyMap.get(key) || { month: key, revenue: 0n, refunds: 0n, expenses: 0n };
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') entry.revenue += amt;
    else if (tx.type === 'refund') entry.refunds += amt;
    else if (tx.type === 'expense') entry.expenses += amt;
    monthlyMap.set(key, entry);
  }

  const monthlyTrend = [...monthlyMap.values()].map((m) => {
    const netRev = m.revenue - m.refunds;
    const profit = netRev - m.expenses;
    return {
      month: m.month,
      revenue: minorToNumber(netRev),
      expenses: minorToNumber(m.expenses),
      profit: minorToNumber(profit),
    };
  });

  const expenseDistribution = [...expenseByCat.entries()]
    .map(([category, minor]) => ({
      category,
      amount: minorToNumber(minor),
      sharePct:
        expenseMinor > 0n ? Number((minor * 10000n) / expenseMinor) / 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Deterministic evidence-based insights (no hallucinated LLM arithmetic)
  const insights = [];
  if (currentTxns.length === 0) {
    insights.push({
      type: 'info',
      title: 'No Transactions in Selected Period',
      detail: 'Add transactions or import a CSV file to generate live revenue, expense, and cash-flow insights.',
    });
  } else {
    if (netProfitMinor >= 0n) {
      insights.push({
        type: 'positive',
        title: 'Profitable Period',
        detail: `Net profit is ${toDecimalString(netProfitMinor)}${profitMarginPct !== null ? ` (${profitMarginPct.toFixed(1)}% margin)` : ''} across ${currentTxns.length} transaction(s).`,
      });
    } else {
      insights.push({
        type: 'warning',
        title: 'Operating Deficit Detected',
        detail: `Expenses exceeded net revenue by ${toDecimalString(-netProfitMinor)} during ${range.label}. Review top expense categories.`,
      });
    }

    if (expenseDistribution.length > 0) {
      const top = expenseDistribution[0];
      insights.push({
        type: 'info',
        title: `Largest Expense: ${top.category.charAt(0).toUpperCase() + top.category.slice(1)}`,
        detail: `${top.category} accounts for ${top.sharePct.toFixed(1)}% of total expenses (${top.amount.toFixed(2)}) in this period.`,
      });
    }

    if (expenseGrowth.percentageChange !== null && expenseGrowth.percentageChange >= 15) {
      insights.push({
        type: 'warning',
        title: 'Expense Spike Alert',
        detail: `Expenses rose by ${expenseGrowth.percentageChange.toFixed(1)}% compared to the prior period. Open Expense Intelligence for category drivers.`,
      });
    }
  }

  if (invoiceStats.overdueCount > 0) {
    insights.push({
      type: 'warning',
      title: `${invoiceStats.overdueCount} Overdue Invoice${invoiceStats.overdueCount > 1 ? 's' : ''}`,
      detail: `Total overdue balance is ${invoiceStats.overdueAmount.toFixed(2)}. Follow up in Invoices → Overdue.`,
    });
  }

  return {
    period: {
      key: range.period,
      label: range.label,
      startDate: range.start.toISOString(),
      endDate: range.end.toISOString(),
    },
    kpis: {
      totalRevenue: minorToNumber(netRevenueMinor),
      grossIncome: minorToNumber(incomeMinor),
      refunds: minorToNumber(refundMinor),
      totalExpenses: minorToNumber(expenseMinor),
      netProfit: minorToNumber(netProfitMinor),
      profitMarginPct,
      cashBalance: minorToNumber(cashBalanceMinor),
      transactionCount: currentTxns.length,
      outstandingInvoices: invoiceStats.outstandingCount,
      outstandingReceivables: invoiceStats.outstandingReceivables,
      outstandingPayables: invoiceStats.outstandingPayables,
      overdueInvoices: invoiceStats.overdueCount,
      overdueAmount: invoiceStats.overdueAmount,
      revenueGrowth,
      expenseGrowth,
      profitGrowth,
    },
    monthlyTrend,
    expenseDistribution,
    recentTransactions: recentTxns.map((tx) => {
      const str = toDecimalString(tx.amount);
      return {
        id: tx._id.toString(),
        transactionId: tx.transactionId,
        type: tx.type,
        amount: Number(str),
        amountDecimal: str,
        currency: tx.currency,
        category: tx.category,
        counterparty: tx.counterparty || '',
        description: tx.description || '',
        transactionDate: tx.transactionDate,
        paymentMethod: tx.paymentMethod,
      };
    }),
    insights,
  };
};
