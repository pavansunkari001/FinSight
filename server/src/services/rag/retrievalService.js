import mongoose from 'mongoose';
import { Chunk } from '../../models/Chunk.js';
import { env } from '../../config/env.js';
import { isOpenAIConfigured } from '../../config/openai.js';
import { cosineSimilarity, generateQueryEmbedding } from './embeddingService.js';

const MIN_VECTOR_SCORE = 0.25;
const MIN_KEYWORD_SCORE = 0.1;

const tokenizeQuery = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

const scoreKeywordMatch = (queryTokens, chunkText) => {
  if (queryTokens.length === 0) return 0;
  const hay = String(chunkText || '').toLowerCase();
  let matched = 0;
  for (const token of queryTokens) {
    if (hay.includes(token)) matched += 1;
  }
  return matched / queryTokens.length;
};

const formatChunkResult = (doc, score) => ({
  chunkId: doc._id.toString(),
  documentId: doc.documentId.toString(),
  documentName: doc.documentName,
  documentType: doc.documentType,
  pageNumber: doc.pageNumber,
  chunkIndex: doc.chunkIndex,
  text: doc.text,
  score: Number(Number(score || 0).toFixed(4)),
});

/**
 * Retrieves the top relevant document chunks strictly filtered by organizationId.
 * Uses MongoDB Atlas $vectorSearch when available, with tenant-scoped fallbacks.
 */
export const searchRelevantChunks = async (
  organizationId,
  query,
  { limit = 5, documentType, documentId } = {}
) => {
  const safeLimit = Math.min(12, Math.max(1, Number(limit) || 5));
  const orgObjectId = new mongoose.Types.ObjectId(organizationId);

  const mongoFilter = { organizationId: orgObjectId };
  if (documentType) mongoFilter.documentType = documentType;
  if (documentId && mongoose.Types.ObjectId.isValid(documentId)) {
    mongoFilter.documentId = new mongoose.Types.ObjectId(documentId);
  }

  let queryEmbedding = null;
  if (isOpenAIConfigured()) {
    try {
      queryEmbedding = await generateQueryEmbedding(query);
    } catch (err) {
      console.warn('⚠️  Query embedding failed, falling back to keyword retrieval:', err.message);
    }
  }

  // 1. Primary: MongoDB Atlas Vector Search (always tenant-filtered by organizationId)
  if (queryEmbedding) {
    try {
      const results = await Chunk.aggregate([
        {
          $vectorSearch: {
            index: env.vectorIndexName || 'finsight_chunks_vector_index',
            path: 'embedding',
            queryVector: queryEmbedding,
            numCandidates: Math.max(50, safeLimit * 15),
            limit: safeLimit,
            filter: mongoFilter,
          },
        },
        {
          $project: {
            _id: 1,
            documentId: 1,
            documentName: 1,
            documentType: 1,
            pageNumber: 1,
            chunkIndex: 1,
            text: 1,
            score: { $meta: 'vectorSearchScore' },
          },
        },
      ]);

      const chunks = results.map((r) => formatChunkResult(r, r.score));
      return {
        chunks,
        retrievalMode: 'atlas_vector_search',
        hasSufficientEvidence: chunks.some((c) => c.score >= MIN_VECTOR_SCORE),
      };
    } catch (err) {
      // Fall through cleanly if the Atlas Vector Search index has not been created yet
      console.warn(`ℹ️  Atlas $vectorSearch unavailable (${err.message}); using cosine fallback.`);
    }

    // 2. Fallback: tenant-scoped in-memory cosine similarity over embedded chunks
    const embeddedChunks = await Chunk.find({ ...mongoFilter, hasEmbedding: true })
      .select('+embedding')
      .limit(400)
      .lean();

    if (embeddedChunks.length > 0) {
      const ranked = embeddedChunks
        .map((c) => formatChunkResult(c, cosineSimilarity(queryEmbedding, c.embedding)))
        .sort((a, b) => b.score - a.score)
        .slice(0, safeLimit);

      return {
        chunks: ranked,
        retrievalMode: 'cosine_fallback',
        hasSufficientEvidence: ranked.some((c) => c.score >= MIN_VECTOR_SCORE),
      };
    }
  }

  // 3. Fallback: tenant-scoped keyword scoring (no API key or un-embedded chunks)
  const queryTokens = tokenizeQuery(query);
  const candidateChunks = await Chunk.find(mongoFilter).limit(400).lean();

  const ranked = candidateChunks
    .map((c) => formatChunkResult(c, scoreKeywordMatch(queryTokens, c.text)))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, safeLimit);

  return {
    chunks: ranked,
    retrievalMode: 'keyword_fallback',
    hasSufficientEvidence: ranked.some((c) => c.score >= MIN_KEYWORD_SCORE),
  };
};
