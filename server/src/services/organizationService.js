import bcrypt from 'bcrypt';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { AUDIT_ACTIONS, ROLES } from '../utils/constants.js';
import { recordAuditLog } from './auditService.js';
import { serializeOrganization, serializeUser } from './authService.js';

const BCRYPT_ROUNDS = 12;

export const getOrganizationDetails = async (organizationId) => {
  const org = await Organization.findById(organizationId);
  if (!org) {
    throw ApiError.notFound('Organization not found', 'ORG_NOT_FOUND');
  }
  return serializeOrganization(org);
};

export const updateOrganizationDetails = async (organizationId, actor, payload, meta = {}) => {
  const org = await Organization.findById(organizationId);
  if (!org) {
    throw ApiError.notFound('Organization not found', 'ORG_NOT_FOUND');
  }

  const changedFields = [];
  for (const field of ['name', 'industry', 'currency', 'fiscalYearStartMonth', 'taxId']) {
    if (payload[field] !== undefined) {
      org[field] = payload[field];
      changedFields.push(field);
    }
  }

  if (payload.address) {
    org.address = {
      ...(org.address?.toObject ? org.address.toObject() : org.address),
      ...payload.address,
    };
    changedFields.push('address');
  }

  await org.save();

  await recordAuditLog({
    organizationId: org._id,
    userId: actor._id,
    action: AUDIT_ACTIONS.ORG_UPDATED,
    resourceType: 'Organization',
    resourceId: org._id,
    metadata: { changedFields },
    ...meta,
  });

  return serializeOrganization(org);
};

export const listOrganizationMembers = async (organizationId) => {
  const members = await User.find({ organizationId }).sort({ createdAt: 1 });
  return members.map(serializeUser);
};

export const addOrganizationMember = async (organizationId, actor, payload, meta = {}) => {
  // Only owners can appoint new admins
  if (payload.role === ROLES.ADMIN && actor.role !== ROLES.OWNER) {
    throw ApiError.forbidden('Only the organization Owner can create Admin accounts', 'ROLE_FORBIDDEN');
  }

  const existing = await User.findOne({ email: payload.email }).select('_id');
  if (existing) {
    throw ApiError.conflict('A user with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(payload.password, BCRYPT_ROUNDS);
  const member = await User.create({
    organizationId,
    name: payload.name,
    email: payload.email,
    passwordHash,
    role: payload.role,
    jobTitle: payload.jobTitle || '',
  });

  await recordAuditLog({
    organizationId,
    userId: actor._id,
    action: AUDIT_ACTIONS.MEMBER_ADDED,
    resourceType: 'User',
    resourceId: member._id,
    metadata: { memberEmail: member.email, role: member.role },
    ...meta,
  });

  return serializeUser(member);
};

export const updateOrganizationMember = async (organizationId, actor, memberId, payload, meta = {}) => {
  const member = await User.findOne({ _id: memberId, organizationId }).select('+tokenVersion');
  if (!member) {
    throw ApiError.notFound('Team member not found in your organization', 'MEMBER_NOT_FOUND');
  }

  // Only owner can modify an owner or assign owner/admin roles
  if (
    (member.role === ROLES.OWNER || payload.role === ROLES.OWNER || payload.role === ROLES.ADMIN) &&
    actor.role !== ROLES.OWNER
  ) {
    throw ApiError.forbidden('Only the organization Owner can modify Owner or Admin permissions', 'ROLE_FORBIDDEN');
  }

  // Prevent removing or deactivating the last active Owner
  if (member.role === ROLES.OWNER && (payload.role && payload.role !== ROLES.OWNER || payload.isActive === false)) {
    const activeOwnerCount = await User.countDocuments({
      organizationId,
      role: ROLES.OWNER,
      isActive: true,
    });
    if (activeOwnerCount <= 1) {
      throw ApiError.badRequest(
        'Cannot remove or deactivate the last active Owner of the organization',
        undefined,
        'LAST_OWNER'
      );
    }
  }

  const previousRole = member.role;
  const previousActive = member.isActive;

  if (payload.role !== undefined) member.role = payload.role;
  if (payload.jobTitle !== undefined) member.jobTitle = payload.jobTitle;
  if (payload.isActive !== undefined) {
    member.isActive = payload.isActive;
    if (payload.isActive === false) {
      member.tokenVersion = (member.tokenVersion ?? 0) + 1; // Revoke active sessions immediately
    }
  }

  await member.save();

  const roleChanged = previousRole !== member.role;
  await recordAuditLog({
    organizationId,
    userId: actor._id,
    action: roleChanged ? AUDIT_ACTIONS.PERMISSION_CHANGED : AUDIT_ACTIONS.MEMBER_UPDATED,
    resourceType: 'User',
    resourceId: member._id,
    metadata: {
      memberEmail: member.email,
      previousRole,
      newRole: member.role,
      previousActive,
      newActive: member.isActive,
    },
    ...meta,
  });

  return serializeUser(member);
};
