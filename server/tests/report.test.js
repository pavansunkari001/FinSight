import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { buildCashFlowForecast } from '../src/services/finance/cashFlowService.js';
import { buildReportCsv } from '../src/services/reports/reportService.js';

describe('Phase 10 Cash-Flow Forecast & Report Exports', () => {
  it('computes statistical baseline forecast clearly marked as estimate', () => {
    const series = [
      { month: '2026-10', inflow: 100000, outflow: 60000 },
      { month: '2026-11', inflow: 120000, outflow: 80000 },
    ];
    const forecast = buildCashFlowForecast(series, 20000000n, 3); // ₹200,000 balance
    expect(forecast.method).toBe('trailing_monthly_average');
    expect(forecast.months).toHaveLength(3);
    expect(forecast.months[0].projectedInflow).toBe(110000);
    expect(forecast.months[0].projectedOutflow).toBe(70000);
    expect(forecast.months[0].projectedNetCashFlow).toBe(40000);
    expect(forecast.months[0].estimatedEndingBalance).toBe(240000);
    expect(forecast.months[0].isEstimate).toBe(true);
    expect(forecast.disclaimer.toLowerCase()).toContain('not guaranteed');
  });

  it('exports structured CSV report cleanly', () => {
    const csv = buildReportCsv({
      currency: 'INR',
      sections: {
        businessDetails: { name: 'Acme Exports' },
        reportingPeriod: { label: 'This Month' },
        revenueSummary: { grossIncome: 1000, refunds: 0, netRevenue: 1000 },
        expenseSummary: { totalExpenses: 400, driverSummary: 'Stable' },
        netProfit: { amount: 600, marginPct: 60 },
        cashFlowAnalysis: { totalInflow: 1000, totalOutflow: 400, netCashFlow: 600, cashBalance: 5000 },
        invoiceStatus: { outstandingReceivables: 200, outstandingPayables: 100, overdueCount: 1, overdueAmount: 200 },
        unusualTransactions: { pendingCount: 0 },
      },
    });
    expect(csv).toContain('Section,Metric,Value');
    expect(csv).toContain('Net Revenue,1000');
  });
});

describe('Phase 10 Report & Cash-Flow Auth Guards', () => {
  it('blocks unauthenticated requests', async () => {
    expect((await request(app).get('/api/finance/cash-flow')).status).toBe(401);
    expect((await request(app).get('/api/reports')).status).toBe(401);
    expect((await request(app).post('/api/reports')).status).toBe(401);
  });
});
