import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import {
  calculateGrowth,
  minorToDecimalString,
  sumMinorUnits,
  toMinorUnits,
} from '../src/utils/money.js';
import { escapeCsvCell, parseCsv, toCsv } from '../src/utils/csv.js';
import { resolveDateRange } from '../src/utils/dateRanges.js';

describe('Phase 3 Deterministic Money Utilities', () => {
  it('avoids floating-point drift on decimal sums', () => {
    const total = sumMinorUnits(['0.1', '0.2']);
    expect(total).toBe(30n);
    expect(minorToDecimalString(total)).toBe('0.30');
  });

  it('handles large INR amounts accurately', () => {
    const total = sumMinorUnits(['1250000.45', '875000.55', '100000.00']);
    expect(minorToDecimalString(total)).toBe('2225001.00');
  });

  it('rounds half-up beyond 2 decimals', () => {
    expect(minorToDecimalString(toMinorUnits('10.005'))).toBe('10.01');
  });

  it('handles zero previous-period revenue growth explicitly', () => {
    const res = calculateGrowth(toMinorUnits('50000'), 0n);
    expect(res.percentageChange).toBeNull();
    expect(res.status).toBe('no_prior_baseline');
    expect(res.currentAmount).toBe(50000);
  });

  it('calculates positive & negative growth percentages deterministically', () => {
    const up = calculateGrowth(toMinorUnits('120000'), toMinorUnits('100000'));
    expect(up.percentageChange).toBe(20);
    expect(up.absoluteChange).toBe(20000);
    expect(up.status).toBe('increase');

    const down = calculateGrowth(toMinorUnits('75000'), toMinorUnits('100000'));
    expect(down.percentageChange).toBe(-25);
    expect(down.status).toBe('decrease');
  });
});

describe('Phase 3 CSV Security & Date Range Helpers', () => {
  it('parses quoted RFC-4180 CSV rows', () => {
    const csv = 'type,amount,category,counterparty,description,transactionDate\nincome,15000.50,sales,"Acme, Inc.","Q4 ""Pro"" plan",2026-12-01';
    const parsed = parseCsv(csv);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0].data.counterparty).toBe('Acme, Inc.');
    expect(parsed.records[0].data.description).toBe('Q4 "Pro" plan');
  });

  it('neutralizes CSV formula injection cells', () => {
    expect(escapeCsvCell('=CMD|calc')).toBe("'=CMD|calc");
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    const output = toCsv([{ key: 'note', label: 'note' }], [{ note: '@malicious' }]);
    expect(output).toContain("'@malicious");
  });

  it('resolves date presets and previous periods accurately', () => {
    const now = new Date('2026-12-15T10:00:00Z');
    const month = resolveDateRange({ period: 'this_month', now });
    expect(month.start.toISOString().slice(0, 10)).toBe('2026-12-01');
    expect(month.previousStart.toISOString().slice(0, 10)).toBe('2026-11-01');
    expect(month.previousEnd.toISOString().slice(0, 10)).toBe('2026-11-30');

    const custom = resolveDateRange({
      period: 'custom',
      startDate: '2026-10-01',
      endDate: '2026-10-10',
    });
    expect(custom.start.toISOString().slice(0, 10)).toBe('2026-10-01');
    expect(custom.end.toISOString().slice(0, 10)).toBe('2026-10-10');
  });
});

describe('Phase 3 API Authentication Guards', () => {
  it('blocks unauthenticated access to transaction & finance endpoints', async () => {
    const endpoints = [
      '/api/transactions',
      '/api/transactions/export',
      '/api/finance/summary',
      '/api/finance/revenue',
      '/api/finance/expenses',
    ];
    for (const url of endpoints) {
      const res = await request(app).get(url);
      expect(res.status).toBe(401);
    }
  });
});
