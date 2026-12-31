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

export const getExpenseAnalytics = async (organizationId, options = {}) => {
  const range = resolveDateRange(options);
  const groupBy = options.groupBy || 'month';
  const orgObjectId = new mongoose.Types.ObjectId(organizationId);

  const [currentTxns, prevTxns, trendTxns] = await Promise.all([
    Transaction.find({
      organizationId: orgObjectId,
      type: 'expense',
      transactionDate: { $gte: range.start, $lte: range.end },
    }).lean(),
    range.previousStart
      ? Transaction.find({
          organizationId: orgObjectId,
          type: 'expense',
          transactionDate: { $gte: range.previousStart, $lte: range.previousEnd },
        }).lean()
      : Promise.resolve([]),
    Transaction.find({
      organizationId: orgObjectId,
      type: 'expense',
      transactionDate: {
        $gte: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 11, 1)),
        $lte: new Date(),
      },
    })
      .sort({ transactionDate: 1 })
      .lean(),
  ]);

  let currentTotalMinor = 0n;
  const currentByCat = new Map();
  const currentByVendor = new Map();

  for (const tx of currentTxns) {
    const amt = toMinorUnits(tx.amount);
    currentTotalMinor += amt;
    currentByCat.set(tx.category, (currentByCat.get(tx.category) || 0n) + amt);
    const vendor = tx.counterparty?.trim() || 'Unspecified Vendor';
    currentByVendor.set(vendor, (currentByVendor.get(vendor) || 0n) + amt);
  }

  let prevTotalMinor = 0n;
  const prevByCat = new Map();
  for (const tx of prevTxns) {
    const amt = toMinorUnits(tx.amount);
    prevTotalMinor += amt;
    prevByCat.set(tx.category, (prevByCat.get(tx.category) || 0n) + amt);
  }

  const comparison = calculateGrowth(currentTotalMinor, prevTotalMinor);

  // Build category-level comparison to explain WHY expenses changed
  const allCategories = new Set([...currentByCat.keys(), ...prevByCat.keys()]);
  const categoryBreakdown = [...allCategories]
    .map((category) => {
      const cur = currentByCat.get(category) || 0n;
      const prev = prevByCat.get(category) || 0n;
      const delta = cur - prev;
      const growth = calculateGrowth(cur, prev);
      return {
        category,
        currentAmount: minorToNumber(cur),
        previousAmount: minorToNumber(prev),
        absoluteChange: minorToNumber(delta),
        percentageChange: growth.percentageChange,
        status: growth.status,
        sharePct:
          currentTotalMinor > 0n
            ? Number((cur * 10000n) / currentTotalMinor) / 100
            : 0,
      };
    })
    .sort((a, b) => b.currentAmount - a.currentAmount);

  const increasingCategories = categoryBreakdown
    .filter((c) => c.absoluteChange > 0)
    .sort((a, b) => b.absoluteChange - a.absoluteChange);

  const decreasingCategories = categoryBreakdown
    .filter((c) => c.absoluteChange < 0)
    .sort((a, b) => a.absoluteChange - b.absoluteChange);

  const vendorBreakdown = [...currentByVendor.entries()]
    .map(([vendor, minor]) => ({
      vendor,
      amount: minorToNumber(minor),
      sharePct:
        currentTotalMinor > 0n
          ? Number((minor * 10000n) / currentTotalMinor) / 100
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 12);

  const trendMap = new Map();
  for (const tx of trendTxns) {
    const key = bucketKey(tx.transactionDate, groupBy);
    trendMap.set(key, (trendMap.get(key) || 0n) + toMinorUnits(tx.amount));
  }

  // Deterministic, evidence-based explanation string
  let driverSummary = 'No expense records found for this period.';
  if (currentTxns.length > 0 && prevTxns.length === 0) {
    driverSummary = `Total spending is led by ${categoryBreakdown[0].category} (${categoryBreakdown[0].sharePct.toFixed(1)}% of expenses). No prior-period records exist yet for comparison.`;
  } else if (comparison.absoluteChange > 0 && increasingCategories.length > 0) {
    const top = increasingCategories
      .slice(0, 3)
      .map((c) => `${c.category} (+${c.absoluteChange.toFixed(2)})`)
      .join(', ');
    driverSummary = `Expenses increased mainly due to higher spending in: ${top}.`;
  } else if (comparison.absoluteChange < 0 && decreasingCategories.length > 0) {
    const top = decreasingCategories
      .slice(0, 3)
      .map((c) => `${c.category} (${c.absoluteChange.toFixed(2)})`)
      .join(', ');
    driverSummary = `Expenses decreased mainly due to lower spending in: ${top}.`;
  } else if (currentTxns.length > 0) {
    driverSummary = 'Overall expenses are unchanged compared to the previous period.';
  }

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
      totalExpenses: minorToNumber(currentTotalMinor),
      transactionCount: currentTxns.length,
    },
    comparison,
    driverSummary,
    increasingCategories: increasingCategories.slice(0, 5),
    decreasingCategories: decreasingCategories.slice(0, 5),
    byCategory: categoryBreakdown,
    byVendor: vendorBreakdown,
    trend: [...trendMap.entries()].map(([period, minor]) => ({
      period,
      totalExpenses: minorToNumber(minor),
    })),
  };
};
