import { z } from 'zod';
import {
  PAYMENT_METHODS,
  SUPPORTED_CURRENCIES,
  TRANSACTION_CATEGORIES,
  TRANSACTION_TYPES,
} from '../utils/constants.js';
import { DATE_PRESETS } from '../utils/dateRanges.js';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');

const amountSchema = z
  .union([z.number(), z.string()])
  .transform((val) => String(val).trim().replace(/,/g, ''))
  .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) > 0, {
    message: 'Amount must be a positive number with up to 2 decimal places',
  });

const dateSchema = z
  .string()
  .min(1, 'Date is required')
  .refine((val) => !Number.isNaN(new Date(val).getTime()), {
    message: 'Please provide a valid date',
  });

export const createTransactionSchema = {
  body: z.object({
    type: z.enum(TRANSACTION_TYPES),
    amount: amountSchema,
    currency: z.enum(SUPPORTED_CURRENCIES).optional(),
    category: z.enum(TRANSACTION_CATEGORIES),
    counterparty: z.string().trim().max(160).optional().default(''),
    description: z.string().trim().max(500).optional().default(''),
    transactionDate: dateSchema,
    paymentMethod: z.enum(PAYMENT_METHODS).optional().default('bank_transfer'),
    referenceNumber: z.string().trim().max(80).optional().default(''),
  }),
};

export const updateTransactionSchema = {
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      type: z.enum(TRANSACTION_TYPES).optional(),
      amount: amountSchema.optional(),
      currency: z.enum(SUPPORTED_CURRENCIES).optional(),
      category: z.enum(TRANSACTION_CATEGORIES).optional(),
      counterparty: z.string().trim().max(160).optional(),
      description: z.string().trim().max(500).optional(),
      transactionDate: dateSchema.optional(),
      paymentMethod: z.enum(PAYMENT_METHODS).optional(),
      referenceNumber: z.string().trim().max(80).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const transactionIdSchema = {
  params: z.object({
    id: objectIdSchema,
  }),
};

export const listTransactionsSchema = {
  query: z.object({
    page: z.coerce.number().int().positive().optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
    q: z.string().trim().max(120).optional().default(''),
    type: z.enum(TRANSACTION_TYPES).optional(),
    category: z.enum(TRANSACTION_CATEGORIES).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS).optional(),
    currency: z.enum(SUPPORTED_CURRENCIES).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    sortBy: z.enum(['transactionDate', 'amount', 'category', 'createdAt']).optional().default('transactionDate'),
    sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  }),
};

export const importCsvSchema = {
  body: z.object({
    csvContent: z
      .string()
      .min(1, 'CSV content is required')
      .max(2 * 1024 * 1024, 'CSV content must not exceed 2 MB'),
  }),
};

export const financePeriodSchema = {
  query: z.object({
    period: z.enum(DATE_PRESETS).optional().default('this_month'),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    groupBy: z.enum(['month', 'quarter', 'year']).optional().default('month'),
  }),
};

export const csvRowSchema = z.object({
  type: z.enum(TRANSACTION_TYPES),
  amount: amountSchema,
  currency: z.enum(SUPPORTED_CURRENCIES).optional(),
  category: z.enum(TRANSACTION_CATEGORIES).optional().default('other'),
  counterparty: z.string().trim().max(160).optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
  transactionDate: dateSchema,
  paymentMethod: z.enum(PAYMENT_METHODS).optional().default('bank_transfer'),
  referenceNumber: z.string().trim().max(80).optional().default(''),
});
