import { computePlatformFee, type PlatformFeeTerms } from '@mezzo/shared-types';
import { Money } from '../../platform/common/money/money';

export interface FeeSplit {
  feeAmount: Money;
  netAmount: Money;
}

export function computeFeeSplit(gross: Money, terms: PlatformFeeTerms): FeeSplit {
  const feeAmount = Money.of(computePlatformFee(gross.amount, terms), gross.currency);
  return { feeAmount, netAmount: gross.subtract(feeAmount) };
}
