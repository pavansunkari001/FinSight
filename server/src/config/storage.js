import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { env } from './env.js';
import { ApiError } from '../utils/ApiError.js';

const STORAGE_ROOT = path.resolve(process.cwd(), env.privateStoragePath);

const ensureSafePath = (storageKey) => {
  if (!storageKey || typeof storageKey !== 'string') {
    throw ApiError.badRequest('Invalid storage key', undefined, 'INVALID_STORAGE_KEY');
  }
  const normalizedKey = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
  const absolutePath = path.resolve(STORAGE_ROOT, normalizedKey);

  // Strict directory traversal protection
  if (!absolutePath.startsWith(`${STORAGE_ROOT}${path.sep}`)) {
    throw ApiError.forbidden('Access outside private storage root is forbidden', 'PATH_TRAVERSAL_BLOCKED');
  }
  return absolutePath;
};

const EXT_BY_MIME = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'text/plain': '.txt',
};

export const generateStorageKey = (organizationId, mimeType) => {
  const safeOrg = String(organizationId).replace(/[^a-fA-F0-9]/g, '');
  if (!safeOrg) throw ApiError.badRequest('Invalid organization ID for storage');
  const ext = EXT_BY_MIME[mimeType] || '.bin';
  const fileId = crypto.randomUUID();
  return path.join(safeOrg, `${fileId}${ext}`);
};

export const savePrivateFile = async (organizationId, mimeType, buffer) => {
  const storageKey = generateStorageKey(organizationId, mimeType);
  const fullPath = ensureSafePath(storageKey);

  await fsp.mkdir(path.dirname(fullPath), { recursive: true });
  await fsp.writeFile(fullPath, buffer);

  return storageKey;
};

export const readPrivateFileBuffer = async (storageKey) => {
  const fullPath = ensureSafePath(storageKey);
  return fsp.readFile(fullPath);
};

export const createPrivateFileReadStream = (storageKey) => {
  const fullPath = ensureSafePath(storageKey);
  if (!fs.existsSync(fullPath)) {
    throw ApiError.notFound('Stored document file not found on disk', 'FILE_NOT_FOUND');
  }
  return fs.createReadStream(fullPath);
};

export const deletePrivateFile = async (storageKey) => {
  if (!storageKey) return;
  try {
    const fullPath = ensureSafePath(storageKey);
    await fsp.unlink(fullPath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn('⚠️  Could not delete private file:', err.message);
    }
  }
};

export const resolveSafeStoragePath = ensureSafePath;
export const PRIVATE_STORAGE_ROOT = STORAGE_ROOT;
