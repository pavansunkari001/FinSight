/**
 * Page-preserving recursive text chunker for financial documents.
 * Preserves exact pageNumber and sequential chunkIndex for grounded RAG citations.
 */

const estimateTokens = (text) => Math.ceil(String(text || '').length / 4);

const splitSinglePageText = (text, maxChars = 1000, overlapChars = 180) => {
  const clean = String(text || '').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const safeOverlap = Math.min(overlapChars, Math.floor(maxChars / 3));
  const chunks = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + maxChars, clean.length);

    if (end < clean.length) {
      // Prefer breaking on paragraph, newline, sentence, or word boundary
      const window = clean.slice(start, end);
      const breakCandidates = [
        window.lastIndexOf('\n\n'),
        window.lastIndexOf('\n'),
        window.lastIndexOf('. '),
        window.lastIndexOf(' '),
      ];
      const minAcceptable = Math.floor(maxChars * 0.5);
      const bestBreak = breakCandidates.find((idx) => idx >= minAcceptable);
      if (bestBreak !== undefined) {
        end = start + bestBreak + 1;
      }
    }

    const slice = clean.slice(start, end).trim();
    if (slice) chunks.push(slice);

    if (end >= clean.length) break;
    start = Math.max(start + 1, end - safeOverlap);
  }

  return chunks;
};

/**
 * Splits an array of { pageNumber, text, method } into RAG-ready chunk objects.
 */
export const chunkDocumentPages = (pages = [], options = {}) => {
  const maxChars = options.maxChars || 1000;
  const overlapChars = options.overlapChars || 180;
  const chunks = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const pieces = splitSinglePageText(page.text, maxChars, overlapChars);
    for (const piece of pieces) {
      chunks.push({
        pageNumber: page.pageNumber || 1,
        chunkIndex,
        text: piece,
        tokenEstimate: estimateTokens(piece),
        metadata: {
          extractionMethod: page.method || 'unknown',
          charLength: piece.length,
        },
      });
      chunkIndex += 1;
    }
  }

  return chunks;
};
