import { computeFeeSplit } from './fee-split';
import { Money } from '../../platform/common/money/money';

describe('computeFeeSplit', () => {
  it('splits a round amount at a round rate', () => {
    const { feeAmount, netAmount } = computeFeeSplit(Money.of(100_000, 'NGN'), { feeBps: 250, feeCapAmount: null });

    expect(feeAmount.amount).toBe(2_500);
    expect(netAmount.amount).toBe(97_500);
  });

  it('always accounts for every minor unit of the gross', () => {
    const gross = Money.of(999_983, 'NGN');
    const { feeAmount, netAmount } = computeFeeSplit(gross, { feeBps: 317, feeCapAmount: null });

    expect(feeAmount.amount + netAmount.amount).toBe(gross.amount);
  });

  it('rounds the fee down so the platform never over-collects', () => {
    const { feeAmount, netAmount } = computeFeeSplit(Money.of(999, 'NGN'), { feeBps: 250, feeCapAmount: null });

    expect(feeAmount.amount).toBe(24);
    expect(netAmount.amount).toBe(975);
  });

  it('charges nothing at a zero rate', () => {
    const { feeAmount, netAmount } = computeFeeSplit(Money.of(100_000, 'NGN'), { feeBps: 0, feeCapAmount: null });

    expect(feeAmount.amount).toBe(0);
    expect(netAmount.amount).toBe(100_000);
  });

  it('takes the whole amount at a full ten thousand bps', () => {
    const { feeAmount, netAmount } = computeFeeSplit(Money.of(100_000, 'NGN'), { feeBps: 10_000, feeCapAmount: null });

    expect(feeAmount.amount).toBe(100_000);
    expect(netAmount.amount).toBe(0);
  });

  it('rounds a sub-unit fee down to zero', () => {
    const { feeAmount, netAmount } = computeFeeSplit(Money.of(10, 'NGN'), { feeBps: 1, feeCapAmount: null });

    expect(feeAmount.amount).toBe(0);
    expect(netAmount.amount).toBe(10);
  });

  it('keeps both sides in the currency of the gross', () => {
    const { feeAmount, netAmount } = computeFeeSplit(Money.of(100_000, 'USD'), { feeBps: 250, feeCapAmount: null });

    expect(feeAmount.currency).toBe('USD');
    expect(netAmount.currency).toBe('USD');
  });

  it('never produces a fractional minor unit', () => {
    for (const bps of [1, 37, 250, 999, 4_321]) {
      const { feeAmount, netAmount } = computeFeeSplit(Money.of(123_457, 'NGN'), { feeBps: bps, feeCapAmount: null });

      expect(Number.isInteger(feeAmount.amount)).toBe(true);
      expect(Number.isInteger(netAmount.amount)).toBe(true);
    }
  });

  it('charges the rate up to the cap and no more beyond it', () => {
    const terms = { feeBps: 50, feeCapAmount: 750_000 };

    expect(computeFeeSplit(Money.of(149_999_900, 'NGN'), terms).feeAmount.amount).toBe(749_999);
    expect(computeFeeSplit(Money.of(150_000_000, 'NGN'), terms).feeAmount.amount).toBe(750_000);
    expect(computeFeeSplit(Money.of(500_000_000, 'NGN'), terms)).toEqual({
      feeAmount: Money.of(750_000, 'NGN'),
      netAmount: Money.of(499_250_000, 'NGN'),
    });
  });
});
