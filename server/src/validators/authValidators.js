import { z } from 'zod';
import { ROLES, SUPPORTED_CURRENCIES } from '../utils/constants.js';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID format');

export const registerSchema = {
  body: z.object({
    businessName: z.string().trim().min(2, 'Business name is required').max(120),
    industry: z.string().trim().max(80).optional().default('General Business'),
    currency: z.enum(SUPPORTED_CURRENCIES).optional().default('INR'),
    name: z.string().trim().min(2, 'Full name is required').max(100),
    email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
    password: passwordSchema,
    jobTitle: z.string().trim().max(80).optional().default('Founder / Owner'),
  }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
    password: z.string().min(1, 'Password is required'),
  }),
};

export const updateProfileSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      jobTitle: z.string().trim().max(80).optional(),
      phone: z.string().trim().max(30).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
  }),
};

export const forgotPasswordSchema = {
  body: z.object({
    email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  }),
};

export const resetPasswordSchema = {
  body: z.object({
    token: z.string().trim().min(20, 'Invalid reset token'),
    newPassword: passwordSchema,
  }),
};

export const updateOrganizationSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(120).optional(),
      industry: z.string().trim().max(80).optional(),
      currency: z.enum(SUPPORTED_CURRENCIES).optional(),
      fiscalYearStartMonth: z.coerce.number().int().min(1).max(12).optional(),
      taxId: z.string().trim().max(60).optional(),
      address: z
        .object({
          street: z.string().trim().max(160).optional(),
          city: z.string().trim().max(80).optional(),
          state: z.string().trim().max(80).optional(),
          country: z.string().trim().max(80).optional(),
          postalCode: z.string().trim().max(20).optional(),
        })
        .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
    }),
};

export const addMemberSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Full name is required').max(100),
    email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
    password: passwordSchema,
    role: z.enum([ROLES.ADMIN, ROLES.ACCOUNTANT, ROLES.ANALYST]),
    jobTitle: z.string().trim().max(80).optional().default(''),
  }),
};

export const updateMemberSchema = {
  params: z.object({
    memberId: objectIdSchema,
  }),
  body: z
    .object({
      role: z.enum([ROLES.OWNER, ROLES.ADMIN, ROLES.ACCOUNTANT, ROLES.ANALYST]).optional(),
      isActive: z.boolean().optional(),
      jobTitle: z.string().trim().max(80).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one update field is required',
    }),
};
