import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  CashHandoverResponse,
  CashTopupDto,
  CashTopupResponse,
  ConfirmCashHandoverDto,
  SetStaffCashLimitDto,
  StaffCashDetail,
  StaffCashSummary,
} from '@mezzo/shared-types';
import { AuditService } from '../../platform/audit/audit.service';
import { Currency } from '../../platform/common/money/currency';
import { Money } from '../../platform/common/money/money';
import { User } from '../../platform/database/entities/user.entity';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { UserStatus } from '../../platform/identity/users/entities/user-status.enum';
import { UsersService } from '../../platform/identity/users/users.service';
import { staffCashRef, treasuryRef, userWalletRef } from '../../platform/ledger/account-refs';
import { EntryDirection } from '../../platform/ledger/entities/entry-direction.enum';
import { LedgerService } from '../../platform/ledger/ledger.service';
import { NotificationsService } from '../../platform/notifications/notifications.service';
import { CashHandover } from '../database/entities/cash-handover.entity';
import { CashTopup } from '../database/entities/cash-topup.entity';
import { StaffCashLimit } from '../database/entities/staff-cash-limit.entity';
import { OutstandingBalanceHandler } from '../rentals/outstanding-balance.handler';
import { ShopsService } from '../shops/shops.service';
import {
  CashHandoverExceedsHeldError,
  CashRequestReusedError,
  CashTopupRecipientNotAllowedError,
  CashTopupShopAccessDeniedError,
  NotAStaffMemberError,
  StaffCashLimitExceededError,
} from './staff-cash.errors';

const CASH_CURRENCY: Currency = 'NGN';
const HISTORY_LIMIT = 50;

@Injectable()
export class StaffCashService {
  constructor(
    @InjectRepository(StaffCashLimit)
    private readonly limits: Repository<StaffCashLimit>,
    @InjectRepository(CashTopup)
    private readonly topups: Repository<CashTopup>,
    @InjectRepository(CashHandover)
    private readonly handovers: Repository<CashHandover>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly usersService: UsersService,
    private readonly shopsService: ShopsService,
    private readonly ledgerService: LedgerService,
    private readonly outstandingBalances: OutstandingBalanceHandler,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async topUp(staffId: string, dto: CashTopupDto): Promise<CashTopupResponse> {
    const [shopIds, customer] = await Promise.all([
      this.shopsService.getStaffShopIds(staffId),
      this.usersService.getById(dto.customerId),
    ]);
    if (!shopIds.includes(dto.shopId)) {
      throw new CashTopupShopAccessDeniedError();
    }
    if (customer.role !== UserRole.USER || customer.status !== UserStatus.ACTIVE) {
      throw new CashTopupRecipientNotAllowedError();
    }

    const topup = await this.dataSource.transaction((manager) =>
      this.postTopup(staffId, dto, manager),
    );
    const response = this.toTopupResponse(topup, customer.email);

    await this.notificationsService.notifyWalletCredited({
      userId: topup.customerId,
      postingId: topup.ledgerPostingId,
      credited: response.amount,
      debtCollected: response.debtCollected,
      balance: response.customerBalance,
    });

    return response;
  }

  async setLimit(actorId: string, staffId: string, dto: SetStaffCashLimitDto): Promise<StaffCashDetail> {
    await this.dataSource.transaction(async (manager) => {
      const current = await this.lockLimit(staffId, manager);
      const user = await manager.findOne(User, {
        where: { id: staffId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user || (user.role !== UserRole.STAFF && dto.limit.amount > 0)) {
        throw new NotAStaffMemberError();
      }

      await manager.save(
        StaffCashLimit,
        manager.create(StaffCashLimit, {
          ...current,
          staffId,
          limitAmount: dto.limit.amount.toString(),
          limitCurrency: dto.limit.currency,
        }),
      );
      await this.auditService.record(
        {
          actorId,
          action: 'staff_cash.limit_changed',
          entityType: 'user',
          entityId: staffId,
          reason: dto.reason,
          before: { limit: Number(current?.limitAmount ?? 0), currency: CASH_CURRENCY },
          after: { limit: dto.limit.amount, currency: dto.limit.currency },
        },
        manager,
      );
    });

    return this.getDetail(staffId);
  }

  async confirmHandover(
    actorId: string,
    staffId: string,
    dto: ConfirmCashHandoverDto,
  ): Promise<StaffCashDetail> {
    await this.dataSource.transaction((manager) =>
      this.postHandover(actorId, staffId, dto, manager),
    );
    return this.getDetail(staffId);
  }

  async list(): Promise<StaffCashSummary[]> {
    const limits = await this.limits.find();
    const limitByStaff = new Map(limits.map((limit) => [limit.staffId, limit]));
    const staff = await this.users.find({
      where: [{ role: UserRole.STAFF }, { id: In([...limitByStaff.keys()]) }],
      order: { email: 'ASC' },
    });
    return Promise.all(
      staff.map((user) => this.toSummary(user, limitByStaff.get(user.id) ?? null)),
    );
  }

  async getDetail(staffId: string): Promise<StaffCashDetail> {
    const history = { where: { staffId }, order: { createdAt: 'DESC' }, take: HISTORY_LIMIT } as const;
    const [user, limit, topups, handovers] = await Promise.all([
      this.usersService.getById(staffId),
      this.limits.findOne({ where: { staffId } }),
      this.topups.find(history),
      this.handovers.find(history),
    ]);
    const emails = await this.usersService.findEmailsByIds([
      ...new Set([
        ...topups.map((topup) => topup.customerId),
        ...handovers.map((handover) => handover.confirmedById),
      ]),
    ]);

    return {
      ...(await this.toSummary(user, limit)),
      topups: topups.map((topup) =>
        this.toTopupResponse(topup, emails.get(topup.customerId) ?? null),
      ),
      handovers: handovers.map((handover) =>
        this.toHandoverResponse(handover, emails.get(handover.confirmedById) ?? null),
      ),
    };
  }

  private async postTopup(
    staffId: string,
    dto: CashTopupDto,
    manager: EntityManager,
  ): Promise<CashTopup> {
    const limit = await this.lockLimit(staffId, manager);
    if (!limit) {
      throw new StaffCashLimitExceededError(0);
    }

    const existing = await manager.findOne(CashTopup, {
      where: { staffId, idempotencyKey: dto.idempotencyKey },
    });
    if (existing) {
      if (
        existing.customerId !== dto.customerId ||
        existing.shopId !== dto.shopId ||
        Number(existing.amount) !== dto.amount.amount
      ) {
        throw new CashRequestReusedError();
      }
      return existing;
    }

    const cashRef = staffCashRef(staffId, CASH_CURRENCY);
    const walletRef = userWalletRef(dto.customerId, CASH_CURRENCY);
    const held = await this.ledgerService.getBalanceForUpdate(cashRef, CASH_CURRENCY, manager);
    const available = this.availableAmount(limit, held.amount);
    if (dto.amount.amount > available) {
      throw new StaffCashLimitExceededError(available);
    }

    const id = randomUUID();
    const money = Money.of(dto.amount.amount, dto.amount.currency);
    const posting = await this.ledgerService.postTransaction(
      [
        { accountRef: cashRef, direction: EntryDirection.DEBIT, money },
        { accountRef: walletRef, direction: EntryDirection.CREDIT, money },
      ],
      { idempotencyKey: `wallet-topup:cash:${id}`, correlationId: id },
      manager,
    );
    const debtCollected = await this.outstandingBalances.collect(
      dto.customerId,
      CASH_CURRENCY,
      manager,
    );
    const balance = await this.ledgerService.getBalanceOrZero(walletRef, CASH_CURRENCY, manager);

    const topup = await manager.save(
      CashTopup,
      manager.create(CashTopup, {
        id,
        staffId,
        customerId: dto.customerId,
        shopId: dto.shopId,
        amount: money.amount.toString(),
        debtCollectedAmount: debtCollected.amount.toString(),
        customerBalanceAmount: balance.amount.toString(),
        currency: money.currency,
        idempotencyKey: dto.idempotencyKey,
        ledgerPostingId: posting.id,
      }),
    );

    await this.auditService.record(
      {
        actorId: staffId,
        action: 'staff_cash.topup_recorded',
        entityType: 'CashTopup',
        entityId: id,
        after: {
          customerId: dto.customerId,
          shopId: dto.shopId,
          amount: money.amount,
          currency: money.currency,
          debtCollected: debtCollected.amount,
        },
      },
      manager,
    );

    return topup;
  }

  private async postHandover(
    actorId: string,
    staffId: string,
    dto: ConfirmCashHandoverDto,
    manager: EntityManager,
  ): Promise<void> {
    await this.lockLimit(staffId, manager);

    const existing = await manager.findOne(CashHandover, {
      where: { staffId, idempotencyKey: dto.idempotencyKey },
    });
    if (existing) {
      if (Number(existing.amount) !== dto.amount.amount) {
        throw new CashRequestReusedError();
      }
      return;
    }

    const cashRef = staffCashRef(staffId, CASH_CURRENCY);
    const held = await this.ledgerService.getBalanceForUpdate(cashRef, CASH_CURRENCY, manager);
    if (dto.amount.amount > held.amount) {
      throw new CashHandoverExceedsHeldError(held.amount);
    }

    const id = randomUUID();
    const money = Money.of(dto.amount.amount, dto.amount.currency);
    const posting = await this.ledgerService.postTransaction(
      [
        { accountRef: treasuryRef(CASH_CURRENCY), direction: EntryDirection.DEBIT, money },
        { accountRef: cashRef, direction: EntryDirection.CREDIT, money },
      ],
      { idempotencyKey: `cash-handover:${id}`, correlationId: id },
      manager,
    );

    await manager.save(
      CashHandover,
      manager.create(CashHandover, {
        id,
        staffId,
        confirmedById: actorId,
        amount: money.amount.toString(),
        currency: money.currency,
        reference: dto.reference,
        idempotencyKey: dto.idempotencyKey,
        ledgerPostingId: posting.id,
      }),
    );
    await this.auditService.record(
      {
        actorId,
        action: 'staff_cash.handover_confirmed',
        entityType: 'user',
        entityId: staffId,
        reason: dto.reference,
        before: { held: held.amount, currency: money.currency },
        after: { held: held.amount - money.amount, currency: money.currency },
      },
      manager,
    );
  }

  private lockLimit(staffId: string, manager: EntityManager): Promise<StaffCashLimit | null> {
    return manager.findOne(StaffCashLimit, {
      where: { staffId },
      lock: { mode: 'pessimistic_write' },
    });
  }

  private availableAmount(limit: StaffCashLimit | null, heldAmount: number): number {
    return Math.max(0, Number(limit?.limitAmount ?? 0) - heldAmount);
  }

  private async toSummary(user: User, limit: StaffCashLimit | null): Promise<StaffCashSummary> {
    const held = await this.ledgerService.getBalanceOrZero(
      staffCashRef(user.id, CASH_CURRENCY),
      CASH_CURRENCY,
    );
    return {
      staffId: user.id,
      email: user.email,
      held,
      limit: { amount: Number(limit?.limitAmount ?? 0), currency: CASH_CURRENCY },
      available: { amount: this.availableAmount(limit, held.amount), currency: CASH_CURRENCY },
    };
  }

  private toTopupResponse(topup: CashTopup, customerEmail: string | null): CashTopupResponse {
    const currency = topup.currency as Currency;
    return {
      id: topup.id,
      customerEmail,
      amount: { amount: Number(topup.amount), currency },
      debtCollected: { amount: Number(topup.debtCollectedAmount), currency },
      customerBalance: { amount: Number(topup.customerBalanceAmount), currency },
      createdAt: topup.createdAt.toISOString(),
    };
  }

  private toHandoverResponse(
    handover: CashHandover,
    confirmedBy: string | null,
  ): CashHandoverResponse {
    return {
      id: handover.id,
      amount: { amount: Number(handover.amount), currency: handover.currency as Currency },
      reference: handover.reference,
      confirmedBy,
      createdAt: handover.createdAt.toISOString(),
    };
  }
}
