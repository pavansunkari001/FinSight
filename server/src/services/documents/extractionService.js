import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';

/**
 * Normalizes extracted text while preserving paragraph breaks and readability.
 */
export const cleanExtractedText = (rawText) => {
  if (!rawText) return '';
  return String(rawText)
    .replace(/\u0000/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

/**
 * Extracts text from a PDF buffer page-by-page, preserving exact page numbers.
 */
export const extractPdfPages = async (buffer) => {
  const data = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: true,
  });

  const pdf = await loadingTask.promise;
  const pages = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const lines = [];
    let currentLine = '';
    let lastY = null;

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = item.transform ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += currentLine && item.str ? ` ${item.str}` : item.str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const cleaned = cleanExtractedText(lines.join('\n'));
    pages.push({
      pageNumber: pageNum,
      text: cleaned,
      charCount: cleaned.length,
      method: 'pdf_text',
    });
  }

  const fullText = cleanExtractedText(
    pages.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join('\n\n')
  );
  const totalChars = pages.reduce((sum, p) => sum + p.charCount, 0);

  return {
    pageCount: pdf.numPages,
    pages,
    extractedText: fullText,
    extractionMethod: totalChars >= 20 ? 'pdf_text' : 'none',
    note:
      totalChars < 20
        ? 'This PDF appears to be scanned (minimal embedded text). Upload page images (PNG/JPEG) for OCR extraction.'
        : '',
  };
};

/**
 * Runs Tesseract WASM OCR on PNG/JPEG/WebP buffers.
 */
export const extractImageTextWithOcr = async (buffer) => {
  const worker = await createWorker('eng');
  try {
    const {
      data: { text },
    } = await worker.recognize(buffer);
    const cleaned = cleanExtractedText(text);
    return {
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          text: cleaned,
          charCount: cleaned.length,
          method: 'ocr',
        },
      ],
      extractedText: cleaned,
      extractionMethod: 'ocr',
      note: cleaned.length === 0 ? 'OCR completed but detected no readable text.' : '',
    };
  } finally {
    await worker.terminate();
  }
};

/**
 * Extracts text according to file MIME type.
 */
export const extractDocumentContent = async (buffer, mimeType) => {
  if (mimeType === 'application/pdf') {
    return extractPdfPages(buffer);
  }
  if (mimeType === 'image/png' || mimeType === 'image/jpeg' || mimeType === 'image/webp') {
    return extractImageTextWithOcr(buffer);
  }
  if (mimeType === 'text/plain') {
    const cleaned = cleanExtractedText(buffer.toString('utf-8'));
    return {
      pageCount: 1,
      pages: [
        {
          pageNumber: 1,
          text: cleaned,
          charCount: cleaned.length,
          method: 'plain_text',
        },
      ],
      extractedText: cleaned,
      extractionMethod: 'plain_text',
      note: '',
    };
  }
  return {
    pageCount: 0,
    pages: [],
    extractedText: '',
    extractionMethod: 'none',
    note: `Unsupported extraction MIME type: ${mimeType}`,
  };
};
