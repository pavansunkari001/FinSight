import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { chunkDocumentPages } from '../src/services/documents/chunkingService.js';
import { cosineSimilarity } from '../src/services/rag/embeddingService.js';
import { formatEvidenceContext } from '../src/services/rag/answerService.js';

describe('Phase 6 RAG Chunking, Vector Math & Prompt Safety', () => {
  it('chunks multi-page documents while preserving exact page numbers and sequential indices', () => {
    const pages = [
      {
        pageNumber: 1,
        text: 'Section A. '.repeat(120),
        method: 'pdf_text',
      },
      {
        pageNumber: 2,
        text: 'Net profit for Q3 was INR 450,000.',
        method: 'pdf_text',
      },
    ];

    const chunks = chunkDocumentPages(pages, { maxChars: 400, overlapChars: 60 });
    expect(chunks.length).toBeGreaterThanOrEqual(4);
    expect(chunks[0].pageNumber).toBe(1);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[chunks.length - 1].pageNumber).toBe(2);
    expect(chunks[chunks.length - 1].text).toContain('INR 450,000');

    // Verify strictly sequential indices
    chunks.forEach((c, idx) => expect(c.chunkIndex).toBe(idx));
  });

  it('computes cosine similarity accurately and handles zero vectors', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 6);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 6);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1, 6);
    expect(cosineSimilarity([0, 0], [1, 2])).toBe(0);
    expect(cosineSimilarity([], [1, 2])).toBe(0);
  });

  it('wraps retrieved chunks in XML source tags for citation & prompt-injection defense', () => {
    const xml = formatEvidenceContext([
      {
        documentName: 'Q3_PL.pdf',
        pageNumber: 3,
        score: 0.89,
        text: 'Operating profit margin improved to 24.5%.',
      },
    ]);
    expect(xml).toContain('<source id="1" document="Q3_PL.pdf" page="3" score="0.89">');
    expect(xml).toContain('Operating profit margin improved to 24.5%.');
    expect(xml).toContain('</source>');
  });
});

describe('Phase 6 RAG API Auth Guards', () => {
  it('blocks unauthenticated access to all RAG endpoints', async () => {
    expect((await request(app).post('/api/rag/search').send({ query: 'revenue' })).status).toBe(401);
    expect((await request(app).post('/api/rag/ask').send({ question: 'total profit?' })).status).toBe(401);
    expect(
      (await request(app).post('/api/rag/reindex/000000000000000000000001')).status
    ).toBe(401);
  });
});
