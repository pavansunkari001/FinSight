import { ApiError } from '../utils/ApiError.js';
import { ROLE_PERMISSIONS } from '../utils/constants.js';

export const requireRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized());
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      ApiError.forbidden(
        `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        'ROLE_FORBIDDEN'
      )
    );
  }

  return next();
};

export const requirePermission = (permission) => (req, _res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized());
  }

  const permissions = ROLE_PERMISSIONS[req.user.role] || [];
  if (!permissions.includes(permission)) {
    return next(
      ApiError.forbidden(
        `Access denied. Missing required permission: ${permission}.`,
        'PERMISSION_DENIED'
      )
    );
  }

  return next();
};
