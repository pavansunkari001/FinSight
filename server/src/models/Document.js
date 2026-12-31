import mongoose from 'mongoose';
import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from '../utils/constants.js';

const pageSchema = new mongoose.Schema(
  {
    pageNumber: { type: Number, required: true, min: 1 },
    text: { type: String, default: '' },
    charCount: { type: Number, default: 0 },
    method: { type: String, enum: ['pdf_text', 'ocr', 'plain_text'], default: 'pdf_text' },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'Organization ID is required'],
      index: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    storageKey: {
      type: String,
      required: true,
      select: false, // Never expose private disk path in API responses
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    checksumSha256: {
      type: String,
      required: true,
      index: true,
    },
    documentType: {
      type: String,
      enum: DOCUMENT_TYPES,
      default: 'other',
      index: true,
    },
    processingStatus: {
      type: String,
      enum: DOCUMENT_STATUSES,
      default: 'pending',
      index: true,
    },
    extractionMethod: {
      type: String,
      enum: ['pdf_text', 'ocr', 'plain_text', 'mixed', 'none'],
      default: 'none',
    },
    pageCount: {
      type: Number,
      default: 0,
    },
    pages: {
      type: [pageSchema],
      default: [],
    },
    extractedText: {
      type: String,
      default: '',
    },
    chunkCount: {
      type: Number,
      default: 0,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    maxRetries: {
      type: Number,
      default: 3,
    },
    processingError: {
      type: String,
      default: '',
    },
    processingNote: {
      type: String,
      default: '',
    },
    processedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        delete ret.storageKey;
        return ret;
      },
    },
  }
);

documentSchema.index({ organizationId: 1, createdAt: -1 });
documentSchema.index({ organizationId: 1, documentType: 1, createdAt: -1 });
documentSchema.index({ organizationId: 1, processingStatus: 1 });

export const FinancialDocument = mongoose.model('Document', documentSchema);
export default FinancialDocument;
