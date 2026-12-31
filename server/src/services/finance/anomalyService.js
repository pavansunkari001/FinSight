import mongoose from 'mongoose';
import { Anomaly } from '../../models/Anomaly.js';
import { Transaction } from '../../models/Transaction.js';
import { ApiError } from '../../utils/ApiError.js';
import { AUDIT_ACTIONS } from '../../utils/constants.js';
import { toDecimalString } from '../../utils/money.js';
import { recordAuditLog } from '../auditService.js';
import { createNotification } from '../notificationService.js';

/**
 * Pure explainable rule-based anomaly detector.
 * Produces neutral review alerts — NEVER labels items as proven fraud.
 */
export const detectAnomaliesFromTransactions = (transactions = []) => {
  const alerts = [];
  const expenses = transactions.filter((t) => t.type === 'expense');
  const amounts = expenses.map((t) => Number(toDecimalString(t.amount)));

  const mean = amounts.length ? amounts.reduce((a, b) => a + b, 0) / amounts.length : 0;
  const variance = amounts.length
    ? amounts.reduce((sum, v) => sum + (v - mean) ** 2, 0) / amounts.length
    : 0;
  const stdDev = Math.sqrt(variance);
  const largeThreshold = mean + stdDev * 1.8;

  const vendorCounts = new Map();
  const duplicateTracker = new Map();
  const repeatAmountTracker = new Map();

  for (const tx of transactions) {
    const vendorKey = (tx.counterparty || '').trim().toLowerCase();
    if (vendorKey && tx.type === 'expense') {
      vendorCounts.set(vendorKey, (vendorCounts.get(vendorKey) || 0) + 1);
    }
  }

  for (const tx of transactions) {
    const amtStr = toDecimalString(tx.amount);
    const amtNum = Number(amtStr);
    const dateKey = new Date(tx.transactionDate).toISOString().slice(0, 10);
    const vendor = (tx.counterparty || '').trim();
    const vendorKey = vendor.toLowerCase();
    const txId = tx._id?.toString() || null;

    // Rule 1: Possible duplicate payment (same type, amount, counterparty, and date)
    const dupKey = `${tx.type}|${amtStr}|${vendorKey}|${dateKey}`;
    if (duplicateTracker.has(dupKey)) {
      const prior = duplicateTracker.get(dupKey);
      alerts.push({
        ruleKey: `dup:${txId || tx.transactionId}`,
        transactionId: txId,
        transactionCode: tx.transactionId,
        anomalyType: 'duplicate_payment',
        severity: 'high',
        detectionScore: 0.9,
        amount: amtNum,
        currency: tx.currency,
        counterparty: vendor,
        transactionDate: tx.transactionDate,
        explanation: `Same ${tx.type} amount (${tx.currency} ${amtStr}), party ("${vendor || 'unspecified'}"), and date (${dateKey}) as ${prior}. Flagged for human review.`,
      });
    } else {
      duplicateTracker.set(dupKey, tx.transactionId);
    }

    // Rule 2: Unusually large expense relative to organization average
    if (tx.type === 'expense' && amounts.length >= 5 && amtNum > largeThreshold && amtNum > mean * 2) {
      const score = Math.min(0.95, Number((0.65 + (amtNum - largeThreshold) / (largeThreshold * 4)).toFixed(2)));
      alerts.push({
        ruleKey: `large:${txId || tx.transactionId}`,
        transactionId: txId,
        transactionCode: tx.transactionId,
        anomalyType: 'unusually_large_transaction',
        severity: amtNum > mean * 3.5 ? 'high' : 'medium',
        detectionScore: Math.max(0.65, score),
        amount: amtNum,
        currency: tx.currency,
        counterparty: vendor,
        transactionDate: tx.transactionDate,
        explanation: `Expense of ${tx.currency} ${amtStr} is significantly above the typical average (${mean.toFixed(2)}). Flagged for review.`,
      });
    }

    // Rule 3: Unexpected first-time high-value vendor
    if (tx.type === 'expense' && vendorKey && vendorCounts.get(vendorKey) === 1 && amounts.length >= 6 && amtNum >= mean * 1.8) {
      alerts.push({
        ruleKey: `newvendor:${txId || tx.transactionId}`,
        transactionId: txId,
        transactionCode: tx.transactionId,
        anomalyType: 'unexpected_vendor',
        severity: 'medium',
        detectionScore: 0.68,
        amount: amtNum,
        currency: tx.currency,
        counterparty: vendor,
        transactionDate: tx.transactionDate,
        explanation: `First-time vendor "${vendor}" with an elevated payment (${tx.currency} ${amtStr}). Verify vendor onboarding and invoice approval.`,
      });
    }

    // Rule 4: Track repeated identical expense amounts across different records
    if (tx.type === 'expense' && amtNum >= 5000) {
      const rKey = `${amtStr}|${tx.category}`;
      const list = repeatAmountTracker.get(rKey) || [];
      list.push(tx);
      repeatAmountTracker.set(rKey, list);
    }
  }

  for (const [rKey, list] of repeatAmountTracker.entries()) {
    // Only flag non-fixed-rent/salary categories with 3+ identical high amounts
    const [amtStr, category] = rKey.split('|');
    if (['rent', 'salaries', 'software'].includes(category)) continue;
    if (list.length >= 3) {
      const latest = list[0];
      alerts.push({
        ruleKey: `repeat:${category}:${amtStr}:${list.length}`,
        transactionId: latest._id?.toString() || null,
        transactionCode: latest.transactionId,
        anomalyType: 'repeated_suspicious_amount',
        severity: 'low',
        detectionScore: 0.62,
        amount: Number(amtStr),
        currency: latest.currency,
        counterparty: latest.counterparty || '',
        transactionDate: latest.transactionDate,
        explanation: `${list.length} identical ${category} expenses of ${latest.currency} ${amtStr} detected. Confirm these represent separate approved charges.`,
      });
    }
  }

  return alerts;
};

export const runAnomalyScan = async (organizationId) => {
  const transactions = await Transaction.find({ organizationId })
    .sort({ transactionDate: -1 })
    .limit(500)
    .lean();

  const detected = detectAnomaliesFromTransactions(transactions);
  let newCount = 0;

  for (const alert of detected) {
    const existing = await Anomaly.findOne({ organizationId, ruleKey: alert.ruleKey }).select('_id');
    if (existing) continue;

    const created = await Anomaly.create({
      organizationId,
      ...alert,
    });
    newCount += 1;

    await createNotification({
      organizationId,
      type: alert.anomalyType === 'unusually_large_transaction' ? 'large_expense' : 'unusual_transaction',
      severity: alert.severity === 'high' ? 'critical' : 'warning',
      title: `Review Alert: ${alert.anomalyType.replace(/_/g, ' ')}`,
      message: alert.explanation,
      resourceType: 'Anomaly',
      resourceId: created._id,
      dedupKey: `anomaly:${created._id}`,
    });
  }

  return {
    scannedTransactions: transactions.length,
    detectedTotal: detected.length,
    newAlertsCreated: newCount,
    disclaimer: 'Anomaly detection creates review alerts only and does not represent proof of fraud.',
  };
};

export const listAnomalies = async (organizationId, query = {}) => {
  const filter = { organizationId };
  if (query.reviewStatus) filter.reviewStatus = query.reviewStatus;
  if (query.severity) filter.severity = query.severity;

  const [anomalies, pendingCount] = await Promise.all([
    Anomaly.find(filter)
      .populate('reviewedBy', 'name email role')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    Anomaly.countDocuments({ organizationId, reviewStatus: 'pending_review' }),
  ]);

  return {
    anomalies: anomalies.map((a) => ({
      id: a._id.toString(),
      transactionId: a.transactionId ? a.transactionId.toString() : null,
      transactionCode: a.transactionCode,
      anomalyType: a.anomalyType,
      severity: a.severity,
      detectionScore: a.detectionScore,
      amount: a.amount,
      currency: a.currency,
      counterparty: a.counterparty,
      transactionDate: a.transactionDate,
      explanation: a.explanation,
      reviewStatus: a.reviewStatus,
      reviewedBy: a.reviewedBy,
      reviewedAt: a.reviewedAt,
      reviewNotes: a.reviewNotes,
      createdAt: a.createdAt,
    })),
    pendingCount,
  };
};

export const getAnomalyById = async (organizationId, id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid anomaly ID', undefined, 'INVALID_ID');
  }
  const anomaly = await Anomaly.findOne({ _id: id, organizationId }).populate(
    'reviewedBy',
    'name email role'
  );
  if (!anomaly) {
    throw ApiError.notFound('Anomaly alert not found', 'ANOMALY_NOT_FOUND');
  }
  return anomaly;
};

export const reviewAnomaly = async (organizationId, user, id, { reviewStatus, reviewNotes = '' }, meta = {}) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid anomaly ID', undefined, 'INVALID_ID');
  }
  const anomaly = await Anomaly.findOne({ _id: id, organizationId });
  if (!anomaly) {
    throw ApiError.notFound('Anomaly alert not found', 'ANOMALY_NOT_FOUND');
  }

  anomaly.reviewStatus = reviewStatus;
  anomaly.reviewNotes = String(reviewNotes || '').trim().slice(0, 1000);
  anomaly.reviewedBy = user._id;
  anomaly.reviewedAt = new Date();
  await anomaly.save();

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.ANOMALY_REVIEWED,
    resourceType: 'Anomaly',
    resourceId: anomaly._id,
    metadata: {
      transactionCode: anomaly.transactionCode,
      anomalyType: anomaly.anomalyType,
      reviewStatus,
    },
    ...meta,
  });

  return anomaly;
};
