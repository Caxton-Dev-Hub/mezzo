import { Injectable, OnModuleInit } from '@nestjs/common';
import { EntityManager, IsNull } from 'typeorm';
import { OutstandingBalance } from '../database/entities/outstanding-balance.entity';
import { PaymentIntent } from '../../platform/database/entities/payment-intent.entity';
import { LedgerService } from '../../platform/ledger/ledger.service';
import { EntryDirection } from '../../platform/ledger/entities/entry-direction.enum';
import { rentalRevenueRef, userWalletRef } from '../../platform/ledger/account-refs';
import { Currency } from '../../platform/common/money/currency';
import { Money } from '../../platform/common/money/money';
import {
  PaymentPurposeHandler,
  PaymentPurposeRegistry,
} from '../../platform/payments/payment-purpose.registry';

@Injectable()
export class OutstandingBalanceHandler implements PaymentPurposeHandler, OnModuleInit {
  readonly purpose = 'WALLET' as const;

  constructor(
    private readonly registry: PaymentPurposeRegistry,
    private readonly ledgerService: LedgerService,
  ) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  async onSettled(intent: PaymentIntent, manager: EntityManager): Promise<void> {
    await this.collect(intent.buyerId, intent.currency, manager);
  }

  async collect(userId: string, currency: Currency, manager: EntityManager): Promise<Money> {
    const walletRef = userWalletRef(userId, currency);
    let collected = Money.zero(currency);
    const debts = await manager.find(OutstandingBalance, {
      where: { userId, currency, clearedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });

    for (const debt of debts) {
      const owed = Money.of(Number(debt.amount), currency);
      const wallet = await this.ledgerService.getBalanceForUpdate(walletRef, currency, manager);

      if (wallet.amount < owed.amount) {
        return collected;
      }

      await this.ledgerService.postTransaction(
        [
          { accountRef: walletRef, direction: EntryDirection.DEBIT, money: owed },
          { accountRef: rentalRevenueRef(), direction: EntryDirection.CREDIT, money: owed },
        ],
        { idempotencyKey: `clear-balance:${debt.id}`, correlationId: debt.id },
        manager,
      );

      debt.clearedAt = new Date();
      await manager.save(OutstandingBalance, debt);
      collected = collected.add(owed);
    }

    return collected;
  }
}
