import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { AUTH_COOKIE_NAME } from '../utils/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  if (req.cookies?.[AUTH_COOKIE_NAME]) {
    return req.cookies[AUTH_COOKIE_NAME];
  }

  return null;
};

export const requireAuth = asyncHandler(async (req, _res, next) => {
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    throw new ApiError(
      500,
      'JWT_SECRET is not properly configured on the server',
      'AUTH_CONFIG_ERROR'
    );
  }

  const token = extractToken(req);
  if (!token) {
    throw ApiError.unauthorized('Authentication token is missing', 'TOKEN_MISSING');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Session expired. Please log in again.', 'TOKEN_EXPIRED');
    }
    throw ApiError.unauthorized('Invalid authentication token', 'TOKEN_INVALID');
  }

  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user) {
    throw ApiError.unauthorized('Account not found', 'USER_NOT_FOUND');
  }

  if (!user.isActive) {
    throw ApiError.forbidden('This account has been deactivated', 'ACCOUNT_DISABLED');
  }

  if (payload.tokenVersion !== user.tokenVersion) {
    throw ApiError.unauthorized('Session has been revoked. Please log in again.', 'SESSION_REVOKED');
  }

  // SECURITY: Always derive organization scope strictly from the verified database user,
  // never from headers, query parameters, or request body supplied by the client.
  req.user = user;
  req.organizationId = user.organizationId.toString();

  next();
});
