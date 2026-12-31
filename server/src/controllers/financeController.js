import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { getFinancialSummary } from '../services/finance/summaryService.js';
import { getRevenueAnalytics } from '../services/finance/revenueService.js';
import { getExpenseAnalytics } from '../services/finance/expenseService.js';
import { getCashFlowIntelligence } from '../services/finance/cashFlowService.js';

const withDateRangeError = (fn) => async (req, res) => {
  try {
    return await fn(req, res);
  } catch (err) {
    if (err.message?.includes('startDate') || err.message?.includes('date range')) {
      throw ApiError.badRequest(err.message, undefined, 'INVALID_DATE_RANGE');
    }
    throw err;
  }
};

export const summary = asyncHandler(
  withDateRangeError(async (req, res) => {
    const data = await getFinancialSummary(req.organizationId, req.query);
    res.status(200).json({
      success: true,
      currency: req.organization.currency,
      data,
    });
  })
);

export const revenue = asyncHandler(
  withDateRangeError(async (req, res) => {
    const data = await getRevenueAnalytics(req.organizationId, req.query);
    res.status(200).json({
      success: true,
      currency: req.organization.currency,
      data,
    });
  })
);

export const expenses = asyncHandler(
  withDateRangeError(async (req, res) => {
    const data = await getExpenseAnalytics(req.organizationId, req.query);
    res.status(200).json({
      success: true,
      currency: req.organization.currency,
      data,
    });
  })
);

export const cashFlow = asyncHandler(
  withDateRangeError(async (req, res) => {
    const data = await getCashFlowIntelligence(req.organizationId, req.query);
    res.status(200).json({
      success: true,
      currency: req.organization.currency,
      data,
    });
  })
);
