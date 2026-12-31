import mongoose from 'mongoose';
import { SUPPORTED_CURRENCIES } from '../utils/constants.js';

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Business name is required'],
      trim: true,
      minlength: [2, 'Business name must be at least 2 characters'],
      maxlength: [120, 'Business name must not exceed 120 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    industry: {
      type: String,
      trim: true,
      maxlength: [80, 'Industry must not exceed 80 characters'],
      default: 'General Business',
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCIES,
      default: 'INR',
      uppercase: true,
    },
    fiscalYearStartMonth: {
      type: Number,
      min: 1,
      max: 12,
      default: 4, // April (standard Indian FY); configurable per business
    },
    taxId: {
      type: String,
      trim: true,
      maxlength: [60, 'Tax ID must not exceed 60 characters'],
      default: '',
    },
    address: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      country: { type: String, trim: true, default: 'India' },
      postalCode: { type: String, trim: true, default: '' },
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const Organization = mongoose.model('Organization', organizationSchema);
export default Organization;
