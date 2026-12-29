import { z } from 'zod';

export const userRoleSchema = z.enum(['USER', 'ARBITER', 'ADMIN', 'STAFF']);

export type UserRole = z.infer<typeof userRoleSchema>;

export const userStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);

export type UserStatus = z.infer<typeof userStatusSchema>;

export const userResponseSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: userRoleSchema,
  emailVerified: z.boolean(),
  createdAt: z.coerce.date(),
  avatarUrl: z.string().url().nullable(),
  phone: z.string().nullable(),
  phoneVerified: z.boolean(),
});

export type UserResponse = z.infer<typeof userResponseSchema>;

export const userSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(320),
  role: userRoleSchema.default('USER'),
});

export type UserSearchQueryDto = z.infer<typeof userSearchQuerySchema>;

export const referralCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{8}$/, 'Referral codes are 8 letters and numbers');

export const referralSummarySchema = z.object({
  referralCode: z.string(),
  referredCount: z.number().int().nonnegative(),
});

export type ReferralSummary = z.infer<typeof referralSummarySchema>;
