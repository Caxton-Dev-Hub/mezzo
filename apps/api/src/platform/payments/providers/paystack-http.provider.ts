import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
  ProviderTransactionStatus,
  ProviderTransferStatus,
  ResolveAccountInput,
  ResolveAccountResult,
  SettledAmount,
  SettlementLookup,
  TransactionWindow,
} from './payment-provider.interface';
import { Currency } from '../../common/money/currency';
import { Money } from '../../common/money/money';
import { grossUpFee } from '../processing-fee';
import { SettlementUnavailableError } from '../errors/settlement-unavailable.error';
import { TransferRejectedError } from '../errors/transfer-rejected.error';
import { isDefinitiveRefusal } from './transfer-refusal';

const LOCAL_FEE_BPS = 150;
const LOCAL_FLAT_FEE_KOBO = 10_000;
const LOCAL_FLAT_FEE_FROM_KOBO = 250_000;
const LOCAL_FEE_CAP_KOBO = 200_000;
const INTERNATIONAL_FEE_BPS = 390;

interface PaystackInitializeResponse {
  status: boolean;
  data: { authorization_url: string; reference: string };
}

interface PaystackRecipientResponse {
  status: boolean;
  data: { recipient_code: string };
}

interface PaystackTransferResponse {
  status: boolean;
  data: { transfer_code: string; reference: string; status: string };
}

interface PaystackVerifyTransferResponse {
  status: boolean;
  data: { status: string };
}

const PAYSTACK_FAILED_TRANSFER_STATUSES = new Set([
  'failed',
  'reversed',
  'abandoned',
  'blocked',
  'rejected',
  'otp',
]);

interface PaystackBanksResponse {
  status: boolean;
  data: Array<{ code: string; name: string }>;
}

interface PaystackResolveAccountResponse {
  status: boolean;
  message: string;
  data: { account_number: string; account_name: string };
}

interface PaystackVerifyTransactionResponse {
  status: boolean;
  data: {
    reference: string;
    status: string;
    currency: string;
    amount: number;
    fees: number | null;
  };
}

interface PaystackBalanceResponse {
  status: boolean;
  data: Array<{ currency: string; balance: number }>;
}

interface PaystackListTransactionsResponse {
  status: boolean;
  data: Array<{
    reference: string;
    amount: number;
    currency: string;
    status: string;
    paid_at: string | null;
  }>;
}

@Injectable()
export class PaystackHttpProvider implements PaymentProvider {
  readonly name: PaymentProviderName = 'paystack';

  private readonly logger = new Logger(PaystackHttpProvider.name);

  constructor(private readonly configService: ConfigService) {}

  quoteProcessingFee(price: Money): Money {
    if (price.currency !== 'NGN') {
      return grossUpFee(price, { bps: INTERNATIONAL_FEE_BPS });
    }
    const withoutFlatFee = grossUpFee(price, { bps: LOCAL_FEE_BPS });
    if (price.add(withoutFlatFee).amount < LOCAL_FLAT_FEE_FROM_KOBO) {
      return withoutFlatFee;
    }
    return grossUpFee(price, {
      bps: LOCAL_FEE_BPS,
      flat: LOCAL_FLAT_FEE_KOBO,
      cap: LOCAL_FEE_CAP_KOBO,
    });
  }

  async initializeTransaction(
    input: InitializeTransactionInput,
  ): Promise<InitializeTransactionResult> {
    let callbackUrl: string;
    if (input.metadata?.fundingType === 'WALLET') {
      callbackUrl = `${this.configService.getOrThrow<string>('CHARGE_APP_URL')}/wallet`;
    } else {
      callbackUrl = `${this.configService.getOrThrow<string>('WEB_APP_URL')}/escrow/${input.escrowId}/fund`;
    }

    const response = await fetch(`${this.baseUrl()}/transaction/initialize`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo,
        currency: input.currency,
        reference: input.reference,
        callback_url: callbackUrl,
        metadata: input.metadata,
      }),
    });

    if (!response.ok) {
      throw await this.failure(response, 'Paystack transaction initialization failed');
    }

    const body = (await response.json()) as PaystackInitializeResponse;
    return { authorizationUrl: body.data.authorization_url, reference: body.data.reference };
  }

  async listTransactions(window: TransactionWindow): Promise<ProviderTransaction[]> {
    const params = new URLSearchParams({
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      perPage: '100',
    });

    const response = await fetch(`${this.baseUrl()}/transaction?${params.toString()}`, {
      method: 'GET',
      headers: this.headers(),
    });

    if (!response.ok) {
      throw await this.failure(response, 'Paystack transaction listing failed');
    }

    const body = (await response.json()) as PaystackListTransactionsResponse;
    return body.data.map((transaction) => ({
      reference: transaction.reference,
      amountKobo: transaction.amount,
      currency: transaction.currency as Currency,
      status: this.mapStatus(transaction.status),
      paidAt: transaction.paid_at ? new Date(transaction.paid_at) : null,
    }));
  }

  async getSettledAmount({ reference }: SettlementLookup): Promise<SettledAmount> {
    const response = await fetch(
      `${this.baseUrl()}/transaction/verify/${encodeURIComponent(reference)}`,
      { method: 'GET', headers: this.headers() },
    );

    if (!response.ok) {
      throw await this.failure(response, 'Paystack transaction verification failed');
    }

    const { data } = (await response.json()) as PaystackVerifyTransactionResponse;
    if (data.status !== 'success' || typeof data.fees !== 'number') {
      this.logger.error(
        `Paystack transaction ${reference} has no usable fee (status ${data.status})`,
      );
      throw new SettlementUnavailableError();
    }

    return {
      reference: data.reference,
      amountKobo: data.amount - data.fees,
      currency: data.currency,
    };
  }

  async initiateTransfer(input: InitiateTransferInput): Promise<InitiateTransferResult> {
    const recipientResponse = await fetch(`${this.baseUrl()}/transferrecipient`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        type: 'nuban',
        name: input.reference,
        account_number: input.accountNumber,
        bank_code: input.bankCode,
        currency: input.currency,
      }),
    });

    if (!recipientResponse.ok) {
      throw await this.transferFailure(
        recipientResponse,
        'Paystack transfer recipient creation failed',
      );
    }

    const recipient = (await recipientResponse.json()) as PaystackRecipientResponse;

    const transferResponse = await fetch(`${this.baseUrl()}/transfer`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        source: 'balance',
        amount: input.amountKobo,
        recipient: recipient.data.recipient_code,
        reference: input.reference,
        reason: input.reason,
      }),
    });

    if (!transferResponse.ok) {
      throw await this.transferFailure(transferResponse, 'Paystack transfer initiation failed');
    }

    const transfer = (await transferResponse.json()) as PaystackTransferResponse;

    if (transfer.data.status === 'otp') {
      this.logger.error(
        'Paystack transfer requires OTP finalisation; disable "Confirm transfers before sending" in the Paystack dashboard or implement the OTP flow',
      );
      throw new TransferRejectedError();
    }

    return { transferCode: transfer.data.transfer_code, reference: transfer.data.reference };
  }

  async getTransferStatus(reference: string): Promise<ProviderTransferStatus> {
    const response = await fetch(
      `${this.baseUrl()}/transfer/verify/${encodeURIComponent(reference)}`,
      { method: 'GET', headers: this.headers() },
    );

    if (response.status === 404) {
      return 'not_found';
    }
    if (!response.ok) {
      throw await this.failure(response, 'Paystack transfer verification failed');
    }

    const body = (await response.json()) as PaystackVerifyTransferResponse;
    if (body.data.status === 'success') {
      return 'success';
    }
    return PAYSTACK_FAILED_TRANSFER_STATUSES.has(body.data.status) ? 'failed' : 'pending';
  }

  async listBanks(): Promise<Bank[]> {
    const response = await fetch(`${this.baseUrl()}/bank?currency=NGN`, {
      method: 'GET',
      headers: this.headers(),
    });

    if (!response.ok) {
      throw await this.failure(response, 'Paystack bank list retrieval failed');
    }

    const body = (await response.json()) as PaystackBanksResponse;
    return body.data.map((bank) => ({ code: bank.code, name: bank.name }));
  }

  async resolveAccount(input: ResolveAccountInput): Promise<ResolveAccountResult> {
    const params = new URLSearchParams({
      account_number: input.accountNumber,
      bank_code: input.bankCode,
    });
    const response = await fetch(`${this.baseUrl()}/bank/resolve?${params.toString()}`, {
      method: 'GET',
      headers: this.headers(),
    });

    if (!response.ok) {
      throw await this.failure(response, 'Paystack account resolution failed');
    }

    const body = (await response.json()) as PaystackResolveAccountResponse;
    if (!body.status) {
      this.logger.error(`Paystack account resolution failed: ${body.message}`);
      throw new ServiceUnavailableException('Paystack account resolution failed');
    }

    return { accountName: body.data.account_name };
  }

  async getBalance(currency: Currency): Promise<ProviderBalance> {
    const response = await fetch(`${this.baseUrl()}/balance`, {
      method: 'GET',
      headers: this.headers(),
    });

    if (!response.ok) {
      throw await this.failure(response, 'Paystack balance retrieval failed');
    }

    const body = (await response.json()) as PaystackBalanceResponse;
    const entry = body.data.find((balance) => balance.currency === currency);
    if (!entry) {
      this.logger.error(`Paystack balance retrieval returned no ${currency} wallet`);
      throw new ServiceUnavailableException('Paystack balance retrieval failed');
    }

    return { amountKobo: entry.balance, currency };
  }

  private async failure(response: Response, message: string): Promise<ServiceUnavailableException> {
    const body = await response.text().catch(() => '');
    this.logger.error(
      `${message} (${response.status} ${response.statusText}): ${body.slice(0, 500)}`,
    );
    return new ServiceUnavailableException(message);
  }

  private async transferFailure(response: Response, message: string): Promise<Error> {
    const failure = await this.failure(response, message);
    return isDefinitiveRefusal(response.status) ? new TransferRejectedError() : failure;
  }

  private mapStatus(status: string): ProviderTransactionStatus {
    return status === 'success' || status === 'abandoned' ? status : 'failed';
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.configService.getOrThrow<string>('PAYSTACK_SECRET_KEY')}`,
      'Content-Type': 'application/json',
    };
  }

  private baseUrl(): string {
    return this.configService.getOrThrow<string>('PAYSTACK_BASE_URL');
  }
}
