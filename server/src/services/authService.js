import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import {
  AUDIT_ACTIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  ROLES,
} from '../utils/constants.js';
import { recordAuditLog } from './auditService.js';

const BCRYPT_ROUNDS = 12;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

const createUniqueSlug = async (businessName) => {
  const base = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'organization';

  const existing = await Organization.findOne({ slug: base }).select('_id');
  if (!existing) return base;

  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
};

export const signAuthToken = (user) => {
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    throw new ApiError(
      500,
      'JWT_SECRET must be at least 32 characters long',
      'AUTH_CONFIG_ERROR'
    );
  }

  return jwt.sign(
    {
      sub: user._id.toString(),
      orgId: user.organizationId.toString(),
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
};

export const serializeUser = (user) => ({
  id: user._id.toString(),
  organizationId: user.organizationId.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  roleLabel: ROLE_LABELS[user.role] || user.role,
  permissions: ROLE_PERMISSIONS[user.role] || [],
  jobTitle: user.jobTitle || '',
  phone: user.phone || '',
  isActive: user.isActive,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const serializeOrganization = (org) => ({
  id: org._id.toString(),
  name: org.name,
  slug: org.slug,
  industry: org.industry,
  currency: org.currency,
  fiscalYearStartMonth: org.fiscalYearStartMonth,
  taxId: org.taxId || '',
  address: org.address || {},
  ownerId: org.ownerId ? org.ownerId.toString() : null,
  isActive: org.isActive,
  createdAt: org.createdAt,
  updatedAt: org.updatedAt,
});

export const registerBusinessAndOwner = async (payload, meta = {}) => {
  const existingUser = await User.findOne({ email: payload.email }).select('_id');
  if (existingUser) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  }

  const slug = await createUniqueSlug(payload.businessName);
  const organization = await Organization.create({
    name: payload.businessName,
    slug,
    industry: payload.industry,
    currency: payload.currency,
  });

  let user;
  try {
    const passwordHash = await bcrypt.hash(payload.password, BCRYPT_ROUNDS);
    user = await User.create({
      organizationId: organization._id,
      name: payload.name,
      email: payload.email,
      passwordHash,
      role: ROLES.OWNER,
      jobTitle: payload.jobTitle || 'Founder / Owner',
      lastLoginAt: new Date(),
    });

    organization.ownerId = user._id;
    await organization.save();
  } catch (err) {
    // Clean up orphaned organization if user creation fails
    await Organization.deleteOne({ _id: organization._id }).catch(() => {});
    throw err;
  }

  await recordAuditLog({
    organizationId: organization._id,
    userId: user._id,
    action: AUDIT_ACTIONS.ORG_REGISTERED,
    resourceType: 'Organization',
    resourceId: organization._id,
    metadata: {
      organizationName: organization.name,
      currency: organization.currency,
      ownerEmail: user.email,
    },
    ...meta,
  });

  const token = signAuthToken(user);

  return {
    token,
    user: serializeUser(user),
    organization: serializeOrganization(organization),
  };
};

export const loginUser = async ({ email, password }, meta = {}) => {
  const user = await User.findOne({ email }).select('+passwordHash +tokenVersion');

  if (!user) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    await recordAuditLog({
      organizationId: user.organizationId,
      userId: user._id,
      action: AUDIT_ACTIONS.USER_LOGIN_FAILED,
      resourceType: 'User',
      resourceId: user._id,
      metadata: { reason: 'invalid_password' },
      ...meta,
    });
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw ApiError.forbidden('Your account has been deactivated. Contact your administrator.', 'ACCOUNT_DISABLED');
  }

  const organization = await Organization.findById(user.organizationId);
  if (!organization || !organization.isActive) {
    throw ApiError.forbidden('Organization is inactive or not found', 'ORG_INACTIVE');
  }

  user.lastLoginAt = new Date();
  await user.save();

  await recordAuditLog({
    organizationId: organization._id,
    userId: user._id,
    action: AUDIT_ACTIONS.USER_LOGIN,
    resourceType: 'User',
    resourceId: user._id,
    metadata: { email: user.email, role: user.role },
    ...meta,
  });

  const token = signAuthToken(user);

  return {
    token,
    user: serializeUser(user),
    organization: serializeOrganization(organization),
  };
};

export const logoutUser = async (user, meta = {}) => {
  await User.findByIdAndUpdate(user._id, { $inc: { tokenVersion: 1 } });

  await recordAuditLog({
    organizationId: user.organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.USER_LOGOUT,
    resourceType: 'User',
    resourceId: user._id,
    metadata: { email: user.email },
    ...meta,
  });
};

export const getAuthenticatedProfile = async (user) => {
  const organization = await Organization.findById(user.organizationId);
  if (!organization) {
    throw ApiError.notFound('Organization not found', 'ORG_NOT_FOUND');
  }

  return {
    user: serializeUser(user),
    organization: serializeOrganization(organization),
  };
};

export const updateProfile = async (user, payload, meta = {}) => {
  const updates = {};
  if (payload.name !== undefined) updates.name = payload.name;
  if (payload.jobTitle !== undefined) updates.jobTitle = payload.jobTitle;
  if (payload.phone !== undefined) updates.phone = payload.phone;

  const updated = await User.findOneAndUpdate(
    { _id: user._id, organizationId: user.organizationId },
    { $set: updates },
    { new: true, runValidators: true }
  );

  await recordAuditLog({
    organizationId: user.organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.PROFILE_UPDATED,
    resourceType: 'User',
    resourceId: user._id,
    metadata: { updatedFields: Object.keys(updates) },
    ...meta,
  });

  return serializeUser(updated);
};

export const changePassword = async (user, { currentPassword, newPassword }, meta = {}) => {
  const dbUser = await User.findById(user._id).select('+passwordHash +tokenVersion');
  if (!dbUser) {
    throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
  }

  const matches = await bcrypt.compare(currentPassword, dbUser.passwordHash);
  if (!matches) {
    throw ApiError.badRequest('Current password is incorrect', undefined, 'INVALID_PASSWORD');
  }

  if (currentPassword === newPassword) {
    throw ApiError.badRequest(
      'New password must be different from your current password',
      undefined,
      'SAME_PASSWORD'
    );
  }

  dbUser.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  dbUser.tokenVersion = (dbUser.tokenVersion ?? 0) + 1;
  await dbUser.save();

  await recordAuditLog({
    organizationId: dbUser.organizationId,
    userId: dbUser._id,
    action: AUDIT_ACTIONS.PASSWORD_CHANGED,
    resourceType: 'User',
    resourceId: dbUser._id,
    metadata: {},
    ...meta,
  });

  // Issue a fresh valid token for the active session after revoking old ones
  return { token: signAuthToken(dbUser) };
};

const hashResetToken = (rawToken) =>
  crypto.createHash('sha256').update(rawToken).digest('hex');

export const requestPasswordReset = async (email, meta = {}) => {
  const user = await User.findOne({ email }).select('+passwordResetTokenHash +passwordResetExpiresAt');

  // Return identical generic message to prevent email enumeration attacks
  const response = {
    message: 'If an account exists for that email, password reset instructions have been issued.',
  };

  if (!user || !user.isActive) {
    return response;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  user.passwordResetTokenHash = hashResetToken(rawToken);
  user.passwordResetExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  await user.save();

  await recordAuditLog({
    organizationId: user.organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.PASSWORD_RESET_REQUESTED,
    resourceType: 'User',
    resourceId: user._id,
    metadata: { expiresInMinutes: 30 },
    ...meta,
  });

  // Only expose token in non-production for local development/testing until SMTP is configured
  if (!env.isProduction) {
    response.devResetToken = rawToken;
    response.expiresAt = user.passwordResetExpiresAt.toISOString();
  }

  return response;
};

export const resetPassword = async ({ token, newPassword }, meta = {}) => {
  const hashed = hashResetToken(token);
  const user = await User.findOne({
    passwordResetTokenHash: hashed,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpiresAt +tokenVersion');

  if (!user) {
    throw ApiError.badRequest(
      'Password reset token is invalid or has expired',
      undefined,
      'INVALID_RESET_TOKEN'
    );
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  await user.save();

  await recordAuditLog({
    organizationId: user.organizationId,
    userId: user._id,
    action: AUDIT_ACTIONS.PASSWORD_RESET_COMPLETED,
    resourceType: 'User',
    resourceId: user._id,
    metadata: {},
    ...meta,
  });

  return { message: 'Password has been reset successfully. You can now log in.' };
};
