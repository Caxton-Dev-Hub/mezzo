import { z } from 'zod';
import { currencySchema, moneySchema } from '../money/money.schemas';

export const paymentIntentStatusSchema = z.enum(['PENDING', 'FUNDED', 'QUARANTINED']);

export type PaymentIntentStatus = z.infer<typeof paymentIntentStatusSchema>;

export const paymentIntentResponseSchema = z.object({
  id: z.string().uuid(),
  escrowId: z.string().uuid().nullable(),
  amount: z.number().int().nonnegative(),
  processingFeeAmount: z.number().int().nonnegative(),
  currency: currencySchema,
  status: paymentIntentStatusSchema,
  reference: z.string().min(1),
  authorizationUrl: z.string().url().nullable(),
});

export type PaymentIntentResponse = z.infer<typeof paymentIntentResponseSchema>;

export const fundingQuoteSchema = z.object({
  price: moneySchema,
  processingFee: moneySchema,
  total: moneySchema,
});

export type FundingQuote = z.infer<typeof fundingQuoteSchema>;

export const latestPaymentIntentResponseSchema = z.object({
  intent: paymentIntentResponseSchema.nullable(),
  quote: fundingQuoteSchema.nullable(),
});

export type LatestPaymentIntentResponse = z.infer<typeof latestPaymentIntentResponseSchema>;

export const payoutStatusSchema = z.enum(['PENDING', 'CONFIRMED', 'FAILED']);

export type PayoutStatus = z.infer<typeof payoutStatusSchema>;

export const requestPayoutSchema = z.object({
  amount: moneySchema.extend({ amount: z.number().int().positive() }),
  idempotencyKey: z.string().uuid(),
});

export type RequestPayoutDto = z.infer<typeof requestPayoutSchema>;

export const payoutResponseSchema = z.object({
  id: z.string().uuid(),
  sellerId: z.string().uuid(),
  amount: z.number().int().nonnegative(),
  currency: currencySchema,
  status: payoutStatusSchema,
  reference: z.string().min(1),
  createdAt: z.coerce.date(),
});

export type PayoutResponse = z.infer<typeof payoutResponseSchema>;

export const bankSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
});

export type Bank = z.infer<typeof bankSchema>;

export const listBanksResponseSchema = z.array(bankSchema);

export const payoutAccountInputSchema = z.object({
  bankCode: z.string().trim().min(1).max(32),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Enter a valid 10-digit account number'),
});

export type PayoutAccountInput = z.infer<typeof payoutAccountInputSchema>;

export const verifyPayoutAccountResponseSchema = z.object({
  accountName: z.string().min(1),
});

export type VerifyPayoutAccountResponse = z.infer<typeof verifyPayoutAccountResponseSchema>;

export const payoutAccountResponseSchema = z.object({
  bankCode: z.string().min(1),
  bankName: z.string().min(1),
  accountNumber: z.string().min(1),
  accountName: z.string().min(1),
  updatedAt: z.coerce.date(),
});

export type PayoutAccountResponse = z.infer<typeof payoutAccountResponseSchema>;

export const walletBalancesResponseSchema = z.object({
  available: moneySchema,
  pending: moneySchema,
  heldInEscrow: moneySchema,
});

export type WalletBalancesResponse = z.infer<typeof walletBalancesResponseSchema>;

export const walletActivityKindSchema = z.enum([
  'WALLET_TOPUP',
  'ESCROW_FUNDING',
  'ESCROW_RELEASE',
  'ESCROW_REFUND',
  'DISPUTE_RESOLUTION',
  'PAYOUT',
  'PAYOUT_REVERSAL',
  'ADMIN_CREDIT',
  'DEVICE_CHARGING',
  'OTHER',
]);

export type WalletActivityKind = z.infer<typeof walletActivityKindSchema>;

export const walletActivityDirectionSchema = z.enum(['IN', 'OUT']);

export type WalletActivityDirection = z.infer<typeof walletActivityDirectionSchema>;

export const walletActivityResponseSchema = z.object({
  id: z.string().min(1),
  kind: walletActivityKindSchema,
  direction: walletActivityDirectionSchema,
  amount: moneySchema,
  escrowId: z.string().uuid().nullable(),
  occurredAt: z.coerce.date(),
});

export type WalletActivityResponse = z.infer<typeof walletActivityResponseSchema>;

export const FUND_WALLET_MIN_KOBO = 10_000;
export const FUND_WALLET_MAX_KOBO = 10_000_000;

export const fundWalletSchema = z.object({
  amountKobo: z.number().int().min(FUND_WALLET_MIN_KOBO).max(FUND_WALLET_MAX_KOBO),
});

export type FundWalletDto = z.infer<typeof fundWalletSchema>;
