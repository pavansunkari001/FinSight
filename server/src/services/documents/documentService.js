import crypto from 'crypto';
import mongoose from 'mongoose';
import path from 'path';
import { FinancialDocument } from '../../models/Document.js';
import { Chunk } from '../../models/Chunk.js';
import {
  createPrivateFileReadStream,
  deletePrivateFile,
  savePrivateFile,
} from '../../config/storage.js';
import { ApiError } from '../../utils/ApiError.js';
import { AUDIT_ACTIONS, DOCUMENT_TYPES } from '../../utils/constants.js';
import { recordAuditLog } from '../auditService.js';
import { enqueueDocumentProcessing } from '../../jobs/documentProcessor.js';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sanitizeDisplayName = (name) =>
  path.basename(String(name || 'document')).replace(/[^\w.\- ()]/g, '_').slice(0, 200);

const serializeDocument = (doc, includeText = false) => {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  delete obj.storageKey;

  const base = {
    id: (obj._id || obj.id).toString(),
    organizationId: obj.organizationId.toString(),
    originalName: obj.originalName,
    mimeType: obj.mimeType,
    sizeBytes: obj.sizeBytes,
    checksumSha256: obj.checksumSha256,
    documentType: obj.documentType,
    processingStatus: obj.processingStatus,
    extractionMethod: obj.extractionMethod,
    pageCount: obj.pageCount || 0,
    chunkCount: obj.chunkCount || 0,
    retryCount: obj.retryCount || 0,
    processingError: obj.processingError || '',
    processingNote: obj.processingNote || '',
    processedAt: obj.processedAt,
    notes: obj.notes || '',
    uploadedBy: obj.uploadedBy,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };

  if (includeText) {
    base.extractedText = obj.extractedText || '';
    base.pages = obj.pages || [];
  } else {
    base.hasExtractedText = Boolean(obj.extractedText && obj.extractedText.length > 0);
  }

  return base;
};

export const uploadDocument = async (organizationId, user, file, body = {}, meta = {}) => {
  const documentType = DOCUMENT_TYPES.includes(body.documentType) ? body.documentType : 'other';
  const notes = String(body.notes || '').trim().slice(0, 1000);
  const originalName = sanitizeDisplayName(file.originalname);
  const checksumSha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

  const storageKey = await savePrivateFile(organizationId, file.mimetype, file.buffer);

  let doc;
  try {
    doc = await FinancialDocument.create({
      organizationId,
      originalName,
      storageKey,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      checksumSha256,
      documentType,
      processingStatus: 'pending',
      notes,
      uploadedBy: user._id,
    });
  } catch (err) {
    await deletePrivateFile(storageKey);
    throw err;
  }

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.DOCUMENT_UPLOADED,
    resourceType: 'Document',
    resourceId: doc._id,
    metadata: {
      originalName: doc.originalName,
      documentType: doc.documentType,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
    },
    ...meta,
  });

  // Trigger asynchronous text extraction / OCR job
  enqueueDocumentProcessing(doc._id);

  return serializeDocument(doc);
};

export const listDocuments = async (organizationId, query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const filter = { organizationId: new mongoose.Types.ObjectId(organizationId) };

  if (query.documentType) filter.documentType = query.documentType;
  if (query.processingStatus) filter.processingStatus = query.processingStatus;
  if (query.q) {
    const regex = new RegExp(escapeRegex(String(query.q).trim()), 'i');
    filter.$or = [{ originalName: regex }, { notes: regex }, { extractedText: regex }];
  }

  const [rows, total] = await Promise.all([
    FinancialDocument.find(filter)
      .populate('uploadedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    FinancialDocument.countDocuments(filter),
  ]);

  return {
    documents: rows.map((row) => serializeDocument(row, false)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

export const getDocumentById = async (organizationId, id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid document ID', undefined, 'INVALID_ID');
  }
  const doc = await FinancialDocument.findOne({ _id: id, organizationId }).populate(
    'uploadedBy',
    'name email role'
  );
  if (!doc) {
    throw ApiError.notFound('Document not found', 'DOCUMENT_NOT_FOUND');
  }
  return serializeDocument(doc, true);
};

export const getDocumentDownloadStream = async (organizationId, id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid document ID', undefined, 'INVALID_ID');
  }
  const doc = await FinancialDocument.findOne({ _id: id, organizationId }).select('+storageKey');
  if (!doc) {
    throw ApiError.notFound('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  return {
    stream: createPrivateFileReadStream(doc.storageKey),
    mimeType: doc.mimeType,
    originalName: doc.originalName,
    sizeBytes: doc.sizeBytes,
  };
};

export const reprocessDocument = async (organizationId, user, id, meta = {}) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid document ID', undefined, 'INVALID_ID');
  }
  const doc = await FinancialDocument.findOne({ _id: id, organizationId });
  if (!doc) {
    throw ApiError.notFound('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  doc.processingStatus = 'pending';
  doc.processingError = '';
  await doc.save();

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.DOCUMENT_REPROCESSED,
    resourceType: 'Document',
    resourceId: doc._id,
    metadata: { originalName: doc.originalName },
    ...meta,
  });

  enqueueDocumentProcessing(doc._id);
  return serializeDocument(doc);
};

export const deleteDocument = async (organizationId, user, id, meta = {}) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest('Invalid document ID', undefined, 'INVALID_ID');
  }
  const doc = await FinancialDocument.findOne({ _id: id, organizationId }).select('+storageKey');
  if (!doc) {
    throw ApiError.notFound('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  await Promise.all([
    Chunk.deleteMany({ organizationId, documentId: doc._id }),
    FinancialDocument.deleteOne({ _id: doc._id, organizationId }),
  ]);
  await deletePrivateFile(doc.storageKey);

  await recordAuditLog({
    organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.DOCUMENT_DELETED,
    resourceType: 'Document',
    resourceId: doc._id,
    metadata: { originalName: doc.originalName, documentType: doc.documentType },
    ...meta,
  });

  return { deletedId: doc._id.toString(), originalName: doc.originalName };
};
