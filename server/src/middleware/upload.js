import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
];

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    return cb(
      ApiError.badRequest(
        `Unsupported file type: ${file.mimetype}. Allowed: PDF, PNG, JPEG, WebP, or TXT.`,
        undefined,
        'UNSUPPORTED_FILE_TYPE'
      )
    );
  }
  return cb(null, true);
};

export const uploadSingleDocument = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxUploadFileSizeMb * 1024 * 1024,
    files: 1,
  },
}).single('file');

/**
 * Verify file magic bytes so spoofed file extensions/MIME headers are rejected.
 */
export const verifyFileMagicBytes = (buffer, mimeType) => {
  if (!buffer || buffer.length < 4) return false;

  switch (mimeType) {
    case 'application/pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'image/png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'text/plain': {
      // Reject obvious binary payloads (null bytes inside first 512 bytes)
      const sample = buffer.subarray(0, Math.min(512, buffer.length));
      return !sample.includes(0x00);
    }
    default:
      return false;
  }
};

export const handleUploadMiddleware = (req, res, next) => {
  uploadSingleDocument(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          ApiError.badRequest(
            `File exceeds the maximum allowed size of ${env.maxUploadFileSizeMb} MB.`,
            undefined,
            'FILE_TOO_LARGE'
          )
        );
      }
      return next(ApiError.badRequest(err.message, undefined, 'UPLOAD_ERROR'));
    }
    if (err) return next(err);

    if (!req.file) {
      return next(ApiError.badRequest('Please attach a file using the "file" field.', undefined, 'FILE_MISSING'));
    }

    if (!verifyFileMagicBytes(req.file.buffer, req.file.mimetype)) {
      return next(
        ApiError.badRequest(
          'File content does not match its declared file type.',
          undefined,
          'INVALID_FILE_SIGNATURE'
        )
      );
    }

    return next();
  });
};
