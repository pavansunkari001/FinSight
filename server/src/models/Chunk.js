import mongoose from 'mongoose';
import { DOCUMENT_TYPES } from '../utils/constants.js';

const chunkSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'Organization ID is required'],
      index: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: [true, 'Document ID is required'],
      index: true,
    },
    documentName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    documentType: {
      type: String,
      enum: DOCUMENT_TYPES,
      default: 'other',
      index: true,
    },
    pageNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: true,
    },
    tokenEstimate: {
      type: Number,
      required: true,
      default: 0,
    },
    embedding: {
      type: [Number],
      default: [],
      select: false, // Omit large 1536-dim vectors from regular queries
    },
    hasEmbedding: {
      type: Boolean,
      default: false,
      index: true,
    },
    metadata: {
      extractionMethod: { type: String, default: 'unknown' },
      charLength: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'chunks',
  }
);

chunkSchema.index({ organizationId: 1, documentId: 1, chunkIndex: 1 }, { unique: true });
chunkSchema.index({ organizationId: 1, documentType: 1 });
chunkSchema.index({ organizationId: 1, hasEmbedding: 1 });

export const Chunk = mongoose.model('Chunk', chunkSchema);
export default Chunk;
