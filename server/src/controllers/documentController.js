import { asyncHandler } from '../utils/asyncHandler.js';
import { getRequestMeta } from '../services/auditService.js';
import * as documentService from '../services/documents/documentService.js';

export const upload = asyncHandler(async (req, res) => {
  const document = await documentService.uploadDocument(
    req.organizationId,
    req.user,
    req.file,
    req.body,
    getRequestMeta(req)
  );

  res.status(201).json({
    success: true,
    message: 'Document uploaded and queued for processing',
    data: { document },
  });
});

export const list = asyncHandler(async (req, res) => {
  const result = await documentService.listDocuments(req.organizationId, req.query);
  res.status(200).json({ success: true, data: result });
});

export const getOne = asyncHandler(async (req, res) => {
  const document = await documentService.getDocumentById(req.organizationId, req.params.id);
  res.status(200).json({ success: true, data: { document } });
});

export const download = asyncHandler(async (req, res) => {
  const { stream, mimeType, originalName, sizeBytes } =
    await documentService.getDocumentDownloadStream(req.organizationId, req.params.id);

  const disposition = req.query.inline === 'true' ? 'inline' : 'attachment';
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Length', sizeBytes);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${originalName.replace(/"/g, '')}"`
  );

  stream.pipe(res);
});

export const reprocess = asyncHandler(async (req, res) => {
  const document = await documentService.reprocessDocument(
    req.organizationId,
    req.user,
    req.params.id,
    getRequestMeta(req)
  );

  res.status(200).json({
    success: true,
    message: 'Document queued for reprocessing',
    data: { document },
  });
});

export const remove = asyncHandler(async (req, res) => {
  const result = await documentService.deleteDocument(
    req.organizationId,
    req.user,
    req.params.id,
    getRequestMeta(req)
  );

  res.status(200).json({
    success: true,
    message: 'Document deleted successfully',
    data: result,
  });
});
