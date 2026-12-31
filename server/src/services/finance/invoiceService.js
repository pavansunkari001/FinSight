import mongoose from 'mongoose';
import { Invoice } from '../../models/Invoice.js';
import { ApiError } from '../../utils/ApiError.js';
import { AUDIT_ACTIONS } from '../../utils/constants.js';
import { minorToDecimalString, minorToNumber, toMinorUnits } from '../../utils/money.js';
import { recordAuditLog } from '../auditService.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toDecimal128 = (minor) =>
  mongoose.Types.Decimal128.fromString(minorToDecimalString(minor));

const startOfTodayUtc = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

/**
 * Pure helper: computes effective overdue status, daysOverdue, and balanceDue.
 */
export const computeInvoiceState = (invoice, now = new Date()) => {
  const totalMinor = toMinorUnits(invoice.totalAmount);
  const paidMinor = toMinorUnits(invoice.amountPaid || 0);
  const balanceMinor = totalMinor - paidMinor > 0n ? totalMinor - paidMinor : 0n;
  const due = new Date(invoice.dueDate);
  const today = startOfTodayUtc(now);

  const nonOverdueStatuses = new Set(['draft', 'paid', 'cancelled']);
  const isOverdue =
    balanceMinor > 0n && !nonOverdueStatuses.has(invoice.status) && due < today;

  let effectiveStatus = invoice.status;
  if (invoice.status !== 'cancelled' && invoice.status !== 'draft') {
    if (balanceMinor === 0n && totalMinor > 0n) {
      effectiveStatus = 'paid';
    } else if (isOverdue) {
      effectiveStatus = 'overdue';
    } else if (paidMinor > 0n && balanceMinor > 0n) {
      effectiveStatus = 'partially_paid';
    } else {
      effectiveStatus = 'unpaid';
    }
  }

  const daysOverdue = isOverdue ? Math.max(1, Math.floor((today - due) / DAY_MS)) : 0;

  return {
    totalMinor,
    paidMinor,
    balanceMinor,
    isOverdue,
    effectiveStatus,
    daysOverdue,
  };
};

/**
 * Pure helper: calculates line item totals, subtotal, tax, and grand total in BigInt minor units.
 */
export const calculateInvoiceAmounts = ({ lineItems = [], subtotal, taxAmount = '0' }) => {
  let subtotalMinor = 0n;
  const normalizedItems = [];

  if (lineItems.length > 0) {
    for (const item of lineItems) {
      const unitMinor = toMinorUnits(item.unitPrice);
      // Multiply quantity carefully with integer scaling (1000x) to avoid float drift
      const qtyScaled = BigInt(Math.round(Number(item.quantity) * 1000));
      const lineMinor = (unitMinor * qtyScaled + 500n) / 1000n;
      subtotalMinor += lineMinor;
      normalizedItems.push({
        description: item.description,
        quantity: Number(item.quantity),
        unitPrice: toDecimal128(unitMinor),
        lineTotal: toDecimal128(lineMinor),
      });
    }
  } else {
    subtotalMinor = toMinorUnits(subtotal);
  }

  const taxMinor = toMinorUnits(taxAmount || '0');
  const totalMinor = subtotalMinor + taxMinor;

  return {
    normalizedItems,
    subtotalMinor,
    taxMinor,
    totalMinor,
  };
};

const generateInvoiceNumber = async (organizationId, direction = 'sales') => {
  const prefix = direction === 'purchase' ? 'BILL' : 'INV';
  const year = new Date().getUTCFullYear();
  const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`);

  const recent = await Invoice.find({
    organizationId,
    invoiceNumber: { $regex: `^${prefix}-${year}-` },
  })
    .select('invoiceNumber')
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  let maxSeq = 0;
  for (const inv of recent) {
    const match = inv.invoiceNumber.match(pattern);
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (num > maxSeq) maxSeq = num;
    }
  }

  return `${prefix}-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
};

const serializeInvoice = (doc, now = new Date()) => {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const state = computeInvoiceState(obj, now);

  return {
    id: obj._id.toString(),
    organizationId: obj.organizationId.toString(),
    invoiceNumber: obj.invoiceNumber,
    direction: obj.direction,
    partyName: obj.partyName,
    partyEmail: obj.partyEmail || '',
    partyPhone: obj.partyPhone || '',
    partyTaxId: obj.partyTaxId || '',
    issueDate: obj.issueDate,
    dueDate: obj.dueDate,
    currency: obj.currency,
    lineItems: (obj.lineItems || []).map((li) => ({
      description: li.description,
      quantity: li.quantity,
      unitPrice: minorToNumber(toMinorUnits(li.unitPrice)),
      lineTotal: minorToNumber(toMinorUnits(li.lineTotal)),
    })),
    subtotal: minorToNumber(toMinorUnits(obj.subtotal)),
    taxAmount: minorToNumber(toMinorUnits(obj.taxAmount)),
    totalAmount: minorToNumber(state.totalMinor),
    amountPaid: minorToNumber(state.paidMinor),
    balanceDue: minorToNumber(state.balanceMinor),
    status: state.effectiveStatus,
    storedStatus: obj.status,
    isOverdue: state.isOverdue,
    daysOverdue: state.daysOverdue,
    notes: obj.notes || '',
    documentId: obj.documentId ? obj.documentId.toString() : null,
    createdBy: obj.createdBy,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

export const createInvoice = async (organizationId, organizationCurrency, user, payload, meta = {}) => {
  const invoiceNumber = payload.invoiceNumber
    ? payload.invoiceNumber.trim().toUpperCase()
    : await generateInvoiceNumber(organizationId, payload.direction);

  const duplicate = await Invoice.findOne({ organizationId, invoiceNumber }).select('_id');
  if (duplicate) {
    throw ApiError.conflict(
      `Invoice number "${invoiceNumber}" already exists in your organization`,
      'DUPLICATE_INVOICE_NUMBER'
    );
  }

  const amounts = calculateInvoiceAmounts(payload);
  const amountPaidMinor = toMinorUnits(payload.amountPaid || '0');
  if (amountPaidMinor > amounts.totalMinor) {
    throw ApiError.badRequest(
      'Amount paid cannot exceed total invoice amount',
      undefined,
      'OVERPAYMENT_ERROR'
    );
  }

  let initialStatus = payload.status || 'unpaid';
  if (initialStatus !== 'draft' && initialStatus !== 'cancelled') {
    if (amountPaidMinor >= amounts.totalMinor && amounts.totalMinor > 0n) {
      initialStatus = 'paid';
    } else if (amountPaidMinor > 0n) {
      initialStatus = 'partially_paid';
    } else if (new Date(payload.dueDate) < startOfTodayUtc()) {
      initialStatus = 'overdue';
    } else {
      initialStatus = 'unpaid';
    }
  }

  const invoice = await Invoice.create({
    organizationId,
    invoiceNumber,
    direction: payload.direction,
    partyName: payload.partyName,
    partyEmail: payload.partyEmail || '',
    partyPhone: payload.partyPhone || '',
    partyTaxId: payload.partyTaxId || '',
    issueDate: new Date(payload.issueDate),
    dueDate: new Date(payload.dueDate),
    currency: payload.currency || organizationCurrency || 'INR',
    lineItems: amounts.normalizedItems,
    subtotal: toDecimal128(amounts.subtotalMinor),
    taxAmount: toDecimal128(amounts.taxMinor),
    totalAmount: toDecimal128(amounts.totalMinor),
    amountPaid: toDecimal128(amountPaidMinor),
    status: initialStatus,
    notes: payload.notes || '',
    createdBy: user._id,
  });

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.INVOICE_CREATED,
    resourceType: 'Invoice',
    resourceId: invoice._id,
    metadata: {
      invoiceNumber: invoice.invoiceNumber,
      direction: invoice.direction,
      partyName: invoice.partyName,
      totalAmount: minorToDecimalString(amounts.totalMinor),
      status: invoice.status,
    },
    ...meta,
  });

  return serializeInvoice(invoice);
};

export const listInvoices = async (organizationId, query = {}) => {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const filter = { organizationId: new mongoose.Types.ObjectId(organizationId) };
  const today = startOfTodayUtc();

  if (query.direction) filter.direction = query.direction;

  if (query.overdueOnly || query.status === 'overdue') {
    filter.dueDate = { $lt: today };
    filter.status = { $in: ['unpaid', 'partially_paid', 'overdue'] };
  } else if (query.status) {
    filter.status = query.status;
  }

  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ invoiceNumber: regex }, { partyName: regex }, { partyEmail: regex }];
  }

  const sortField = query.sortBy || 'dueDate';
  const sortDir = query.sortOrder === 'desc' ? -1 : 1;

  const [rows, total] = await Promise.all([
    Invoice.find(filter)
      .sort({ [sortField]: sortDir, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Invoice.countDocuments(filter),
  ]);

  const invoices = rows.map((row) => serializeInvoice(row));

  return {
    invoices,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

export const getInvoiceById = async (organizationId, id) => {
  const invoice = await Invoice.findOne({ _id: id, organizationId });
  if (!invoice) {
    throw ApiError.notFound('Invoice not found', 'INVOICE_NOT_FOUND');
  }
  return serializeInvoice(invoice);
};

export const updateInvoice = async (organizationId, user, id, payload, meta = {}) => {
  const invoice = await Invoice.findOne({ _id: id, organizationId });
  if (!invoice) {
    throw ApiError.notFound('Invoice not found', 'INVOICE_NOT_FOUND');
  }

  if (payload.invoiceNumber !== undefined) {
    const normalized = payload.invoiceNumber.trim().toUpperCase();
    if (normalized !== invoice.invoiceNumber) {
      const dup = await Invoice.findOne({
        organizationId,
        invoiceNumber: normalized,
        _id: { $ne: invoice._id },
      }).select('_id');
      if (dup) {
        throw ApiError.conflict(
          `Invoice number "${normalized}" already exists in your organization`,
          'DUPLICATE_INVOICE_NUMBER'
        );
      }
      invoice.invoiceNumber = normalized;
    }
  }

  for (const field of ['direction', 'partyName', 'partyEmail', 'partyPhone', 'partyTaxId', 'currency', 'notes']) {
    if (payload[field] !== undefined) invoice[field] = payload[field];
  }
  if (payload.issueDate !== undefined) invoice.issueDate = new Date(payload.issueDate);
  if (payload.dueDate !== undefined) invoice.dueDate = new Date(payload.dueDate);

  if (invoice.dueDate < invoice.issueDate) {
    throw ApiError.badRequest('Due date cannot be earlier than issue date', undefined, 'INVALID_DATES');
  }

  if (payload.lineItems !== undefined || payload.subtotal !== undefined || payload.taxAmount !== undefined) {
    const nextAmounts = calculateInvoiceAmounts({
      lineItems: payload.lineItems ?? [],
      subtotal: payload.subtotal ?? minorToDecimalString(toMinorUnits(invoice.subtotal)),
      taxAmount: payload.taxAmount ?? minorToDecimalString(toMinorUnits(invoice.taxAmount)),
    });
    if (payload.lineItems !== undefined) {
      invoice.lineItems = nextAmounts.normalizedItems;
    }
    invoice.subtotal = toDecimal128(nextAmounts.subtotalMinor);
    invoice.taxAmount = toDecimal128(nextAmounts.taxMinor);
    invoice.totalAmount = toDecimal128(nextAmounts.totalMinor);
  }

  const totalMinor = toMinorUnits(invoice.totalAmount);
  const nextPaidMinor =
    payload.amountPaid !== undefined
      ? toMinorUnits(payload.amountPaid)
      : payload.status === 'paid'
        ? totalMinor
        : toMinorUnits(invoice.amountPaid);

  if (nextPaidMinor > totalMinor) {
    throw ApiError.badRequest(
      'Amount paid cannot exceed total invoice amount',
      undefined,
      'OVERPAYMENT_ERROR'
    );
  }
  invoice.amountPaid = toDecimal128(nextPaidMinor);

  if (payload.status === 'draft' || payload.status === 'cancelled') {
    invoice.status = payload.status;
  } else {
    const state = computeInvoiceState({
      totalAmount: invoice.totalAmount,
      amountPaid: invoice.amountPaid,
      dueDate: invoice.dueDate,
      status: payload.status || invoice.status,
    });
    invoice.status = state.effectiveStatus;
  }

  invoice.updatedBy = user._id;
  await invoice.save();

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.INVOICE_UPDATED,
    resourceType: 'Invoice',
    resourceId: invoice._id,
    metadata: {
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      amountPaid: minorToDecimalString(toMinorUnits(invoice.amountPaid)),
    },
    ...meta,
  });

  return serializeInvoice(invoice);
};

export const deleteInvoice = async (organizationId, user, id, meta = {}) => {
  const invoice = await Invoice.findOneAndDelete({ _id: id, organizationId });
  if (!invoice) {
    throw ApiError.notFound('Invoice not found', 'INVOICE_NOT_FOUND');
  }

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.INVOICE_DELETED,
    resourceType: 'Invoice',
    resourceId: invoice._id,
    metadata: { invoiceNumber: invoice.invoiceNumber, partyName: invoice.partyName },
    ...meta,
  });

  return { deletedId: invoice._id.toString(), invoiceNumber: invoice.invoiceNumber };
};

export const getOverdueInvoices = async (organizationId) => {
  const today = startOfTodayUtc();
  const rows = await Invoice.find({
    organizationId: new mongoose.Types.ObjectId(organizationId),
    dueDate: { $lt: today },
    status: { $in: ['unpaid', 'partially_paid', 'overdue'] },
  })
    .sort({ dueDate: 1 })
    .lean();

  let receivablesMinor = 0n;
  let payablesMinor = 0n;
  const serialized = [];

  for (const row of rows) {
    const state = computeInvoiceState(row);
    if (!state.isOverdue) continue;
    if (row.direction === 'purchase') payablesMinor += state.balanceMinor;
    else receivablesMinor += state.balanceMinor;
    serialized.push(serializeInvoice(row));
  }

  return {
    count: serialized.length,
    totalOverdueReceivables: minorToNumber(receivablesMinor),
    totalOverduePayables: minorToNumber(payablesMinor),
    totalOverdueAmount: minorToNumber(receivablesMinor + payablesMinor),
    invoices: serialized,
  };
};

export const getInvoiceSummaryStats = async (organizationId) => {
  const rows = await Invoice.find({
    organizationId: new mongoose.Types.ObjectId(organizationId),
    status: { $nin: ['draft', 'cancelled'] },
  })
    .select('direction status totalAmount amountPaid dueDate')
    .lean();

  let outstandingCount = 0;
  let outstandingReceivablesMinor = 0n;
  let outstandingPayablesMinor = 0n;
  let overdueCount = 0;
  let overdueAmountMinor = 0n;
  let paidCount = 0;

  for (const row of rows) {
    const state = computeInvoiceState(row);
    if (state.balanceMinor === 0n) {
      paidCount += 1;
      continue;
    }
    outstandingCount += 1;
    if (row.direction === 'purchase') outstandingPayablesMinor += state.balanceMinor;
    else outstandingReceivablesMinor += state.balanceMinor;

    if (state.isOverdue) {
      overdueCount += 1;
      overdueAmountMinor += state.balanceMinor;
    }
  }

  return {
    outstandingCount,
    outstandingReceivables: minorToNumber(outstandingReceivablesMinor),
    outstandingPayables: minorToNumber(outstandingPayablesMinor),
    overdueCount,
    overdueAmount: minorToNumber(overdueAmountMinor),
    paidCount,
  };
};

export const listParties = async (organizationId, direction = 'sales') => {
  const rows = await Invoice.find({
    organizationId: new mongoose.Types.ObjectId(organizationId),
    direction,
    status: { $ne: 'cancelled' },
  }).lean();

  const map = new Map();
  for (const row of rows) {
    const key = row.partyName.trim().toLowerCase();
    const state = computeInvoiceState(row);
    const entry = map.get(key) || {
      name: row.partyName,
      email: row.partyEmail || '',
      phone: row.partyPhone || '',
      taxId: row.partyTaxId || '',
      invoiceCount: 0,
      totalBilledMinor: 0n,
      outstandingMinor: 0n,
      overdueCount: 0,
    };
    entry.invoiceCount += 1;
    entry.totalBilledMinor += state.totalMinor;
    entry.outstandingMinor += state.balanceMinor;
    if (state.isOverdue) entry.overdueCount += 1;
    if (!entry.email && row.partyEmail) entry.email = row.partyEmail;
    if (!entry.phone && row.partyPhone) entry.phone = row.partyPhone;
    map.set(key, entry);
  }

  return [...map.values()]
    .map((p) => ({
      name: p.name,
      email: p.email,
      phone: p.phone,
      taxId: p.taxId,
      invoiceCount: p.invoiceCount,
      totalBilled: minorToNumber(p.totalBilledMinor),
      outstandingBalance: minorToNumber(p.outstandingMinor),
      overdueCount: p.overdueCount,
    }))
    .sort((a, b) => b.totalBilled - a.totalBilled);
};
