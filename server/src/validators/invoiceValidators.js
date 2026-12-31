import { z } from 'zod';
import {
  INVOICE_DIRECTIONS,
  INVOICE_STATUSES,
  SUPPORTED_CURRENCIES,
} from '../utils/constants.js';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');

const nonNegativeAmountSchema = z
  .union([z.number(), z.string()])
  .transform((val) => String(val).trim().replace(/,/g, ''))
  .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) >= 0, {
    message: 'Amount must be a non-negative number (max 2 decimal places)',
  });

const positiveAmountSchema = nonNegativeAmountSchema.refine((val) => Number(val) > 0, {
  message: 'Amount must be greater than zero',
});

const dateSchema = z
  .string()
  .min(1, 'Date is required')
  .refine((val) => !Number.isNaN(new Date(val).getTime()), {
    message: 'Please provide a valid date',
  });

const lineItemSchema = z.object({
  description: z.string().trim().min(1, 'Line item description required').max(240),
  quantity: z.coerce.number().positive('Quantity must be greater than 0').max(100000),
  unitPrice: positiveAmountSchema,
});

export const createInvoiceSchema = {
  body: z
    .object({
      invoiceNumber: z.string().trim().min(2).max(40).optional(),
      direction: z.enum(INVOICE_DIRECTIONS).optional().default('sales'),
      partyName: z.string().trim().min(2, 'Customer or supplier name is required').max(160),
      partyEmail: z.string().trim().email('Invalid email').optional().or(z.literal('')),
      partyPhone: z.string().trim().max(30).optional().default(''),
      partyTaxId: z.string().trim().max(60).optional().default(''),
      issueDate: dateSchema,
      dueDate: dateSchema,
      currency: z.enum(SUPPORTED_CURRENCIES).optional(),
      lineItems: z.array(lineItemSchema).max(100).optional().default([]),
      subtotal: nonNegativeAmountSchema.optional(),
      taxAmount: nonNegativeAmountSchema.optional().default('0'),
      amountPaid: nonNegativeAmountSchema.optional().default('0'),
      status: z.enum(INVOICE_STATUSES).optional().default('unpaid'),
      notes: z.string().trim().max(1000).optional().default(''),
    })
    .refine(
      (data) => data.lineItems.length > 0 || (data.subtotal !== undefined && Number(data.subtotal) > 0),
      {
        message: 'Provide either line items or a positive subtotal amount',
        path: ['subtotal'],
      }
    )
    .refine((data) => new Date(data.dueDate) >= new Date(data.issueDate), {
      message: 'Due date cannot be earlier than issue date',
      path: ['dueDate'],
    }),
};

export const updateInvoiceSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      invoiceNumber: z.string().trim().min(2).max(40).optional(),
      direction: z.enum(INVOICE_DIRECTIONS).optional(),
      partyName: z.string().trim().min(2).max(160).optional(),
      partyEmail: z.string().trim().email('Invalid email').optional().or(z.literal('')),
      partyPhone: z.string().trim().max(30).optional(),
      partyTaxId: z.string().trim().max(60).optional(),
      issueDate: dateSchema.optional(),
      dueDate: dateSchema.optional(),
      currency: z.enum(SUPPORTED_CURRENCIES).optional(),
      lineItems: z.array(lineItemSchema).max(100).optional(),
      subtotal: nonNegativeAmountSchema.optional(),
      taxAmount: nonNegativeAmountSchema.optional(),
      amountPaid: nonNegativeAmountSchema.optional(),
      status: z.enum(INVOICE_STATUSES).optional(),
      notes: z.string().trim().max(1000).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const invoiceIdSchema = {
  params: z.object({ id: objectIdSchema }),
};

export const listInvoicesSchema = {
  query: z.object({
    page: z.coerce.number().int().positive().optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
    q: z.string().trim().max(120).optional().default(''),
    direction: z.enum(INVOICE_DIRECTIONS).optional(),
    status: z.enum(INVOICE_STATUSES).optional(),
    overdueOnly: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
    sortBy: z.enum(['dueDate', 'issueDate', 'totalAmount', 'createdAt']).optional().default('dueDate'),
    sortOrder: z.enum(['asc', 'desc']).optional().default('asc'),
  }),
};
