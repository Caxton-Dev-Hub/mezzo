import { z } from 'zod';
import { KycTier } from '../../platform/identity/kyc/entities/kyc-tier.enum';

export const postAdjustmentSchema = z.object({
  debitAccountRef: z.string().min(1),
  creditAccountRef: z.string().min(1),
  amount: z.number().int().positive(),
  currency: z.enum(['NGN', 'USD']),
  idempotencyKey: z.string().uuid(),
  reason: z.string().trim().min(1).max(2000),
});

export type PostAdjustmentDto = z.infer<typeof postAdjustmentSchema>;

export const overrideKycTierSchema = z.object({
  tier: z.nativeEnum(KycTier),
  reason: z.string().trim().min(1).max(2000),
});

export type OverrideKycTierDto = z.infer<typeof overrideKycTierSchema>;

export const updateWhatsappTransactionalEnabledSchema = z.object({
  enabled: z.boolean(),
  reason: z.string().trim().min(1).max(2000),
});

export type UpdateWhatsappTransactionalEnabledDto = z.infer<
  typeof updateWhatsappTransactionalEnabledSchema
>;

export const creditUserAccountSchema = z.object({
  amount: z.number().int().positive().max(10000000),
  reason: z.string().trim().min(10).max(500),
  idempotencyKey: z.string().uuid(),
});

export type CreditUserAccountDto = z.infer<typeof creditUserAccountSchema>;

export const updateUserNicknameSchema = z.object({
  nickname: z.string().max(80).nullable(),
});

export type UpdateUserNicknameDto = z.infer<typeof updateUserNicknameSchema>;
