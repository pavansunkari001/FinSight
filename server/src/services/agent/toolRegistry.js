import { z } from 'zod';
import { getFinancialSummary } from '../finance/summaryService.js';
import { getExpenseAnalytics } from '../finance/expenseService.js';
import { getRevenueAnalytics } from '../finance/revenueService.js';
import { getOverdueInvoices, getInvoiceSummaryStats } from '../finance/invoiceService.js';
import { searchRelevantChunks } from '../rag/retrievalService.js';
import { Transaction } from '../../models/Transaction.js';
import { DATE_PRESETS } from '../../utils/dateRanges.js';
import { DOCUMENT_TYPES } from '../../utils/constants.js';
import { minorToNumber, toDecimalString, toMinorUnits } from '../../utils/money.js';

const periodEnum = DATE_PRESETS;

/**
 * Lightweight deterministic read-only cash-flow snapshot (expanded in Phase 10 with forecasting).
 */
const computeBasicCashFlow = async (organizationId, period = 'this_month') => {
  const [summary, invoiceStats] = await Promise.all([
    getFinancialSummary(organizationId, { period }),
    getInvoiceSummaryStats(organizationId),
  ]);

  const inflow = summary.kpis.grossIncome;
  const outflow = Number((summary.kpis.totalExpenses + summary.kpis.refunds).toFixed(2));
  const netCashFlow = Number((inflow - outflow).toFixed(2));

  return {
    period: summary.period,
    totalInflow: inflow,
    totalOutflow: outflow,
    netCashFlow,
    allTimeCashBalance: summary.kpis.cashBalance,
    outstandingReceivables: invoiceStats.outstandingReceivables,
    upcomingPayables: invoiceStats.outstandingPayables,
    overdueAmount: invoiceStats.overdueAmount,
    note: 'Authoritative historical cash flow from ledger transactions. Projected future positions are estimates, not guarantees.',
  };
};

/**
 * Lightweight deterministic read-only anomaly scan (expanded in Phase 9 with persisted Anomaly collection & review).
 */
const scanRecentAnomalies = async (organizationId, limit = 10) => {
  const txns = await Transaction.find({ organizationId })
    .sort({ transactionDate: -1 })
    .limit(200)
    .lean();

  const expenses = txns.filter((t) => t.type === 'expense');
  const amounts = expenses.map((t) => Number(toDecimalString(t.amount)));
  const mean = amounts.length ? amounts.reduce((a, b) => a + b, 0) / amounts.length : 0;
  const variance = amounts.length
    ? amounts.reduce((sum, v) => sum + (v - mean) ** 2, 0) / amounts.length
    : 0;
  const stdDev = Math.sqrt(variance);
  const largeThreshold = mean + stdDev * 1.8;

  const flagged = [];
  const seenKeys = new Map();

  for (const tx of txns) {
    const amtStr = toDecimalString(tx.amount);
    const amtNum = Number(amtStr);
    const dateKey = new Date(tx.transactionDate).toISOString().slice(0, 10);
    const dupKey = `${tx.type}|${amtStr}|${(tx.counterparty || '').toLowerCase()}|${dateKey}`;

    if (seenKeys.has(dupKey)) {
      flagged.push({
        transactionId: tx.transactionId,
        type: 'possible_duplicate_payment',
        amount: amtNum,
        currency: tx.currency,
        counterparty: tx.counterparty,
        date: dateKey,
        score: 0.85,
        explanation: `Same amount (${amtStr}), counterparty, and date as ${seenKeys.get(dupKey)}. Flagged for human review.`,
      });
    } else {
      seenKeys.set(dupKey, tx.transactionId);
    }

    if (tx.type === 'expense' && amounts.length >= 5 && amtNum > largeThreshold && amtNum > mean * 2) {
      flagged.push({
        transactionId: tx.transactionId,
        type: 'unusually_large_expense',
        amount: amtNum,
        currency: tx.currency,
        counterparty: tx.counterparty,
        date: dateKey,
        score: 0.78,
        explanation: `Expense (${amtStr}) is significantly above your typical expense average (${mean.toFixed(2)}). Flagged for review.`,
      });
    }
  }

  return {
    scannedCount: txns.length,
    flaggedCount: flagged.length,
    alerts: flagged.slice(0, limit),
    disclaimer: 'Automated flags are review alerts only and do not indicate proven fraud.',
  };
};

export const TOOL_DEFINITIONS = {
  get_financial_summary: {
    name: 'get_financial_summary',
    description:
      'Get authoritative KPI summary including net revenue, total expenses, net profit, profit margin, cash balance, and outstanding/overdue invoice counts for a period.',
    requiredPermission: 'transactions:read',
    parameters: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: periodEnum },
        startDate: { type: 'string', description: 'ISO date YYYY-MM-DD (used when period=custom)' },
        endDate: { type: 'string', description: 'ISO date YYYY-MM-DD (used when period=custom)' },
      },
      additionalProperties: false,
    },
    validator: z.object({
      period: z.enum(periodEnum).optional().default('this_month'),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
    }),
    execute: async (args, ctx) => {
      const summary = await getFinancialSummary(ctx.organizationId, args);
      return {
        summary: `Revenue ${summary.kpis.totalRevenue}, Expenses ${summary.kpis.totalExpenses}, Net Profit ${summary.kpis.netProfit} (${summary.period.label})`,
        data: summary,
      };
    },
  },

  compare_expenses: {
    name: 'compare_expenses',
    description:
      'Compare expenses between the selected period and the previous period. Returns exact differences, percentages, top vendors, and which categories caused spending to increase or decrease.',
    requiredPermission: 'transactions:read',
    parameters: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: periodEnum },
        groupBy: { type: 'string', enum: ['month', 'quarter', 'year'] },
      },
      additionalProperties: false,
    },
    validator: z.object({
      period: z.enum(periodEnum).optional().default('this_month'),
      groupBy: z.enum(['month', 'quarter', 'year']).optional().default('month'),
    }),
    execute: async (args, ctx) => {
      const res = await getExpenseAnalytics(ctx.organizationId, args);
      return { summary: res.driverSummary, data: res };
    },
  },

  compare_revenue: {
    name: 'compare_revenue',
    description:
      'Compare net revenue against the prior period with growth %, customer-wise breakdown, and category breakdown.',
    requiredPermission: 'transactions:read',
    parameters: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: periodEnum },
        groupBy: { type: 'string', enum: ['month', 'quarter', 'year'] },
      },
      additionalProperties: false,
    },
    validator: z.object({
      period: z.enum(periodEnum).optional().default('this_month'),
      groupBy: z.enum(['month', 'quarter', 'year']).optional().default('month'),
    }),
    execute: async (args, ctx) => {
      const res = await getRevenueAnalytics(ctx.organizationId, args);
      return { summary: res.growth.explanation, data: res };
    },
  },

  get_cash_flow: {
    name: 'get_cash_flow',
    description:
      'Retrieve total cash inflow, outflow, net cash flow, all-time cash balance, outstanding receivables, and upcoming payables.',
    requiredPermission: 'transactions:read',
    parameters: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: periodEnum },
      },
      additionalProperties: false,
    },
    validator: z.object({
      period: z.enum(periodEnum).optional().default('this_month'),
    }),
    execute: async (args, ctx) => {
      const res = await computeBasicCashFlow(ctx.organizationId, args.period);
      return {
        summary: `Net cash flow ${res.netCashFlow} (inflow ${res.totalInflow}, outflow ${res.totalOutflow})`,
        data: res,
      };
    },
  },

  find_overdue_invoices: {
    name: 'find_overdue_invoices',
    description:
      'Find all overdue customer receivables and supplier payables with days overdue and exact balance due.',
    requiredPermission: 'invoices:read',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    validator: z.object({}),
    execute: async (_args, ctx) => {
      const res = await getOverdueInvoices(ctx.organizationId);
      return {
        summary: `${res.count} overdue invoice(s) totaling ${res.totalOverdueAmount}`,
        data: res,
      };
    },
  },

  search_financial_documents: {
    name: 'search_financial_documents',
    description:
      'Semantically search uploaded financial PDFs, statements, and invoices strictly inside this organization and return relevant text chunks with page citations.',
    requiredPermission: 'documents:read',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Semantic search question or keywords' },
        documentType: { type: 'string', enum: DOCUMENT_TYPES },
        limit: { type: 'integer', minimum: 1, maximum: 8 },
      },
      required: ['query'],
      additionalProperties: false,
    },
    validator: z.object({
      query: z.string().trim().min(2).max(400),
      documentType: z.enum(DOCUMENT_TYPES).optional(),
      limit: z.coerce.number().int().min(1).max(8).optional().default(5),
    }),
    execute: async (args, ctx) => {
      const res = await searchRelevantChunks(ctx.organizationId, args.query, {
        documentType: args.documentType,
        limit: args.limit,
      });
      return {
        summary: `Retrieved ${res.chunks.length} chunk(s) via ${res.retrievalMode}`,
        data: res,
        citations: res.chunks.map((c) => ({
          documentId: c.documentId,
          documentName: c.documentName,
          documentType: c.documentType,
          pageNumber: c.pageNumber,
          relevanceScore: c.score,
          excerpt: c.text.slice(0, 220),
        })),
      };
    },
  },

  detect_anomalies: {
    name: 'detect_anomalies',
    description:
      'Run a read-only explainable anomaly scan on recent transactions to flag unusually large expenses or possible duplicate payments for human review.',
    requiredPermission: 'anomalies:read',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 20 },
      },
      additionalProperties: false,
    },
    validator: z.object({
      limit: z.coerce.number().int().min(1).max(20).optional().default(10),
    }),
    execute: async (args, ctx) => {
      const res = await scanRecentAnomalies(ctx.organizationId, args.limit);
      return {
        summary: `Flagged ${res.flaggedCount} transaction(s) for review across ${res.scannedCount} scanned`,
        data: res,
      };
    },
  },

  generate_financial_report: {
    name: 'generate_financial_report',
    description:
      'Compile a deterministic read-only financial snapshot report combining revenue, expenses, net profit, cash flow, overdue invoices, and flagged anomalies.',
    requiredPermission: 'reports:read',
    parameters: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: periodEnum },
      },
      additionalProperties: false,
    },
    validator: z.object({
      period: z.enum(periodEnum).optional().default('this_month'),
    }),
    execute: async (args, ctx) => {
      const [summary, expenses, overdue, anomalies] = await Promise.all([
        getFinancialSummary(ctx.organizationId, { period: args.period }),
        getExpenseAnalytics(ctx.organizationId, { period: args.period }),
        getOverdueInvoices(ctx.organizationId),
        scanRecentAnomalies(ctx.organizationId, 5),
      ]);
      const data = {
        organization: ctx.organization?.name || '',
        currency: ctx.organization?.currency || 'INR',
        period: summary.period,
        kpis: summary.kpis,
        expenseDriverSummary: expenses.driverSummary,
        overdueSummary: {
          count: overdue.count,
          totalOverdueAmount: overdue.totalOverdueAmount,
        },
        anomalyCount: anomalies.flaggedCount,
      };
      return {
        summary: `Compiled ${summary.period.label} report snapshot`,
        data,
      };
    },
  },
};

export const getOpenAIToolSpecs = () =>
  Object.values(TOOL_DEFINITIONS).map((tool) => ({
    type: 'function',
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }));

/**
 * Tool definitions formatted for Chat Completions API (Gemini & Ollama).
 */
export const getChatCompletionToolSpecs = () =>
  Object.values(TOOL_DEFINITIONS).map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));

export { minorToNumber, toMinorUnits };
