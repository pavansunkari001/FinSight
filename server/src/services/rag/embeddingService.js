import { Chunk } from '../../models/Chunk.js';
import { FinancialDocument } from '../../models/Document.js';
import { getActiveAIProvider, getAIClient, isAIConfigured } from '../../config/openai.js';
import { chunkDocumentPages } from '../documents/chunkingService.js';

const EMBEDDING_BATCH_SIZE = 64;

/**
 * Computes cosine similarity between two numeric vectors safely.
 */
export const cosineSimilarity = (vecA, vecB) => {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i += 1) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

/**
 * Generates embeddings using the active provider (OpenAI, Gemini, or Ollama) in safe batches.
 */
export const generateEmbeddings = async (texts = []) => {
  const client = getAIClient();
  const spec = getActiveAIProvider();
  if (!client || !spec || texts.length === 0) return null;

  const vectors = [];
  for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
    const response = await client.embeddings.create({
      model: spec.embeddingModel,
      input: batch,
    });
    for (const item of response.data) {
      vectors.push(item.embedding);
    }
  }
  return vectors;
};

export const generateQueryEmbedding = async (query) => {
  const result = await generateEmbeddings([String(query || '').trim()]);
  return result ? result[0] : null;
};

/**
 * Chunks an extracted Document, generates embeddings when OpenAI is configured,
 * persists chunks strictly scoped to organizationId, and marks status 'completed'.
 */
export const indexDocumentChunks = async (doc) => {
  if (!doc || !doc._id || !doc.organizationId) return { chunkCount: 0, embedded: false };

  const pages =
    doc.pages && doc.pages.length > 0
      ? doc.pages
      : doc.extractedText
        ? [{ pageNumber: 1, text: doc.extractedText, method: doc.extractionMethod || 'pdf_text' }]
        : [];

  const rawChunks = chunkDocumentPages(pages);

  // Replace existing chunks atomically for clean re-indexing
  await Chunk.deleteMany({
    organizationId: doc.organizationId,
    documentId: doc._id,
  });

  if (rawChunks.length === 0) {
    await FinancialDocument.findByIdAndUpdate(doc._id, {
      $set: {
        chunkCount: 0,
        processingStatus: 'extracted',
        processingNote: doc.processingNote || 'No text chunks generated from document.',
      },
    });
    return { chunkCount: 0, embedded: false };
  }

  let embeddings = null;
  let embeddingNote = '';

  if (isAIConfigured()) {
    try {
      embeddings = await generateEmbeddings(rawChunks.map((c) => c.text));
    } catch (err) {
      console.warn(`⚠️  Embedding generation failed for doc ${doc._id}: ${err.message}`);
      embeddingNote = `Chunks saved for keyword search, but embedding failed: ${err.message.slice(0, 180)}`;
    }
  } else {
    embeddingNote =
      'Chunks indexed for keyword retrieval. Configure GEMINI_API_KEY (free tier), OPENAI_API_KEY, or AI_PROVIDER=ollama in server/.env and reprocess to generate vector embeddings.';
  }

  const chunkDocs = rawChunks.map((chunk, idx) => ({
    organizationId: doc.organizationId,
    documentId: doc._id,
    documentName: doc.originalName,
    documentType: doc.documentType,
    pageNumber: chunk.pageNumber,
    chunkIndex: chunk.chunkIndex,
    text: chunk.text,
    tokenEstimate: chunk.tokenEstimate,
    embedding: embeddings ? embeddings[idx] : [],
    hasEmbedding: Boolean(embeddings && embeddings[idx]?.length > 0),
    metadata: chunk.metadata,
  }));

  await Chunk.insertMany(chunkDocs);

  await FinancialDocument.findByIdAndUpdate(doc._id, {
    $set: {
      chunkCount: chunkDocs.length,
      processingStatus: 'completed',
      processingNote: embeddingNote || 'Document extracted, chunked, and vector-indexed for RAG.',
    },
  });

  return {
    chunkCount: chunkDocs.length,
    embedded: Boolean(embeddings),
  };
};
