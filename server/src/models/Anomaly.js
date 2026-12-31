import mongoose from 'mongoose';

const anomalySchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    ruleKey: {
      type: String,
      required: true,
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    transactionCode: {
      type: String,
      default: '',
    },
    anomalyType: {
      type: String,
      enum: [
        'unusually_large_transaction',
        'duplicate_payment',
        'repeated_suspicious_amount',
        'unexpected_vendor',
        'abnormal_spending_increase',
      ],
      required: true,
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    detectionScore: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    amount: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    counterparty: {
      type: String,
      default: '',
    },
    transactionDate: {
      type: Date,
      default: null,
    },
    explanation: {
      type: String,
      required: true,
    },
    reviewStatus: {
      type: String,
      enum: ['pending_review', 'confirmed_issue', 'false_positive', 'resolved'],
      default: 'pending_review',
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'anomalies',
  }
);

anomalySchema.index({ organizationId: 1, ruleKey: 1 }, { unique: true });
anomalySchema.index({ organizationId: 1, reviewStatus: 1, createdAt: -1 });

export const Anomaly = mongoose.model('Anomaly', anomalySchema);
export default Anomaly;
