import { platformFeeTermsFor, type Currency, type PlatformFeeTerms } from '@mezzo/shared-types';
import { formatMoney } from './money';

export function describePlatformFee(terms: PlatformFeeTerms, currency: Currency): string {
  const rate = `${terms.feeBps / 100}%`;
  return terms.feeCapAmount === null
    ? rate
    : `${rate}, capped at ${formatMoney(terms.feeCapAmount, currency)}`;
}

export function describeCurrentPlatformFee(currency: Currency): string {
  return describePlatformFee(platformFeeTermsFor(currency), currency);
}
