import mongoose from 'mongoose';

export const REPORT_TYPES = [
  'monthly',
  'quarterly',
  'annual',
  'revenue',
  'expense',
  'profit_loss',
  'cash_flow',
  'invoice_summary',
  'anomaly_summary',
];

const reportSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    reportType: {
      type: String,
      enum: REPORT_TYPES,
      required: true,
      index: true,
    },
    periodKey: {
      type: String,
      required: true,
    },
    periodLabel: {
      type: String,
      required: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    sections: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    aiNarrative: {
      type: String,
      default: '',
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'reports',
  }
);

reportSchema.index({ organizationId: 1, createdAt: -1 });

export const Report = mongoose.model('Report', reportSchema);
export default Report;
