import mongoose from 'mongoose';
import { Transaction } from '../../models/Transaction.js';
import { formatMonthKey, resolveDateRange } from '../../utils/dateRanges.js';
import { calculateGrowth, minorToNumber, toMinorUnits } from '../../utils/money.js';

const getQuarterKey = (date) => {
  const d = new Date(date);
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
};

const getYearKey = (date) => String(new Date(date).getUTCFullYear());

const bucketKey = (date, groupBy) => {
  if (groupBy === 'quarter') return getQuarterKey(date);
  if (groupBy === 'year') return getYearKey(date);
  return formatMonthKey(date);
};

export const getRevenueAnalytics = async (organizationId, options = {}) => {
  const range = resolveDateRange(options);
  const groupBy = options.groupBy || 'month';
  const orgObjectId = new mongoose.Types.ObjectId(organizationId);

  const [currentTxns, prevTxns, trendTxns] = await Promise.all([
    Transaction.find({
      organizationId: orgObjectId,
      type: { $in: ['income', 'refund'] },
      transactionDate: { $gte: range.start, $lte: range.end },
    }).lean(),
    range.previousStart
      ? Transaction.find({
          organizationId: orgObjectId,
          type: { $in: ['income', 'refund'] },
          transactionDate: { $gte: range.previousStart, $lte: range.previousEnd },
        }).lean()
      : Promise.resolve([]),
    // Trailing 12 months trend for clean chart context
    Transaction.find({
      organizationId: orgObjectId,
      type: { $in: ['income', 'refund'] },
      transactionDate: {
        $gte: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 11, 1)),
        $lte: new Date(),
      },
    })
      .sort({ transactionDate: 1 })
      .lean(),
  ]);

  let grossIncomeMinor = 0n;
  let refundsMinor = 0n;
  const byCustomer = new Map();
  const byCategory = new Map();

  for (const tx of currentTxns) {
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') {
      grossIncomeMinor += amt;
      const customer = tx.counterparty?.trim() || 'Unspecified Customer';
      byCustomer.set(customer, (byCustomer.get(customer) || 0n) + amt);
      byCategory.set(tx.category, (byCategory.get(tx.category) || 0n) + amt);
    } else if (tx.type === 'refund') {
      refundsMinor += amt;
    }
  }

  let prevGrossMinor = 0n;
  let prevRefundsMinor = 0n;
  for (const tx of prevTxns) {
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') prevGrossMinor += amt;
    if (tx.type === 'refund') prevRefundsMinor += amt;
  }

  const netRevenueMinor = grossIncomeMinor - refundsMinor;
  const prevNetRevenueMinor = prevGrossMinor - prevRefundsMinor;
  const growth = calculateGrowth(netRevenueMinor, prevNetRevenueMinor);

  const trendMap = new Map();
  for (const tx of trendTxns) {
    const key = bucketKey(tx.transactionDate, groupBy);
    const entry = trendMap.get(key) || { period: key, grossIncome: 0n, refunds: 0n, netRevenue: 0n };
    const amt = toMinorUnits(tx.amount);
    if (tx.type === 'income') entry.grossIncome += amt;
    if (tx.type === 'refund') entry.refunds += amt;
    entry.netRevenue = entry.grossIncome - entry.refunds;
    trendMap.set(key, entry);
  }

  const customerBreakdown = [...byCustomer.entries()]
    .map(([customer, minor]) => ({
      customer,
      amount: minorToNumber(minor),
      sharePct:
        grossIncomeMinor > 0n
          ? Number(((minor * 10000n) / grossIncomeMinor)) / 100
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 12);

  const categoryBreakdown = [...byCategory.entries()]
    .map(([category, minor]) => ({
      category,
      amount: minorToNumber(minor),
      sharePct:
        grossIncomeMinor > 0n
          ? Number(((minor * 10000n) / grossIncomeMinor)) / 100
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    period: {
      key: range.period,
      label: range.label,
      startDate: range.start.toISOString(),
      endDate: range.end.toISOString(),
      previousStartDate: range.previousStart?.toISOString() || null,
      previousEndDate: range.previousEnd?.toISOString() || null,
    },
    totals: {
      grossIncome: minorToNumber(grossIncomeMinor),
      refunds: minorToNumber(refundsMinor),
      netRevenue: minorToNumber(netRevenueMinor),
      transactionCount: currentTxns.filter((t) => t.type === 'income').length,
    },
    growth,
    trend: [...trendMap.values()].map((item) => ({
      period: item.period,
      grossIncome: minorToNumber(item.grossIncome),
      refunds: minorToNumber(item.refunds),
      netRevenue: minorToNumber(item.netRevenue),
    })),
    byCustomer: customerBreakdown,
    byCategory: categoryBreakdown,
  };
};
