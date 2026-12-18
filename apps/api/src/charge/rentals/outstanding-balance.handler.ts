import { Injectable, OnModuleInit } from '@nestjs/common';
import { EntityManager, IsNull } from 'typeorm';
import { OutstandingBalance } from '../database/entities/outstanding-balance.entity';
import { PaymentIntent } from '../../platform/database/entities/payment-intent.entity';
import { LedgerService } from '../../platform/ledger/ledger.service';
import { EntryDirection } from '../../platform/ledger/entities/entry-direction.enum';
import { rentalRevenueRef, userWalletRef } from '../../platform/ledger/account-refs';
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
    const walletRef = userWalletRef(intent.buyerId, intent.currency);
    const debts = await manager.find(OutstandingBalance, {
      where: { userId: intent.buyerId, currency: intent.currency, clearedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });

    for (const debt of debts) {
      const owed = Money.of(Number(debt.amount), intent.currency);
      const wallet = await this.ledgerService.getBalanceForUpdate(
        walletRef,
        intent.currency,
        manager,
      );

      if (wallet.amount < owed.amount) {
        return;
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
    }
  }
}
