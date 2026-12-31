import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME } from '../utils/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getRequestMeta } from '../services/auditService.js';
import * as authService from '../services/authService.js';

const setAuthCookie = (res, token) => {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'strict' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/',
  });
};

const clearAuthCookie = (res) => {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'strict' : 'lax',
    path: '/',
  });
};

export const register = asyncHandler(async (req, res) => {
  const result = await authService.registerBusinessAndOwner(req.body, getRequestMeta(req));
  setAuthCookie(res, result.token);

  res.status(201).json({
    success: true,
    message: 'Business account created successfully',
    data: result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.loginUser(req.body, getRequestMeta(req));
  setAuthCookie(res, result.token);

  res.status(200).json({
    success: true,
    message: 'Logged in successfully',
    data: result,
  });
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logoutUser(req.user, getRequestMeta(req));
  clearAuthCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

export const me = asyncHandler(async (req, res) => {
  const result = await authService.getAuthenticatedProfile(req.user);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user, req.body, getRequestMeta(req));

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: { user },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { token } = await authService.changePassword(req.user, req.body, getRequestMeta(req));
  setAuthCookie(res, token);

  res.status(200).json({
    success: true,
    message: 'Password changed successfully',
    data: { token },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.requestPasswordReset(req.body.email, getRequestMeta(req));

  res.status(200).json({
    success: true,
    ...result,
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword(req.body, getRequestMeta(req));

  res.status(200).json({
    success: true,
    ...result,
  });
});
