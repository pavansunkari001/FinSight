import mongoose from 'mongoose';
import {
  PAYMENT_METHODS,
  SUPPORTED_CURRENCIES,
  TRANSACTION_CATEGORIES,
  TRANSACTION_SOURCES,
  TRANSACTION_TYPES,
} from '../utils/constants.js';
import { toDecimalString } from '../utils/money.js';

const transactionSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'Organization ID is required'],
      index: true,
    },
    transactionId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    type: {
      type: String,
      enum: TRANSACTION_TYPES,
      required: [true, 'Transaction type is required'],
    },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      required: [true, 'Amount is required'],
      validate: {
        validator(val) {
          if (val === null || val === undefined) return false;
          const num = Number(val.toString());
          return Number.isFinite(num) && num > 0;
        },
        message: 'Transaction amount must be a positive number',
      },
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCIES,
      default: 'INR',
      uppercase: true,
    },
    category: {
      type: String,
      enum: TRANSACTION_CATEGORIES,
      required: [true, 'Category is required'],
      default: 'other',
    },
    counterparty: {
      type: String,
      trim: true,
      maxlength: [160, 'Vendor/customer name must not exceed 160 characters'],
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description must not exceed 500 characters'],
      default: '',
    },
    transactionDate: {
      type: Date,
      required: [true, 'Transaction date is required'],
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'bank_transfer',
    },
    referenceNumber: {
      type: String,
      trim: true,
      maxlength: [80, 'Reference number must not exceed 80 characters'],
      default: '',
    },
    source: {
      type: String,
      enum: TRANSACTION_SOURCES,
      default: 'manual',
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
    toJSON: {
      transform(_doc, ret) {
        if (ret.amount !== undefined && ret.amount !== null) {
          const str = toDecimalString(ret.amount);
          ret.amount = Number(str);
          ret.amountDecimal = str;
        }
        return ret;
      },
    },
  }
);

transactionSchema.index({ organizationId: 1, transactionId: 1 }, { unique: true });
transactionSchema.index({ organizationId: 1, transactionDate: -1 });
transactionSchema.index({ organizationId: 1, type: 1, transactionDate: -1 });
transactionSchema.index({ organizationId: 1, category: 1, transactionDate: -1 });
transactionSchema.index({ organizationId: 1, counterparty: 1 });

export const Transaction = mongoose.model('Transaction', transactionSchema);
export default Transaction;
