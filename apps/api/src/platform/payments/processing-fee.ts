import { Money } from '../common/money/money';

export interface ProcessingFeeRate {
  bps: number;
  flat?: number;
  cap?: number;
}

export function grossUpFee(price: Money, { bps, flat = 0, cap }: ProcessingFeeRate): Money {
  const charged = Math.ceil(((price.amount + flat) * 10_000) / (10_000 - bps));
  const fee = charged - price.amount;
  return Money.of(cap === undefined ? fee : Math.min(fee, cap), price.currency);
}
