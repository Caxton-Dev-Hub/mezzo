import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThan, Repository } from 'typeorm';
import { Payout } from '../database/entities/payout.entity';
import { PayoutAccount } from '../database/entities/payout-account.entity';
import { PayoutStatus } from './entities/payout-status.enum';
import { LedgerService } from '../ledger/ledger.service';
import { providerClearingRef, userWalletRef } from '../ledger/account-refs';
import { EntryDirection } from '../ledger/entities/entry-direction.enum';
import { KycService } from '../identity/kyc/kyc.service';
import { KycTier } from '../identity/kyc/entities/kyc-tier.enum';
import { UserRole } from '../identity/users/entities/user-role.enum';
import { UsersService } from '../identity/users/users.service';
import { Money } from '../common/money/money';
import { Bank, PAYMENT_PROVIDER, PaymentProvider } from './providers/payment-provider.interface';
import { PayoutAccountInput, RequestPayoutDto } from './dto/payout.schemas';
import { PayoutResponse, toPayoutResponse } from './dto/payout-response';
import { PayoutAccountResponse, toPayoutAccountResponse } from './dto/payout-account-response';
import { VerifyPayoutAccountResponse } from '@mezzo/shared-types';
import { PaymentWebhookEventInput } from './webhook-event';
import { InsufficientWalletBalanceError } from './errors/insufficient-wallet-balance.error';
import { PayoutAlreadyRetriedError } from './errors/payout-already-retried.error';
import { PayoutNotFailedError } from './errors/payout-not-failed.error';
import { PayoutAccountNotConfiguredError } from './errors/payout-account-not-configured.error';
import { PayoutAccountVerificationMismatchError } from './errors/payout-account-verification-mismatch.error';
import { UnknownBankError } from './errors/unknown-bank.error';
import { isUniqueViolation } from '../ledger/is-unique-violation';
import { TransferRejectedError } from './errors/transfer-rejected.error';
import { StaffPayoutNotAllowedError } from './errors/staff-payout-not-allowed.error';

function normalizeAccountName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export const PAYOUT_SETTLEMENT_GRACE_MS = 30 * 60 * 1000;

@Injectable()
export class PayoutService {
  private readonly logger = new Logger(PayoutService.name);

  constructor(
    @InjectRepository(Payout)
    private readonly payouts: Repository<Payout>,
    @InjectRepository(PayoutAccount)
    private readonly payoutAccounts: Repository<PayoutAccount>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly ledgerService: LedgerService,
    private readonly kycService: KycService,
    private readonly usersService: UsersService,
    @Inject(PAYMENT_PROVIDER)
    private readonly paymentProvider: PaymentProvider,
  ) {}

  async listBanks(): Promise<Bank[]> {
    const banks = await this.paymentProvider.listBanks();
    return [...banks].sort((a, b) => a.name.localeCompare(b.name));
  }

  async verifyAccount(input: PayoutAccountInput): Promise<VerifyPayoutAccountResponse> {
    return this.paymentProvider.resolveAccount(input);
  }

  async getPayoutAccount(sellerId: string): Promise<PayoutAccountResponse | null> {
    const account = await this.payoutAccounts.findOne({ where: { userId: sellerId } });
    return account ? toPayoutAccountResponse(account) : null;
  }

  async savePayoutAccount(
    sellerId: string,
    input: PayoutAccountInput,
  ): Promise<PayoutAccountResponse> {
    await this.kycService.requireTier(sellerId, KycTier.TIER_1);

    const banks = await this.paymentProvider.listBanks();
    const bank = banks.find((candidate) => candidate.code === input.bankCode);
    if (!bank) {
      throw new UnknownBankError();
    }

    const { accountName } = await this.paymentProvider.resolveAccount(input);

    const existing = await this.payoutAccounts.findOne({ where: { userId: sellerId } });
    const account = existing ?? this.payoutAccounts.create({ userId: sellerId });
    account.bankCode = input.bankCode;
    account.bankName = bank.name;
    account.accountNumber = input.accountNumber;
    account.accountName = accountName;
    account.provider = this.paymentProvider.name;

    const saved = await this.payoutAccounts.save(account);
    return toPayoutAccountResponse(saved);
  }

  async requestPayout(sellerId: string, dto: RequestPayoutDto): Promise<PayoutResponse> {
    const seller = await this.usersService.getById(sellerId);
    if (seller.role === UserRole.STAFF) {
      throw new StaffPayoutNotAllowedError();
    }
    await this.kycService.requireTier(sellerId, KycTier.TIER_1);

    const existing = await this.findByIdempotencyKey(sellerId, dto.idempotencyKey);
    if (existing) {
      return toPayoutResponse(existing);
    }

    const payoutAccount = await this.payoutAccounts.findOne({ where: { userId: sellerId } });
    if (!payoutAccount) {
      throw new PayoutAccountNotConfiguredError();
    }

    const requested = Money.of(dto.amount.amount, dto.amount.currency);

    const { accountName } = await this.paymentProvider.resolveAccount({
      accountNumber: payoutAccount.accountNumber,
      bankCode: payoutAccount.bankCode,
    });
    if (normalizeAccountName(accountName) !== normalizeAccountName(payoutAccount.accountName)) {
      throw new PayoutAccountVerificationMismatchError();
    }

    const reference = randomUUID();
    let payout: Payout;
    try {
      payout = await this.dataSource.transaction(async (manager) => {
        const walletRef = userWalletRef(sellerId, requested.currency);
        const balance = await this.ledgerService.getBalanceForUpdate(
          walletRef,
          requested.currency,
          manager,
        );
        if (balance.amount < requested.amount) {
          throw new InsufficientWalletBalanceError(balance.amount, requested.amount);
        }

        const saved = await manager.save(
          Payout,
          manager.create(Payout, {
            sellerId,
            amount: requested.amount,
            currency: requested.currency,
            bankAccountNumber: payoutAccount.accountNumber,
            bankCode: payoutAccount.bankCode,
            provider: this.paymentProvider.name,
            providerReference: reference,
            idempotencyKey: dto.idempotencyKey,
            status: PayoutStatus.PENDING,
          }),
        );

        await this.ledgerService.postTransaction(
          [
            { accountRef: walletRef, direction: EntryDirection.DEBIT, money: requested },
            {
              accountRef: providerClearingRef(this.paymentProvider.name, requested.currency),
              direction: EntryDirection.CREDIT,
              money: requested,
            },
          ],
          { idempotencyKey: `payout:${saved.id}`, correlationId: saved.id },
          manager,
        );

        return saved;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const raced = await this.findByIdempotencyKey(sellerId, dto.idempotencyKey);
        if (raced) {
          return toPayoutResponse(raced);
        }
      }
      throw error;
    }

    try {
      await this.paymentProvider.initiateTransfer({
        amountKobo: requested.amount,
        currency: requested.currency,
        reference,
        accountNumber: payoutAccount.accountNumber,
        bankCode: payoutAccount.bankCode,
        reason: 'Mezzo seller payout',
      });
    } catch (error) {
      if (error instanceof TransferRejectedError) {
        await this.failPayout(payout);
        throw error;
      }
      this.logger.warn(
        `Payout ${payout.id} transfer outcome unknown; left pending until settled: ${String(error)}`,
      );
    }

    return toPayoutResponse(payout);
  }

  async settleStalePendingPayouts(now: Date = new Date()): Promise<void> {
    const stale = await this.payouts.find({
      where: {
        status: PayoutStatus.PENDING,
        createdAt: LessThan(new Date(now.getTime() - PAYOUT_SETTLEMENT_GRACE_MS)),
      },
      order: { createdAt: 'ASC' },
    });

    for (const payout of stale) {
      try {
        await this.settlePendingPayout(payout);
      } catch (error) {
        this.logger.warn(`Could not settle payout ${payout.id}: ${String(error)}`);
      }
    }
  }

  private async settlePendingPayout(payout: Payout): Promise<void> {
    const status = await this.paymentProvider.getTransferStatus(payout.providerReference);
    if (status === 'success') {
      payout.status = PayoutStatus.CONFIRMED;
      await this.payouts.save(payout);
      return;
    }
    if (status === 'failed' || status === 'not_found') {
      await this.failPayout(payout);
    }
  }

  private findByIdempotencyKey(sellerId: string, idempotencyKey: string): Promise<Payout | null> {
    return this.payouts.findOne({ where: { sellerId, idempotencyKey } });
  }

  async listPayouts(sellerId: string): Promise<PayoutResponse[]> {
    const payouts = await this.payouts.find({
      where: { sellerId },
      order: { createdAt: 'DESC' },
      take: 20,
    });

    return payouts.map(toPayoutResponse);
  }

  async listAllPayouts(status?: PayoutStatus): Promise<Payout[]> {
    return this.payouts.find({ where: status ? { status } : {}, order: { createdAt: 'DESC' } });
  }

  async retryPayout(payoutId: string): Promise<Payout> {
    const payout = await this.payouts.findOne({ where: { id: payoutId } });
    if (!payout || payout.status !== PayoutStatus.FAILED) {
      throw new PayoutNotFailedError();
    }

    const idempotencyKey = `payout-retry:${payout.id}`;
    if (await this.findByIdempotencyKey(payout.sellerId, idempotencyKey)) {
      throw new PayoutAlreadyRetriedError();
    }

    const retried = await this.requestPayout(payout.sellerId, {
      amount: { amount: payout.amount, currency: payout.currency },
      idempotencyKey,
    });

    const newPayout = await this.payouts.findOne({ where: { id: retried.id } });
    if (!newPayout) {
      throw new NotFoundException('Retried payout not found');
    }
    return newPayout;
  }

  async handleTransferWebhook(event: PaymentWebhookEventInput): Promise<void> {
    const payout = await this.payouts.findOne({
      where: { provider: event.provider, providerReference: event.reference },
    });
    if (!payout || payout.status !== PayoutStatus.PENDING) {
      return;
    }

    if (event.succeeded) {
      payout.status = PayoutStatus.CONFIRMED;
      await this.payouts.save(payout);
      return;
    }

    await this.failPayout(payout);
  }

  private async failPayout(payout: Payout): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await this.ledgerService.postTransaction(
        [
          {
            accountRef: providerClearingRef(payout.provider, payout.currency),
            direction: EntryDirection.DEBIT,
            money: Money.of(payout.amount, payout.currency),
          },
          {
            accountRef: userWalletRef(payout.sellerId, payout.currency),
            direction: EntryDirection.CREDIT,
            money: Money.of(payout.amount, payout.currency),
          },
        ],
        { idempotencyKey: `payout-reversal:${payout.id}`, correlationId: payout.id },
        manager,
      );

      payout.status = PayoutStatus.FAILED;
      await manager.save(Payout, payout);
    });
  }
}
