import crypto from 'crypto';
import mongoose from 'mongoose';
import { Transaction } from '../../models/Transaction.js';
import { ApiError } from '../../utils/ApiError.js';
import { AUDIT_ACTIONS } from '../../utils/constants.js';
import { parseCsv, toCsv } from '../../utils/csv.js';
import { toDecimalString } from '../../utils/money.js';
import { recordAuditLog } from '../auditService.js';
import { csvRowSchema } from '../../validators/financeValidators.js';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const generateTransactionCode = (date = new Date()) => {
  const d = new Date(date);
  const ym = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TXN-${ym}-${rand}`;
};

const serializeTransaction = (doc) => {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const decimalStr =
    obj.amountDecimal || toDecimalString(obj.amount !== undefined ? obj.amount : 0);
  return {
    id: (obj._id || obj.id).toString(),
    organizationId: obj.organizationId.toString(),
    transactionId: obj.transactionId,
    type: obj.type,
    amount: Number(decimalStr),
    amountDecimal: decimalStr,
    currency: obj.currency,
    category: obj.category,
    counterparty: obj.counterparty || '',
    description: obj.description || '',
    transactionDate: obj.transactionDate,
    paymentMethod: obj.paymentMethod,
    referenceNumber: obj.referenceNumber || '',
    source: obj.source,
    createdBy: obj.createdBy,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

const buildFilter = (organizationId, query = {}) => {
  const filter = { organizationId: new mongoose.Types.ObjectId(organizationId) };

  if (query.type) filter.type = query.type;
  if (query.category) filter.category = query.category;
  if (query.paymentMethod) filter.paymentMethod = query.paymentMethod;
  if (query.currency) filter.currency = query.currency;

  if (query.startDate || query.endDate) {
    filter.transactionDate = {};
    if (query.startDate) {
      filter.transactionDate.$gte = new Date(query.startDate);
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      end.setUTCHours(23, 59, 59, 999);
      filter.transactionDate.$lte = end;
    }
  }

  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [
      { description: regex },
      { counterparty: regex },
      { referenceNumber: regex },
      { transactionId: regex },
    ];
  }

  return filter;
};

export const createTransaction = async (organizationId, organizationCurrency, user, payload, meta = {}) => {
  const transactionDate = new Date(payload.transactionDate);
  const amountDecimal = mongoose.Types.Decimal128.fromString(toDecimalString(payload.amount));

  const tx = await Transaction.create({
    organizationId,
    transactionId: generateTransactionCode(transactionDate),
    type: payload.type,
    amount: amountDecimal,
    currency: payload.currency || organizationCurrency || 'INR',
    category: payload.category,
    counterparty: payload.counterparty || '',
    description: payload.description || '',
    transactionDate,
    paymentMethod: payload.paymentMethod || 'bank_transfer',
    referenceNumber: payload.referenceNumber || '',
    source: 'manual',
    createdBy: user._id,
  });

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.TRANSACTION_CREATED,
    resourceType: 'Transaction',
    resourceId: tx._id,
    metadata: {
      transactionId: tx.transactionId,
      type: tx.type,
      amount: toDecimalString(tx.amount),
      currency: tx.currency,
      category: tx.category,
    },
    ...meta,
  });

  return serializeTransaction(tx);
};

export const listTransactions = async (organizationId, query = {}) => {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const sortField = query.sortBy || 'transactionDate';
  const sortDir = query.sortOrder === 'asc' ? 1 : -1;
  const filter = buildFilter(organizationId, query);

  const [rows, total] = await Promise.all([
    Transaction.find(filter)
      .populate('createdBy', 'name email role')
      .sort({ [sortField]: sortDir, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Transaction.countDocuments(filter),
  ]);

  return {
    transactions: rows.map(serializeTransaction),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

export const getTransactionById = async (organizationId, id) => {
  const tx = await Transaction.findOne({ _id: id, organizationId }).populate(
    'createdBy',
    'name email role'
  );
  if (!tx) {
    throw ApiError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
  }
  return serializeTransaction(tx);
};

export const updateTransaction = async (organizationId, user, id, payload, meta = {}) => {
  const tx = await Transaction.findOne({ _id: id, organizationId });
  if (!tx) {
    throw ApiError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
  }

  const updatedFields = [];
  for (const key of ['type', 'currency', 'category', 'counterparty', 'description', 'paymentMethod', 'referenceNumber']) {
    if (payload[key] !== undefined) {
      tx[key] = payload[key];
      updatedFields.push(key);
    }
  }

  if (payload.amount !== undefined) {
    tx.amount = mongoose.Types.Decimal128.fromString(toDecimalString(payload.amount));
    updatedFields.push('amount');
  }

  if (payload.transactionDate !== undefined) {
    tx.transactionDate = new Date(payload.transactionDate);
    updatedFields.push('transactionDate');
  }

  tx.updatedBy = user._id;
  await tx.save();

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.TRANSACTION_UPDATED,
    resourceType: 'Transaction',
    resourceId: tx._id,
    metadata: {
      transactionId: tx.transactionId,
      updatedFields,
    },
    ...meta,
  });

  return serializeTransaction(tx);
};

export const deleteTransaction = async (organizationId, user, id, meta = {}) => {
  const tx = await Transaction.findOneAndDelete({ _id: id, organizationId });
  if (!tx) {
    throw ApiError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
  }

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.TRANSACTION_DELETED,
    resourceType: 'Transaction',
    resourceId: tx._id,
    metadata: {
      transactionId: tx.transactionId,
      type: tx.type,
      amount: toDecimalString(tx.amount),
      currency: tx.currency,
    },
    ...meta,
  });

  return { deletedId: tx._id.toString(), transactionId: tx.transactionId };
};

export const importTransactionsFromCsv = async (
  organizationId,
  organizationCurrency,
  user,
  csvContent,
  meta = {}
) => {
  const { records } = parseCsv(csvContent);
  if (records.length === 0) {
    throw ApiError.badRequest('CSV file contains no data rows', undefined, 'EMPTY_CSV');
  }

  if (records.length > 500) {
    throw ApiError.badRequest(
      'Maximum 500 transactions can be imported per batch',
      undefined,
      'CSV_LIMIT_EXCEEDED'
    );
  }

  const docs = [];
  const errors = [];

  for (const { rowNumber, data } of records) {
    const candidate = {
      type: (data.type || '').toLowerCase(),
      amount: data.amount,
      currency: data.currency ? data.currency.toUpperCase() : organizationCurrency || 'INR',
      category: (data.category || 'other').toLowerCase(),
      counterparty: data.counterparty || data.vendor || data.customer || '',
      description: data.description || '',
      transactionDate: data.transactiondate || data.transaction_date || data.date || '',
      paymentMethod: (data.paymentmethod || data.payment_method || 'bank_transfer')
        .toLowerCase()
        .replace(/\s+/g, '_'),
      referenceNumber: data.referencenumber || data.reference_number || data.reference || '',
    };

    const parsed = csvRowSchema.safeParse(candidate);
    if (!parsed.success) {
      errors.push({
        row: rowNumber,
        errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      continue;
    }

    const txDate = new Date(parsed.data.transactionDate);
    docs.push({
      organizationId,
      transactionId: generateTransactionCode(txDate),
      type: parsed.data.type,
      amount: mongoose.Types.Decimal128.fromString(toDecimalString(parsed.data.amount)),
      currency: parsed.data.currency || organizationCurrency || 'INR',
      category: parsed.data.category,
      counterparty: parsed.data.counterparty,
      description: parsed.data.description,
      transactionDate: txDate,
      paymentMethod: parsed.data.paymentMethod,
      referenceNumber: parsed.data.referenceNumber,
      source: 'csv_import',
      createdBy: user._id,
    });
  }

  let inserted = [];
  if (docs.length > 0) {
    inserted = await Transaction.insertMany(docs, { ordered: false });
    await recordAuditLog({
      organizationId,
      userId: user._id,
      action: AUDIT_ACTIONS.TRANSACTIONS_IMPORTED,
      resourceType: 'Transaction',
      metadata: {
        importedCount: inserted.length,
        failedCount: errors.length,
      },
      ...meta,
    });
  }

  return {
    importedCount: inserted.length,
    failedCount: errors.length,
    errors,
  };
};

export const exportTransactionsToCsv = async (organizationId, query = {}) => {
  const filter = buildFilter(organizationId, query);
  const rows = await Transaction.find(filter)
    .sort({ transactionDate: -1 })
    .limit(5000);

  const headers = [
    { key: 'transactionId', label: 'transaction_id' },
    { key: 'transactionDate', label: 'date' },
    { key: 'type', label: 'type' },
    { key: 'amount', label: 'amount' },
    { key: 'currency', label: 'currency' },
    { key: 'category', label: 'category' },
    { key: 'counterparty', label: 'counterparty' },
    { key: 'description', label: 'description' },
    { key: 'paymentMethod', label: 'payment_method' },
    { key: 'referenceNumber', label: 'reference_number' },
    { key: 'source', label: 'source' },
  ];

  const data = rows.map((row) => ({
    transactionId: row.transactionId,
    transactionDate: new Date(row.transactionDate).toISOString().slice(0, 10),
    type: row.type,
    amount: toDecimalString(row.amount),
    currency: row.currency,
    category: row.category,
    counterparty: row.counterparty || '',
    description: row.description || '',
    paymentMethod: row.paymentMethod,
    referenceNumber: row.referenceNumber || '',
    source: row.source,
  }));

  return toCsv(headers, data);
};
