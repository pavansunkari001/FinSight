import mongoose from 'mongoose';
import {
  INVOICE_DIRECTIONS,
  INVOICE_STATUSES,
  SUPPORTED_CURRENCIES,
} from '../utils/constants.js';

const lineItemSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.01,
      default: 1,
    },
    unitPrice: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
    lineTotal: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'Organization ID is required'],
      index: true,
    },
    invoiceNumber: {
      type: String,
      required: [true, 'Invoice number is required'],
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    direction: {
      type: String,
      enum: INVOICE_DIRECTIONS,
      required: true,
      default: 'sales', // sales = customer receivable, purchase = supplier payable
    },
    partyName: {
      type: String,
      required: [true, 'Customer or supplier name is required'],
      trim: true,
      maxlength: 160,
    },
    partyEmail: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 160,
      default: '',
    },
    partyPhone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',
    },
    partyTaxId: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
    issueDate: {
      type: Date,
      required: [true, 'Issue date is required'],
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
      index: true,
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCIES,
      default: 'INR',
      uppercase: true,
    },
    lineItems: {
      type: [lineItemSchema],
      default: [],
    },
    subtotal: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
    taxAmount: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString('0.00'),
    },
    totalAmount: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
    },
    amountPaid: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString('0.00'),
    },
    status: {
      type: String,
      enum: INVOICE_STATUSES,
      default: 'unpaid',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Strictly prevent duplicate invoice numbers inside the same organization
invoiceSchema.index({ organizationId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ organizationId: 1, status: 1, dueDate: 1 });
invoiceSchema.index({ organizationId: 1, direction: 1, dueDate: 1 });
invoiceSchema.index({ organizationId: 1, partyName: 1 });

export const Invoice = mongoose.model('Invoice', invoiceSchema);
export default Invoice;
