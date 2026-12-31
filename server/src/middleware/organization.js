import { Organization } from '../models/Organization.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const requireOrganization = asyncHandler(async (req, _res, next) => {
  if (!req.user?.organizationId) {
    throw ApiError.forbidden('No organization associated with this account', 'ORG_MISSING');
  }

  // Defense-in-depth: prevent clients from overriding organizationId via body/query/params
  const suppliedOrgId =
    req.body?.organizationId || req.query?.organizationId || req.params?.organizationId;

  if (suppliedOrgId && String(suppliedOrgId) !== String(req.user.organizationId)) {
    throw ApiError.forbidden(
      'Cross-organization access is not permitted',
      'ORG_ACCESS_DENIED'
    );
  }

  // Strip organizationId from writable body to prevent mass-assignment attacks
  if (req.body && typeof req.body === 'object' && 'organizationId' in req.body) {
    delete req.body.organizationId;
  }

  const organization = await Organization.findById(req.user.organizationId);
  if (!organization || !organization.isActive) {
    throw ApiError.forbidden('Organization is inactive or not found', 'ORG_INACTIVE');
  }

  req.organization = organization;
  req.organizationId = organization._id.toString();

  next();
});
