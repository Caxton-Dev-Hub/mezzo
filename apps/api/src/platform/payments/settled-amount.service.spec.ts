import { ConfigService } from '@nestjs/config';
import { SettledAmountService } from './settled-amount.service';
import { SettlementUnavailableError } from './errors/settlement-unavailable.error';
import { FakePaystackProvider } from './providers/fake-paystack.provider';
import { FlutterwaveHttpProvider } from './providers/flutterwave-http.provider';
import { PaystackHttpProvider } from './providers/paystack-http.provider';
import { Money } from '../common/money/money';

const GROSS = Money.of(100_000, 'NGN');
const LOOKUP = { transactionId: '1', reference: 'ref-1' };

function buildHarness(activeProvider = 'flutterwave') {
  const flutterwave = jest
    .fn()
    .mockResolvedValue({ reference: 'ref-1', amountKobo: 98_600, currency: 'NGN' });
  const paystack = jest
    .fn()
    .mockResolvedValue({ reference: 'ref-1', amountKobo: 98_500, currency: 'NGN' });
  const fake = jest
    .fn()
    .mockResolvedValue({ reference: 'ref-1', amountKobo: 100_000, currency: 'NGN' });
  const service = new SettledAmountService(
    { get: () => activeProvider } as unknown as ConfigService,
    { getSettledAmount: fake } as unknown as FakePaystackProvider,
    { getSettledAmount: paystack } as unknown as PaystackHttpProvider,
    { getSettledAmount: flutterwave } as unknown as FlutterwaveHttpProvider,
  );
  return { service, flutterwave, paystack, fake };
}

describe('SettledAmountService', () => {
  it('splits a deposit into what was settled and the fee', async () => {
    const { service } = buildHarness();

    await expect(service.settle('flutterwave', LOOKUP, GROSS)).resolves.toEqual({
      net: Money.of(98_600, 'NGN'),
      fee: Money.of(1_400, 'NGN'),
    });
  });

  it('asks the provider that took the payment, not the active one', async () => {
    const { service, paystack, flutterwave } = buildHarness('flutterwave');

    await service.settle('paystack', LOOKUP, GROSS);

    expect(paystack).toHaveBeenCalledWith(LOOKUP);
    expect(flutterwave).not.toHaveBeenCalled();
  });

  it('never calls a live provider in fake mode', async () => {
    const { service, fake, paystack } = buildHarness('fake');

    await service.settle('paystack', LOOKUP, GROSS);

    expect(fake).toHaveBeenCalledWith(LOOKUP);
    expect(paystack).not.toHaveBeenCalled();
  });

  it('never credits more than the customer deposited', async () => {
    const { service, flutterwave } = buildHarness();
    flutterwave.mockResolvedValue({ reference: 'ref-1', amountKobo: 101_000, currency: 'NGN' });

    await expect(service.settle('flutterwave', LOOKUP, GROSS)).resolves.toEqual({
      net: GROSS,
      fee: Money.zero('NGN'),
    });
  });

  it.each([
    { reference: 'ref-other', amountKobo: 98_600, currency: 'NGN' },
    { reference: 'ref-1', amountKobo: 98_600, currency: 'USD' },
    { reference: 'ref-1', amountKobo: 0, currency: 'NGN' },
    { reference: 'ref-1', amountKobo: -100, currency: 'NGN' },
  ])('refuses a settlement that cannot be trusted: %p', async (settled) => {
    const { service, flutterwave } = buildHarness();
    flutterwave.mockResolvedValue(settled);

    await expect(service.settle('flutterwave', LOOKUP, GROSS)).rejects.toBeInstanceOf(
      SettlementUnavailableError,
    );
  });
});
