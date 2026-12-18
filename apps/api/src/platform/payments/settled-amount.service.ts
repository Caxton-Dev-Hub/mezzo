import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Currency } from '../common/money/currency';
import { Money } from '../common/money/money';
import { FakePaystackProvider } from './providers/fake-paystack.provider';
import { FlutterwaveHttpProvider } from './providers/flutterwave-http.provider';
import { PaystackHttpProvider } from './providers/paystack-http.provider';
import {
  PaymentProvider,
  PaymentProviderName,
  SettlementLookup,
} from './providers/payment-provider.interface';
import { SettlementUnavailableError } from './errors/settlement-unavailable.error';

export interface DepositSettlement {
  net: Money;
  fee: Money;
}

@Injectable()
export class SettledAmountService {
  constructor(
    private readonly configService: ConfigService,
    private readonly fakeProvider: FakePaystackProvider,
    private readonly paystackProvider: PaystackHttpProvider,
    private readonly flutterwaveProvider: FlutterwaveHttpProvider,
  ) {}

  async settle(
    providerName: PaymentProviderName,
    lookup: SettlementLookup,
    gross: Money,
  ): Promise<DepositSettlement> {
    const settled = await this.providerFor(providerName).getSettledAmount(lookup);
    if (settled.reference !== lookup.reference || settled.currency !== gross.currency) {
      throw new SettlementUnavailableError();
    }

    const received = this.toMoney(settled.amountKobo, gross.currency);
    const net = received.greaterThan(gross) ? gross : received;
    return { net, fee: gross.subtract(net) };
  }

  private toMoney(amountKobo: number, currency: Currency): Money {
    if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
      throw new SettlementUnavailableError();
    }
    return Money.of(amountKobo, currency);
  }

  private providerFor(name: PaymentProviderName): PaymentProvider {
    if (this.configService.get<string>('PAYMENT_PROVIDER') === 'fake') {
      return this.fakeProvider;
    }
    return name === 'flutterwave' ? this.flutterwaveProvider : this.paystackProvider;
  }
}
