import { z } from 'zod';
import { moneySchema } from '../money/money.schemas';

export const CASH_TOPUP_MIN_KOBO = 10_000;
export const STAFF_CASH_LIMIT_MAX_KOBO = 100_000_000;

const nairaSchema = moneySchema.extend({ currency: z.literal('NGN') });

export const cashTopupSchema = z.object({
  customerId: z.string().uuid(),
  shopId: z.string().uuid(),
  amount: nairaSchema.extend({
    amount: z.number().int().min(CASH_TOPUP_MIN_KOBO).max(STAFF_CASH_LIMIT_MAX_KOBO),
  }),
  idempotencyKey: z.string().uuid(),
});

export type CashTopupDto = z.infer<typeof cashTopupSchema>;

export const setStaffCashLimitSchema = z.object({
  limit: nairaSchema.extend({
    amount: z.number().int().nonnegative().max(STAFF_CASH_LIMIT_MAX_KOBO),
  }),
  reason: z.string().trim().min(1, 'Enter a reason').max(500),
});

export type SetStaffCashLimitDto = z.infer<typeof setStaffCashLimitSchema>;

export const confirmCashHandoverSchema = z.object({
  amount: nairaSchema.extend({ amount: z.number().int().positive() }),
  reference: z.string().trim().min(1, 'Say how the money was received').max(200),
  idempotencyKey: z.string().uuid(),
});

export type ConfirmCashHandoverDto = z.infer<typeof confirmCashHandoverSchema>;

export const staffCashSummarySchema = z.object({
  staffId: z.string().uuid(),
  email: z.string().email(),
  held: moneySchema,
  limit: moneySchema,
  available: moneySchema,
});

export type StaffCashSummary = z.infer<typeof staffCashSummarySchema>;

export const cashTopupResponseSchema = z.object({
  id: z.string().uuid(),
  customerEmail: z.string().nullable(),
  amount: moneySchema,
  debtCollected: moneySchema,
  customerBalance: moneySchema,
  createdAt: z.string(),
});

export type CashTopupResponse = z.infer<typeof cashTopupResponseSchema>;

export const cashHandoverResponseSchema = z.object({
  id: z.string().uuid(),
  amount: moneySchema,
  reference: z.string(),
  confirmedBy: z.string().nullable(),
  createdAt: z.string(),
});

export type CashHandoverResponse = z.infer<typeof cashHandoverResponseSchema>;

export const staffCashDetailSchema = staffCashSummarySchema.extend({
  topups: z.array(cashTopupResponseSchema),
  handovers: z.array(cashHandoverResponseSchema),
});

export type StaffCashDetail = z.infer<typeof staffCashDetailSchema>;
