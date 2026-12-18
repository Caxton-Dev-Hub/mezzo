import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Currency } from '../../common/money/currency';
import { Money } from '../../common/money/money';
import {
  Bank,
  InitializeTransactionInput,
  InitializeTransactionResult,
  InitiateTransferInput,
  InitiateTransferResult,
  PaymentProvider,
  PaymentProviderName,
  ProviderBalance,
  ProviderTransaction,
  ProviderTransferStatus,
  ResolveAccountInput,
  ResolveAccountResult,
  SettledAmount,
  SettlementLookup,
  TransactionWindow,
} from './payment-provider.interface';
import { SettlementUnavailableError } from '../errors/settlement-unavailable.error';

const FAKE_BANKS: Bank[] = [
  { code: '058', name: 'GTBank' },
  { code: '011', name: 'First Bank of Nigeria' },
  { code: '044', name: 'Access Bank' },
  { code: '057', name: 'Zenith Bank' },
];

@Injectable()
export class FakePaystackProvider implements PaymentProvider {
  readonly name: PaymentProviderName = 'paystack';

  private readonly transactions: ProviderTransaction[] = [];

  private readonly transferReferences = new Set<string>();

  private readonly initialized = new Map<string, InitializeTransactionInput>();

  private depositFeeKobo = 0;

  private balanceKobo = 0;

  quoteProcessingFee(price: Money): Money {
    return Money.of(this.depositFeeKobo, price.currency);
  }

  initializeTransaction(input: InitializeTransactionInput): Promise<InitializeTransactionResult> {
    this.initialized.set(input.reference, input);
    return Promise.resolve({
      authorizationUrl: `https://checkout.fake-paystack.test/${randomUUID()}`,
      reference: input.reference,
    });
  }

  listTransactions(window: TransactionWindow): Promise<ProviderTransaction[]> {
    return Promise.resolve(
      this.transactions.filter(
        (transaction) =>
          transaction.paidAt !== null &&
          transaction.paidAt >= window.from &&
          transaction.paidAt <= window.to,
      ),
    );
  }

  getSettledAmount({ reference }: SettlementLookup): Promise<SettledAmount> {
    const input = this.initialized.get(reference);
    if (!input) {
      return Promise.reject(new SettlementUnavailableError());
    }
    return Promise.resolve({
      reference,
      amountKobo: input.amountKobo - this.depositFeeKobo,
      currency: input.currency,
    });
  }

  initiateTransfer(input: InitiateTransferInput): Promise<InitiateTransferResult> {
    this.transferReferences.add(input.reference);
    return Promise.resolve({
      transferCode: `fake-transfer-${randomUUID()}`,
      reference: input.reference,
    });
  }

  getTransferStatus(reference: string): Promise<ProviderTransferStatus> {
    return Promise.resolve(this.transferReferences.has(reference) ? 'success' : 'not_found');
  }

  listBanks(): Promise<Bank[]> {
    return Promise.resolve(FAKE_BANKS);
  }

  resolveAccount(input: ResolveAccountInput): Promise<ResolveAccountResult> {
    return Promise.resolve({ accountName: `Test Account ${input.accountNumber.slice(-4)}` });
  }

  getBalance(currency: Currency): Promise<ProviderBalance> {
    return Promise.resolve({ amountKobo: this.balanceKobo, currency });
  }

  seedTransaction(transaction: ProviderTransaction): void {
    this.transactions.push(transaction);
  }

  seedBalance(amountKobo: number): void {
    this.balanceKobo = amountKobo;
  }

  seedDepositFee(amountKobo: number): void {
    this.depositFeeKobo = amountKobo;
  }

  reset(): void {
    this.initialized.clear();
    this.depositFeeKobo = 0;
    this.transactions.length = 0;
    this.balanceKobo = 0;
  }
}
