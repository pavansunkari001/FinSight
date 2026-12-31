import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import { Report } from '../../models/Report.js';
import { Anomaly } from '../../models/Anomaly.js';
import { FinancialDocument } from '../../models/Document.js';
import { generateTextCompletion, isAIConfigured } from '../../config/openai.js';
import { ApiError } from '../../utils/ApiError.js';
import { AUDIT_ACTIONS } from '../../utils/constants.js';
import { toCsv } from '../../utils/csv.js';
import { getFinancialSummary } from '../finance/summaryService.js';
import { getRevenueAnalytics } from '../finance/revenueService.js';
import { getExpenseAnalytics } from '../finance/expenseService.js';
import { getCashFlowIntelligence } from '../finance/cashFlowService.js';
import { getInvoiceSummaryStats, getOverdueInvoices } from '../finance/invoiceService.js';
import { recordAuditLog } from '../auditService.js';
import { createNotification } from '../notificationService.js';

const buildDeterministicNarrative = (reportType, currency, s) => {
  const rev = s.revenueSummary.netRevenue;
  const exp = s.expenseSummary.totalExpenses;
  const profit = s.netProfit.amount;
  const overdueCount = s.invoiceStatus.overdueCount;
  const anomalyCount = s.unusualTransactions.pendingCount;

  return [
    `This ${reportType.replace(/_/g, ' ')} report covers ${s.reportingPeriod.label} for ${s.businessDetails.name} (${currency}).`,
    `Net revenue was ${currency} ${rev.toFixed(2)} against expenses of ${currency} ${exp.toFixed(2)}, resulting in a net ${profit >= 0 ? 'profit' : 'loss'} of ${currency} ${profit.toFixed(2)}.`,
    s.expenseSummary.driverSummary,
    `Cash flow net change for the period was ${currency} ${s.cashFlowAnalysis.netCashFlow.toFixed(2)} (current all-time cash balance: ${currency} ${s.cashFlowAnalysis.cashBalance.toFixed(2)}).`,
    overdueCount > 0
      ? `${overdueCount} overdue invoice(s) totaling ${currency} ${s.invoiceStatus.overdueAmount.toFixed(2)} require follow-up.`
      : 'No overdue invoices are currently flagged.',
    anomalyCount > 0
      ? `${anomalyCount} transaction review alert(s) remain pending human review.`
      : 'No pending anomaly alerts were recorded.',
  ].join(' ');
};

export const generateReport = async (
  organization,
  user,
  { reportType = 'monthly', period = 'this_month', startDate, endDate, title },
  meta = {}
) => {
  const orgId = organization._id.toString();

  const [summary, revenue, expenses, cashFlow, invoiceStats, overdue, anomalies, recentDocs] =
    await Promise.all([
      getFinancialSummary(orgId, { period, startDate, endDate }),
      getRevenueAnalytics(orgId, { period, startDate, endDate }),
      getExpenseAnalytics(orgId, { period, startDate, endDate }),
      getCashFlowIntelligence(orgId, { period, startDate, endDate }),
      getInvoiceSummaryStats(orgId),
      getOverdueInvoices(orgId),
      Anomaly.find({ organizationId: orgId })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      FinancialDocument.find({ organizationId: orgId })
        .select('originalName documentType pageCount createdAt')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

  const sections = {
    businessDetails: {
      name: organization.name,
      industry: organization.industry,
      currency: organization.currency,
      taxId: organization.taxId || '',
    },
    reportingPeriod: summary.period,
    revenueSummary: {
      grossIncome: revenue.totals.grossIncome,
      refunds: revenue.totals.refunds,
      netRevenue: revenue.totals.netRevenue,
      growth: revenue.growth,
      topCustomers: revenue.byCustomer.slice(0, 5),
    },
    expenseSummary: {
      totalExpenses: expenses.totals.totalExpenses,
      comparison: expenses.comparison,
      driverSummary: expenses.driverSummary,
      topCategories: expenses.byCategory.slice(0, 6),
      topVendors: expenses.byVendor.slice(0, 5),
    },
    netProfit: {
      amount: summary.kpis.netProfit,
      marginPct: summary.kpis.profitMarginPct,
      growth: summary.kpis.profitGrowth,
    },
    cashFlowAnalysis: {
      totalInflow: cashFlow.totals.totalInflow,
      totalOutflow: cashFlow.totals.totalOutflow,
      netCashFlow: cashFlow.totals.netCashFlow,
      cashBalance: cashFlow.totals.cashBalance,
      forecastDisclaimer: cashFlow.forecast.disclaimer,
      next3MonthsEstimate: cashFlow.forecast.months,
    },
    invoiceStatus: {
      outstandingCount: invoiceStats.outstandingCount,
      outstandingReceivables: invoiceStats.outstandingReceivables,
      outstandingPayables: invoiceStats.outstandingPayables,
      overdueCount: overdue.count,
      overdueAmount: overdue.totalOverdueAmount,
      paidCount: invoiceStats.paidCount,
    },
    unusualTransactions: {
      pendingCount: anomalies.filter((a) => a.reviewStatus === 'pending_review').length,
      items: anomalies.map((a) => ({
        transactionCode: a.transactionCode,
        type: a.anomalyType,
        severity: a.severity,
        amount: a.amount,
        status: a.reviewStatus,
        explanation: a.explanation,
      })),
    },
    observations: summary.insights,
    sourceReferences: recentDocs.map((d) => ({
      documentName: d.originalName,
      documentType: d.documentType,
      pageCount: d.pageCount,
    })),
  };

  let aiNarrative = buildDeterministicNarrative(reportType, organization.currency, sections);
  if (isAIConfigured()) {
    try {
      const completion = await generateTextCompletion({
        instructions:
          'Write a crisp 1-paragraph executive summary ONLY using the exact JSON numbers provided. Do NOT alter numbers, fabricate figures, accuse anyone of fraud, or claim forecasts are guaranteed.',
        input: JSON.stringify({
          business: sections.businessDetails.name,
          currency: sections.businessDetails.currency,
          period: sections.reportingPeriod.label,
          revenue: sections.revenueSummary.netRevenue,
          expenses: sections.expenseSummary.totalExpenses,
          expenseDrivers: sections.expenseSummary.driverSummary,
          netProfit: sections.netProfit.amount,
          cashBalance: sections.cashFlowAnalysis.cashBalance,
          overdueInvoices: sections.invoiceStatus.overdueCount,
          overdueAmount: sections.invoiceStatus.overdueAmount,
          pendingAnomalies: sections.unusualTransactions.pendingCount,
        }),
      });
      if (completion?.text) {
        aiNarrative = completion.text;
      }
    } catch (err) {
      console.warn('ℹ️  AI narrative generation fell back to deterministic summary:', err.message);
    }
  }

  const reportTitle =
    title?.trim() ||
    `${reportType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} Report — ${summary.period.label}`;

  const report = await Report.create({
    organizationId: organization._id,
    title: reportTitle,
    reportType,
    periodKey: summary.period.key,
    periodLabel: summary.period.label,
    startDate: new Date(summary.period.startDate),
    endDate: new Date(summary.period.endDate),
    currency: organization.currency,
    sections,
    aiNarrative,
    generatedBy: user._id,
  });

  await recordAuditLog({
    organizationId: organization._id,
    userId: user._id,
    action: AUDIT_ACTIONS.REPORT_GENERATED,
    resourceType: 'Report',
    resourceId: report._id,
    metadata: { title: report.title, reportType, periodLabel: report.periodLabel },
    ...meta,
  });

  await createNotification({
    organizationId: organization._id,
    type: 'report_generated',
    severity: 'info',
    title: `Report Ready: ${report.title}`,
    message: `Financial report generated for ${report.periodLabel}. Available for PDF and CSV export.`,
    resourceType: 'Report',
    resourceId: report._id,
  });

  return report;
};

export const listReports = async (organizationId) => {
  return Report.find({ organizationId })
    .populate('generatedBy', 'name email role')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
};

export const getReportById = async (organizationId, id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid report ID', undefined, 'INVALID_ID');
  }
  const report = await Report.findOne({ _id: id, organizationId })
    .populate('generatedBy', 'name email role')
    .lean();
  if (!report) {
    throw ApiError.notFound('Report not found', 'REPORT_NOT_FOUND');
  }
  return report;
};

export const buildReportCsv = (report) => {
  const s = report.sections;
  const rows = [
    { section: 'Overview', metric: 'Business Name', value: s.businessDetails.name },
    { section: 'Overview', metric: 'Period', value: s.reportingPeriod.label },
    { section: 'Overview', metric: 'Currency', value: report.currency },
    { section: 'Revenue', metric: 'Gross Income', value: s.revenueSummary.grossIncome },
    { section: 'Revenue', metric: 'Refunds', value: s.revenueSummary.refunds },
    { section: 'Revenue', metric: 'Net Revenue', value: s.revenueSummary.netRevenue },
    { section: 'Expenses', metric: 'Total Expenses', value: s.expenseSummary.totalExpenses },
    { section: 'Expenses', metric: 'Driver Summary', value: s.expenseSummary.driverSummary },
    { section: 'Profit', metric: 'Net Profit', value: s.netProfit.amount },
    { section: 'Profit', metric: 'Profit Margin %', value: s.netProfit.marginPct ?? 'N/A' },
    { section: 'Cash Flow', metric: 'Total Inflow', value: s.cashFlowAnalysis.totalInflow },
    { section: 'Cash Flow', metric: 'Total Outflow', value: s.cashFlowAnalysis.totalOutflow },
    { section: 'Cash Flow', metric: 'Net Cash Flow', value: s.cashFlowAnalysis.netCashFlow },
    { section: 'Cash Flow', metric: 'All-Time Cash Balance', value: s.cashFlowAnalysis.cashBalance },
    { section: 'Invoices', metric: 'Outstanding Receivables', value: s.invoiceStatus.outstandingReceivables },
    { section: 'Invoices', metric: 'Outstanding Payables', value: s.invoiceStatus.outstandingPayables },
    { section: 'Invoices', metric: 'Overdue Count', value: s.invoiceStatus.overdueCount },
    { section: 'Invoices', metric: 'Overdue Amount', value: s.invoiceStatus.overdueAmount },
    { section: 'Anomalies', metric: 'Pending Review Alerts', value: s.unusualTransactions.pendingCount },
  ];

  return toCsv(
    [
      { key: 'section', label: 'Section' },
      { key: 'metric', label: 'Metric' },
      { key: 'value', label: 'Value' },
    ],
    rows
  );
};

export const streamReportPdf = (report, res) => {
  const s = report.sections;
  const cur = report.currency || 'INR';
  const doc = new PDFDocument({ margin: 48, size: 'A4' });
  const safeName = report.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  doc.pipe(res);

  // Header
  doc.fontSize(20).fillColor('#1e2faf').text('FinSight AI — Financial Report', { align: 'left' });
  doc.moveDown(0.3);
  doc.fontSize(13).fillColor('#0f172a').text(report.title);
  doc.fontSize(9).fillColor('#64748b').text(
    `${s.businessDetails.name}  |  Period: ${s.reportingPeriod.label}  |  Currency: ${cur}  |  Generated: ${new Date(report.createdAt).toLocaleString()}`
  );
  doc.moveDown(1);

  // Executive Narrative
  doc.fontSize(11).fillColor('#1e2faf').text('Executive Summary');
  doc.moveDown(0.2);
  doc.fontSize(9.5).fillColor('#334155').text(report.aiNarrative || '', { lineGap: 3 });
  doc.moveDown(1);

  // Core KPIs
  const writeSection = (heading, lines) => {
    doc.fontSize(11).fillColor('#1e2faf').text(heading);
    doc.moveDown(0.2);
    doc.fontSize(9.5).fillColor('#1e293b');
    for (const line of lines) {
      doc.text(`• ${line}`, { lineGap: 2 });
    }
    doc.moveDown(0.8);
  };

  writeSection('Revenue & Profit Summary', [
    `Gross Income: ${cur} ${s.revenueSummary.grossIncome.toFixed(2)}`,
    `Refunds: ${cur} ${s.revenueSummary.refunds.toFixed(2)}`,
    `Net Revenue: ${cur} ${s.revenueSummary.netRevenue.toFixed(2)}`,
    `Net Profit: ${cur} ${s.netProfit.amount.toFixed(2)}${s.netProfit.marginPct !== null ? ` (${s.netProfit.marginPct.toFixed(1)}% margin)` : ''}`,
  ]);

  writeSection('Expense Summary', [
    `Total Expenses: ${cur} ${s.expenseSummary.totalExpenses.toFixed(2)}`,
    `Driver Analysis: ${s.expenseSummary.driverSummary}`,
    ...(s.expenseSummary.topCategories || []).map(
      (c) => `${c.category}: ${cur} ${c.currentAmount.toFixed(2)} (${c.sharePct.toFixed(1)}%)`
    ),
  ]);

  writeSection('Cash-Flow Analysis', [
    `Total Inflow: ${cur} ${s.cashFlowAnalysis.totalInflow.toFixed(2)}`,
    `Total Outflow: ${cur} ${s.cashFlowAnalysis.totalOutflow.toFixed(2)}`,
    `Net Cash Flow: ${cur} ${s.cashFlowAnalysis.netCashFlow.toFixed(2)}`,
    `All-Time Cash Balance: ${cur} ${s.cashFlowAnalysis.cashBalance.toFixed(2)}`,
    `Forecast Note: ${s.cashFlowAnalysis.forecastDisclaimer}`,
  ]);

  writeSection('Invoice Status', [
    `Outstanding Receivables: ${cur} ${s.invoiceStatus.outstandingReceivables.toFixed(2)}`,
    `Outstanding Payables: ${cur} ${s.invoiceStatus.outstandingPayables.toFixed(2)}`,
    `Overdue Invoices: ${s.invoiceStatus.overdueCount} (${cur} ${s.invoiceStatus.overdueAmount.toFixed(2)})`,
    `Paid Invoices: ${s.invoiceStatus.paidCount}`,
  ]);

  writeSection('Unusual Transactions (Review Alerts Only)', [
    `Pending Review Alerts: ${s.unusualTransactions.pendingCount}`,
    ...(s.unusualTransactions.items || []).slice(0, 5).map(
      (a) => `[${a.severity.toUpperCase()}] ${a.transactionCode}: ${a.explanation}`
    ),
  ]);

  if (s.sourceReferences?.length) {
    writeSection(
      'Source Document References',
      s.sourceReferences.map((r) => `${r.documentName} (${r.documentType}, ${r.pageCount} page(s))`)
    );
  }

  doc.moveDown(0.5);
  doc
    .fontSize(8)
    .fillColor('#94a3b8')
    .text(
      'Disclaimer: Figures are calculated deterministically from organization ledger records. Automated anomaly flags are review alerts only and do not indicate proven fraud. Forecasted cash flow figures are statistical baseline estimates, not guaranteed outcomes.',
      { align: 'center' }
    );

  doc.end();
};
