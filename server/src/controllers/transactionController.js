import { asyncHandler } from '../utils/asyncHandler.js';
import { getRequestMeta } from '../services/auditService.js';
import * as transactionService from '../services/finance/transactionService.js';

export const create = asyncHandler(async (req, res) => {
  const transaction = await transactionService.createTransaction(
    req.organizationId,
    req.organization.currency,
    req.user,
    req.body,
    getRequestMeta(req)
  );

  res.status(201).json({
    success: true,
    message: 'Transaction created successfully',
    data: { transaction },
  });
});

export const list = asyncHandler(async (req, res) => {
  const result = await transactionService.listTransactions(req.organizationId, req.query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getOne = asyncHandler(async (req, res) => {
  const transaction = await transactionService.getTransactionById(
    req.organizationId,
    req.params.id
  );

  res.status(200).json({
    success: true,
    data: { transaction },
  });
});

export const update = asyncHandler(async (req, res) => {
  const transaction = await transactionService.updateTransaction(
    req.organizationId,
    req.user,
    req.params.id,
    req.body,
    getRequestMeta(req)
  );

  res.status(200).json({
    success: true,
    message: 'Transaction updated successfully',
    data: { transaction },
  });
});

export const remove = asyncHandler(async (req, res) => {
  const result = await transactionService.deleteTransaction(
    req.organizationId,
    req.user,
    req.params.id,
    getRequestMeta(req)
  );

  res.status(200).json({
    success: true,
    message: 'Transaction deleted successfully',
    data: result,
  });
});

export const importCsv = asyncHandler(async (req, res) => {
  const result = await transactionService.importTransactionsFromCsv(
    req.organizationId,
    req.organization.currency,
    req.user,
    req.body.csvContent,
    getRequestMeta(req)
  );

  res.status(200).json({
    success: true,
    message: `Imported ${result.importedCount} transaction(s)${result.failedCount ? ` (${result.failedCount} skipped)` : ''}.`,
    data: result,
  });
});

export const exportCsv = asyncHandler(async (req, res) => {
  const csv = await transactionService.exportTransactionsToCsv(req.organizationId, req.query);
  const filename = `finsight-transactions-${new Date().toISOString().slice(0, 10)}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});
