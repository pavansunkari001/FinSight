import mongoose from 'mongoose';
import { Transaction } from '../../models/Transaction.js';
import { getInvoiceSummaryStats } from './invoiceService.js';
import { formatMonthKey, resolveDateRange } from '../../utils/dateRanges.js';
import { minorToNumber, toMinorUnits } from '../../utils/money.js';

const addMonthsUtc = (date, offset) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));

/**
 * Pure statistical baseline forecast helper (trailing average).
 * Never presents estimates as guaranteed future cash.
 */
export const buildCashFlowForecast = (monthlySeries = [], currentBalanceMinor = 0n, horizonMonths = 3) => {
  const activeMonths = monthlySeries.filter((m) => m.inflow > 0 || m.outflow > 0);
  const sampleSize = activeMonths.length;

  const avgInflow = sampleSize
    ? activeMonths.reduce((s, m) => s + m.inflow, 0) / sampleSize
    : 0;
  const avgOutflow = sampleSize
    ? activeMonths.reduce((s, m) => s + m.outflow, 0) / sampleSize
    : 0;
  const avgNet = avgInflow - avgOutflow;

  let runningBalance = minorToNumber(currentBalanceMinor);
  const forecast = [];
  const baseDate = new Date();

  for (let i = 1; i <= horizonMonths; i += 1) {
    const month = formatMonthKey(addMonthsUtc(baseDate, i));
    runningBalance += avgNet;
    forecast.push({
      month,
      projectedInflow: Number(avgInflow.toFixed(2)),
      projectedOutflow: Number(avgOutflow.toFixed(2)),
      projectedNetCashFlow: Number(avgNet.toFixed(2)),
      estimatedEndingBalance: Number(runningBalance.toFixed(2)),
      isEstimate: true,
    });
  }

  return {
    method: 'trailing_monthly_average',
    sampleMonthsUsed: sampleSize,
    assumptions: [
      sampleSize > 0
        ? `Based on the simple average of ${sampleSize} active historical month(s) of ledger transactions.`
        : 'Insufficient historical transaction data; projections default to 0.00.',
      'Does not guarantee future revenue collection timing, unexpected expenses, or tax liabilities.',
      'Open receivables and payables are reported separately so you can apply manual collection assumptions.',
    ],
    disclaimer:
      'All projected values are statistical baseline estimates only, NOT guaranteed future cash positions.',
    months: forecast,
  };
};

export const getCashFlowIntelligence = async (organizationId, options = {}) => {
  const range = resolveDateRange(options);
  const orgObjectId = new mongoose.Types.ObjectId(organizationId);
  const sixMonthsAgo = addMonthsUtc(new Date(), -5);

  const [periodTxns, allTimeTxns, trendTxns, invoiceStats] = await Promise.all([
    Transaction.find({
      organizationId: orgObjectId,
      transactionDate: { $gte: range.start, $lte: range.end },
    }).lean(),
    Transaction.find({ organizationId: orgObjectId }).select('type amount').lean(),
    Transaction.find({
      organizationId: orgObjectId,
      transactionDate: { $gte: sixMonthsAgo, $lte: new Date() },
    })
      .sort({ transactionDate: 1 })
      .lean(),
    getInvoiceSummaryStats(organizationId),
  ]);

  let inflowMinor = 0n;
  let outflowMinor = 0n;
  for (const tx of periodTxns) {
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') inflowMinor += amt;
    else if (tx.type === 'expense' || tx.type === 'refund') outflowMinor += amt;
  }

  let balanceMinor = 0n;
  for (const tx of allTimeTxns) {
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') balanceMinor += amt;
    else if (tx.type === 'expense' || tx.type === 'refund') balanceMinor -= amt;
  }

  const monthlyMap = new Map();
  for (let i = 5; i >= 0; i -= 1) {
    const key = formatMonthKey(addMonthsUtc(new Date(), -i));
    monthlyMap.set(key, { month: key, inflow: 0n, outflow: 0n });
  }
  for (const tx of trendTxns) {
    const key = formatMonthKey(tx.transactionDate);
    const entry = monthlyMap.get(key) || { month: key, inflow: 0n, outflow: 0n };
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') entry.inflow += amt;
    else if (tx.type === 'expense' || tx.type === 'refund') entry.outflow += amt;
    monthlyMap.set(key, entry);
  }

  const monthlyTrend = [...monthlyMap.values()].map((m) => ({
    month: m.month,
    inflow: minorToNumber(m.inflow),
    outflow: minorToNumber(m.outflow),
    netCashFlow: minorToNumber(m.inflow - m.outflow),
  }));

  const forecast = buildCashFlowForecast(monthlyTrend, balanceMinor, 3);

  return {
    period: {
      key: range.period,
      label: range.label,
      startDate: range.start.toISOString(),
      endDate: range.end.toISOString(),
    },
    totals: {
      totalInflow: minorToNumber(inflowMinor),
      totalOutflow: minorToNumber(outflowMinor),
      netCashFlow: minorToNumber(inflowMinor - outflowMinor),
      cashBalance: minorToNumber(balanceMinor),
      outstandingReceivables: invoiceStats.outstandingReceivables,
      upcomingPayables: invoiceStats.outstandingPayables,
      overdueAmount: invoiceStats.overdueAmount,
    },
    monthlyTrend,
    forecast,
  };
};
