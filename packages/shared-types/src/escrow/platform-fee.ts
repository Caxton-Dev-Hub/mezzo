import type { Currency } from '../money/money.schemas';

export interface PlatformFeeTerms {
  feeBps: number;
  feeCapAmount: number | null;
}

export const PLATFORM_FEE_BPS = 50;
export const PLATFORM_FEE_CAP_KOBO = 750_000;

export function platformFeeTermsFor(currency: Currency): PlatformFeeTerms {
  return {
    feeBps: PLATFORM_FEE_BPS,
    feeCapAmount: currency === 'NGN' ? PLATFORM_FEE_CAP_KOBO : null,
  };
}

export function computePlatformFee(amount: number, terms: PlatformFeeTerms): number {
  const uncapped = Math.floor((amount * terms.feeBps) / 10_000);
  return terms.feeCapAmount === null ? uncapped : Math.min(uncapped, terms.feeCapAmount);
}
