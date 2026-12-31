import { AuditLog } from '../models/AuditLog.js';

const SENSITIVE_KEY_PATTERN = /password|token|secret|apikey|api_key|authorization|cookie/i;

const sanitizeMetadata = (value) => {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sanitizeMetadata);

  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = '[REDACTED]';
    } else if (val && typeof val === 'object') {
      clean[key] = sanitizeMetadata(val);
    } else {
      clean[key] = val;
    }
  }
  return clean;
};

export const getRequestMeta = (req) => ({
  ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
  userAgent: req.headers['user-agent']?.slice(0, 300) || null,
});

export const recordAuditLog = async ({
  organizationId,
  userId = null,
  action,
  resourceType,
  resourceId = null,
  metadata = {},
  ipAddress = null,
  userAgent = null,
}) => {
  if (!organizationId || !action || !resourceType) return null;

  try {
    return await AuditLog.create({
      organizationId,
      userId,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      metadata: sanitizeMetadata(metadata),
      ipAddress,
      userAgent,
    });
  } catch (error) {
    console.warn('⚠️  Audit log write failed:', error.message);
    return null;
  }
};
