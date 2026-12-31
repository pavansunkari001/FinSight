import { asyncHandler } from '../utils/asyncHandler.js';
import { getRequestMeta } from '../services/auditService.js';
import * as invoiceService from '../services/finance/invoiceService.js';

export const create = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.createInvoice(
    req.organizationId,
    req.organization.currency,
    req.user,
    req.body,
    getRequestMeta(req)
  );
  res.status(201).json({
    success: true,
    message: 'Invoice created successfully',
    data: { invoice },
  });
});

export const list = asyncHandler(async (req, res) => {
  const result = await invoiceService.listInvoices(req.organizationId, req.query);
  res.status(200).json({ success: true, data: result });
});

export const getOne = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.getInvoiceById(req.organizationId, req.params.id);
  res.status(200).json({ success: true, data: { invoice } });
});

export const update = asyncHandler(async (req, res) => {
  const invoice = await invoiceService.updateInvoice(
    req.organizationId,
    req.user,
    req.params.id,
    req.body,
    getRequestMeta(req)
  );
  res.status(200).json({
    success: true,
    message: 'Invoice updated successfully',
    data: { invoice },
  });
});

export const remove = asyncHandler(async (req, res) => {
  const result = await invoiceService.deleteInvoice(
    req.organizationId,
    req.user,
    req.params.id,
    getRequestMeta(req)
  );
  res.status(200).json({
    success: true,
    message: 'Invoice deleted successfully',
    data: result,
  });
});

export const overdue = asyncHandler(async (req, res) => {
  const result = await invoiceService.getOverdueInvoices(req.organizationId);
  res.status(200).json({ success: true, data: result });
});

export const summary = asyncHandler(async (req, res) => {
  const result = await invoiceService.getInvoiceSummaryStats(req.organizationId);
  res.status(200).json({ success: true, data: result });
});

export const parties = asyncHandler(async (req, res) => {
  const direction = req.query.direction === 'purchase' ? 'purchase' : 'sales';
  const result = await invoiceService.listParties(req.organizationId, direction);
  res.status(200).json({ success: true, data: { parties: result } });
});
