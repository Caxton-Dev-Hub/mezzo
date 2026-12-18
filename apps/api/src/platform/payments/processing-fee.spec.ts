import { ConfigService } from '@nestjs/config';
import { Money } from '../common/money/money';
import { FlutterwaveHttpProvider } from './providers/flutterwave-http.provider';
import { PaystackHttpProvider } from './providers/paystack-http.provider';

const config = { get: () => undefined } as unknown as ConfigService;
const flutterwave = new FlutterwaveHttpProvider(config);
const paystack = new PaystackHttpProvider(config);

describe('processing fee quotes', () => {
  it.each([10_000, 100_000, 1_500_050, 50_000_000, 500_000_000])(
    'leaves the full price of %i kobo after Flutterwave takes 2% plus VAT',
    (amount) => {
      const price = Money.of(amount, 'NGN');
      const charged = price.add(flutterwave.quoteProcessingFee(price)).amount;

      const kept = charged - (charged * 215) / 10_000;
      expect(kept).toBeGreaterThanOrEqual(amount);
      expect(kept).toBeLessThan(amount + 1);
    },
  );

  it('uses the international Flutterwave rate for dollars', () => {
    expect(flutterwave.quoteProcessingFee(Money.of(100_000, 'USD'))).toEqual(Money.of(5_441, 'USD'));
  });

  it.each([
    [100_000, 1_523],
    [246_249, 3_750],
    [1_000_000, 25_381],
    [50_000_000, 200_000],
  ])('quotes Paystack on %i kobo as %i', (amount, fee) => {
    expect(paystack.quoteProcessingFee(Money.of(amount, 'NGN'))).toEqual(Money.of(fee, 'NGN'));
  });
});
