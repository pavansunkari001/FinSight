import { FinancialDocument } from '../models/Document.js';
import { readPrivateFileBuffer } from '../config/storage.js';
import { extractDocumentContent } from '../services/documents/extractionService.js';

const activeJobs = new Set();

// Optional post-extraction hook wired in Phase 6 (chunking + embeddings)
let onDocumentExtractedHook = null;
export const registerPostExtractionHook = (hookFn) => {
  onDocumentExtractedHook = hookFn;
};

/**
 * Processes a single document: reads private file, extracts text (PDF/OCR/plain),
 * cleans & stores page-numbered content, and triggers optional RAG indexing hook.
 */
export const processDocumentById = async (documentId) => {
  const id = String(documentId);
  if (activeJobs.has(id)) return;
  activeJobs.add(id);

  try {
    const doc = await FinancialDocument.findById(id).select('+storageKey');
    if (!doc) return;

    doc.processingStatus = 'processing';
    doc.processingError = '';
    await doc.save();

    const buffer = await readPrivateFileBuffer(doc.storageKey);
    const result = await extractDocumentContent(buffer, doc.mimeType);

    doc.pageCount = result.pageCount;
    doc.pages = result.pages;
    doc.extractedText = result.extractedText;
    doc.extractionMethod = result.extractionMethod;
    doc.processingNote = result.note || '';
    doc.processedAt = new Date();
    doc.processingStatus = 'extracted';
    await doc.save();

    if (onDocumentExtractedHook && result.extractedText.length > 0) {
      await onDocumentExtractedHook(doc);
    }
  } catch (err) {
    console.error(`❌ Document processing failed (${id}):`, err.message);
    await FinancialDocument.findByIdAndUpdate(id, {
      $set: {
        processingStatus: 'failed',
        processingError: err.message.slice(0, 500),
      },
      $inc: { retryCount: 1 },
    }).catch(() => {});
  } finally {
    activeJobs.delete(id);
  }
};

/**
 * Enqueues document processing asynchronously so upload API responds immediately.
 */
export const enqueueDocumentProcessing = (documentId) => {
  setImmediate(() => {
    processDocumentById(documentId).catch((err) => {
      console.error('Unexpected document processor error:', err.message);
    });
  });
};
