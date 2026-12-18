import { Currency } from '../../common/money/currency';
import { Money } from '../../common/money/money';

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export type PaymentProviderName = 'paystack' | 'flutterwave';

export interface InitializeTransactionInput {
  email: string;
  amountKobo: number;
  currency: Currency;
  reference: string;
  escrowId?: string;
  metadata: Record<string, unknown>;
}

export interface InitializeTransactionResult {
  authorizationUrl: string;
  reference: string;
}

export type ProviderTransactionStatus = 'success' | 'failed' | 'abandoned';

export interface ProviderTransaction {
  reference: string;
  amountKobo: number;
  currency: Currency;
  status: ProviderTransactionStatus;
  paidAt: Date | null;
}

export interface SettlementLookup {
  transactionId: string;
  reference: string;
}

export interface SettledAmount {
  reference: string;
  amountKobo: number;
  currency: string;
}

export interface TransactionWindow {
  from: Date;
  to: Date;
}

export interface InitiateTransferInput {
  amountKobo: number;
  currency: Currency;
  reference: string;
  accountNumber: string;
  bankCode: string;
  reason?: string;
}

export interface InitiateTransferResult {
  transferCode: string;
  reference: string;
}

export type ProviderTransferStatus = 'success' | 'failed' | 'pending' | 'not_found';

export interface Bank {
  code: string;
  name: string;
}

export interface ResolveAccountInput {
  accountNumber: string;
  bankCode: string;
}

export interface ResolveAccountResult {
  accountName: string;
}

export interface ProviderBalance {
  amountKobo: number;
  currency: Currency;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  quoteProcessingFee(price: Money): Money;
  initializeTransaction(input: InitializeTransactionInput): Promise<InitializeTransactionResult>;
  listTransactions(window: TransactionWindow): Promise<ProviderTransaction[]>;
  getSettledAmount(lookup: SettlementLookup): Promise<SettledAmount>;
  initiateTransfer(input: InitiateTransferInput): Promise<InitiateTransferResult>;
  getTransferStatus(reference: string): Promise<ProviderTransferStatus>;
  listBanks(): Promise<Bank[]>;
  resolveAccount(input: ResolveAccountInput): Promise<ResolveAccountResult>;
  getBalance(currency: Currency): Promise<ProviderBalance>;
}
