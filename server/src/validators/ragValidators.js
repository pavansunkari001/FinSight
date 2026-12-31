import { z } from 'zod';
import { DOCUMENT_TYPES } from '../utils/constants.js';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');

export const ragSearchSchema = {
  body: z.object({
    query: z.string().trim().min(2, 'Query must be at least 2 characters').max(500),
    limit: z.coerce.number().int().min(1).max(12).optional().default(5),
    documentType: z.enum(DOCUMENT_TYPES).optional(),
    documentId: objectIdSchema.optional(),
  }),
};

export const ragAskSchema = {
  body: z.object({
    question: z.string().trim().min(2, 'Question must be at least 2 characters').max(1000),
    limit: z.coerce.number().int().min(1).max(10).optional().default(5),
    documentType: z.enum(DOCUMENT_TYPES).optional(),
    documentId: objectIdSchema.optional(),
  }),
};

export const reindexDocSchema = {
  params: z.object({
    documentId: objectIdSchema,
  }),
};
