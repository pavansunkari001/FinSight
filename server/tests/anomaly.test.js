import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { detectAnomaliesFromTransactions } from '../src/services/finance/anomalyService.js';

describe('Phase 9 Explainable Anomaly Detection Engine', () => {
  it('flags duplicate payments and unusually large expenses neutrally without accusing fraud', () => {
    const baseDate = new Date('2026-12-10T00:00:00Z');
    const txns = [
      { _id: '1', transactionId: 'T1', type: 'expense', amount: '10000.00', currency: 'INR', category: 'utilities', counterparty: 'Power Co', transactionDate: baseDate },
      { _id: '2', transactionId: 'T2', type: 'expense', amount: '11000.00', currency: 'INR', category: 'utilities', counterparty: 'Power Co', transactionDate: baseDate },
      { _id: '3', transactionId: 'T3', type: 'expense', amount: '9500.00', currency: 'INR', category: 'transport', counterparty: 'Freight Co', transactionDate: baseDate },
      { _id: '4', transactionId: 'T4', type: 'expense', amount: '10500.00', currency: 'INR', category: 'transport', counterparty: 'Freight Co', transactionDate: baseDate },
      { _id: '5', transactionId: 'T5', type: 'expense', amount: '10500.00', currency: 'INR', category: 'transport', counterparty: 'Freight Co', transactionDate: baseDate }, // duplicate
      { _id: '6', transactionId: 'T6', type: 'expense', amount: '150000.00', currency: 'INR', category: 'equipment', counterparty: 'Unknown Corp', transactionDate: baseDate }, // huge + new vendor
    ];

    const alerts = detectAnomaliesFromTransactions(txns);
    expect(alerts.some((a) => a.anomalyType === 'duplicate_payment')).toBe(true);
    expect(alerts.some((a) => a.anomalyType === 'unusually_large_transaction')).toBe(true);
    expect(alerts.some((a) => a.anomalyType === 'unexpected_vendor')).toBe(true);

    // Ensure non-accusatory review language
    for (const a of alerts) {
      expect(a.explanation.toLowerCase()).not.toContain('fraud');
      expect(a.detectionScore).toBeGreaterThan(0);
      expect(a.detectionScore).toBeLessThanOrEqual(1);
    }
  });
});

describe('Phase 9 Anomaly & Notification API Guards', () => {
  it('blocks unauthenticated access to anomaly and notification endpoints', async () => {
    expect((await request(app).get('/api/anomalies')).status).toBe(401);
    expect((await request(app).post('/api/anomalies/scan')).status).toBe(401);
    expect((await request(app).get('/api/notifications')).status).toBe(401);
  });
});
