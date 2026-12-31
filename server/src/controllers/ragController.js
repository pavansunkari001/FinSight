import { FinancialDocument } from '../models/Document.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { searchRelevantChunks } from '../services/rag/retrievalService.js';
import { answerQuestionFromDocuments } from '../services/rag/answerService.js';
import { indexDocumentChunks } from '../services/rag/embeddingService.js';

export const search = asyncHandler(async (req, res) => {
  const result = await searchRelevantChunks(req.organizationId, req.body.query, {
    limit: req.body.limit,
    documentType: req.body.documentType,
    documentId: req.body.documentId,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const ask = asyncHandler(async (req, res) => {
  const result = await answerQuestionFromDocuments(req.organizationId, req.body.question, {
    limit: req.body.limit,
    documentType: req.body.documentType,
    documentId: req.body.documentId,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const reindex = asyncHandler(async (req, res) => {
  const doc = await FinancialDocument.findOne({
    _id: req.params.documentId,
    organizationId: req.organizationId,
  });
  if (!doc) {
    throw ApiError.notFound('Document not found', 'DOCUMENT_NOT_FOUND');
  }

  const result = await indexDocumentChunks(doc);

  res.status(200).json({
    success: true,
    message: `Indexed ${result.chunkCount} chunk(s)${result.embedded ? ' with vector embeddings' : ' (keyword mode)'}.`,
    data: result,
  });
});
