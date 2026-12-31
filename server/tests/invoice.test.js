import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import {
  calculateInvoiceAmounts,
  computeInvoiceState,
} from '../src/services/finance/invoiceService.js';
import { minorToDecimalString } from '../src/utils/money.js';

describe('Phase 4 Deterministic Invoice Calculations', () => {
  it('calculates line items, subtotal, tax, and grand total without float drift', () => {
    const res = calculateInvoiceAmounts({
      lineItems: [
        { description: 'Consulting Hours', quantity: 3, unitPrice: '1500.50' },
        { description: 'Cloud Setup', quantity: 1, unitPrice: '2000.25' },
      ],
      taxAmount: '1170.32',
    });

    expect(minorToDecimalString(res.subtotalMinor)).toBe('6501.75');
    expect(minorToDecimalString(res.taxMinor)).toBe('1170.32');
    expect(minorToDecimalString(res.totalMinor)).toBe('7672.07');
  });

  it('detects overdue invoices accurately and computes daysOverdue', () => {
    const now = new Date('2026-12-30T10:00:00Z');
    const overdue = computeInvoiceState(
      {
        totalAmount: '10000.00',
        amountPaid: '2500.00',
        dueDate: new Date('2026-12-20T00:00:00Z'),
        status: 'partially_paid',
      },
      now
    );

    expect(overdue.isOverdue).toBe(true);
    expect(overdue.effectiveStatus).toBe('overdue');
    expect(overdue.daysOverdue).toBe(10);
    expect(minorToDecimalString(overdue.balanceMinor)).toBe('7500.00');
  });

  it('never marks draft, paid, or cancelled invoices as overdue', () => {
    const now = new Date('2026-12-30T10:00:00Z');
    const pastDue = new Date('2026-11-01T00:00:00Z');

    for (const status of ['draft', 'cancelled']) {
      const state = computeInvoiceState(
        { totalAmount: '5000.00', amountPaid: '0.00', dueDate: pastDue, status },
        now
      );
      expect(state.isOverdue).toBe(false);
    }

    const paid = computeInvoiceState(
      { totalAmount: '5000.00', amountPaid: '5000.00', dueDate: pastDue, status: 'paid' },
      now
    );
    expect(paid.isOverdue).toBe(false);
    expect(paid.effectiveStatus).toBe('paid');
    expect(paid.balanceMinor).toBe(0n);
  });
});

describe('Phase 4 Invoice API Auth Guards', () => {
  it('blocks unauthenticated access to all invoice endpoints', async () => {
    const endpoints = [
      '/api/invoices',
      '/api/invoices/overdue',
      '/api/invoices/summary',
      '/api/invoices/parties',
    ];
    for (const url of endpoints) {
      const res = await request(app).get(url);
      expect(res.status).toBe(401);
    }
  });
});
