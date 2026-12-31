import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { verifyFileMagicBytes } from '../src/middleware/upload.js';
import { cleanExtractedText } from '../src/services/documents/extractionService.js';
import { resolveSafeStoragePath } from '../src/config/storage.js';

describe('Phase 5 Document Security & Extraction Helpers', () => {
  it('verifies valid PDF, PNG, JPEG, and text signatures and rejects spoofed files', () => {
    const validPdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj');
    const fakePdf = Buffer.from('MZ\x90\x00not a pdf executable');
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    const validTxt = Buffer.from('Quarterly Profit and Loss Summary');
    const binaryTxt = Buffer.from([0x41, 0x00, 0x42, 0x43]);

    expect(verifyFileMagicBytes(validPdf, 'application/pdf')).toBe(true);
    expect(verifyFileMagicBytes(fakePdf, 'application/pdf')).toBe(false);
    expect(verifyFileMagicBytes(validPng, 'image/png')).toBe(true);
    expect(verifyFileMagicBytes(validJpeg, 'image/jpeg')).toBe(true);
    expect(verifyFileMagicBytes(validTxt, 'text/plain')).toBe(true);
    expect(verifyFileMagicBytes(binaryTxt, 'text/plain')).toBe(false);
  });

  it('normalizes extracted text while preserving paragraph structure', () => {
    const messy = 'Revenue:\t\tINR  500,000\r\n\r\n\r\nExpenses:\x00  INR   320,000  ';
    expect(cleanExtractedText(messy)).toBe('Revenue: INR 500,000\n\nExpenses: INR 320,000');
  });

  it('safely keeps storage paths inside private root directory', () => {
    const safe = resolveSafeStoragePath('../../etc/passwd');
    expect(safe).toContain('storage');
    expect(safe.endsWith('etc/passwd')).toBe(true);
    expect(safe.startsWith('/etc/')).toBe(false);
  });
});

describe('Phase 5 Document API Auth Guards', () => {
  it('blocks unauthenticated requests to document endpoints', async () => {
    expect((await request(app).get('/api/documents')).status).toBe(401);
    expect((await request(app).post('/api/documents/upload')).status).toBe(401);
    expect((await request(app).get('/api/documents/000000000000000000000001')).status).toBe(401);
    expect((await request(app).get('/api/documents/000000000000000000000001/download')).status).toBe(401);
  });
});
