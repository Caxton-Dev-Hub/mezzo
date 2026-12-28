import { DataSource, Repository } from 'typeorm';
import { CashTopupDto, ConfirmCashHandoverDto } from '@mezzo/shared-types';
import { AuditService } from '../../platform/audit/audit.service';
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
import { StaffCashService } from './staff-cash.service';

const STAFF_ID = 'staff-1';
const ADMIN_ID = 'admin-1';
const topupDto: CashTopupDto = {
  customerId: 'customer-1',
  shopId: 'shop-1',
  amount: { amount: 500_000, currency: 'NGN' },
  idempotencyKey: 'key-1',
};
const handoverDto: ConfirmCashHandoverDto = {
  amount: { amount: 300_000, currency: 'NGN' },
  reference: 'Counted in shop',
  idempotencyKey: 'key-2',
};

interface Options {
  limit?: number | null;
  held?: number;
  role?: UserRole;
  status?: UserStatus;
  shopIds?: string[];
  existingTopup?: Partial<CashTopup>;
  existingHandover?: Partial<CashHandover>;
}

function buildHarness(options: Options = {}) {
  const limitAmount = options.limit === undefined ? 2_000_000 : options.limit;
  const limit =
    limitAmount === null
      ? null
      : ({ staffId: STAFF_ID, limitAmount: String(limitAmount), limitCurrency: 'NGN' } as StaffCashLimit);
  const user = {
    id: 'customer-1',
    email: 'customer@example.com',
    role: options.role ?? UserRole.USER,
    status: options.status ?? UserStatus.ACTIVE,
  };
  const rows = new Map<unknown, unknown>([
    [StaffCashLimit, limit],
    [CashTopup, options.existingTopup ?? null],
    [CashHandover, options.existingHandover ?? null],
    [User, user],
  ]);
  const save = jest.fn((_entity: unknown, row: object) =>
    Promise.resolve({ createdAt: new Date('2026-12-28T10:00:00Z'), ...row }),
  );
  const manager = {
    findOne: jest.fn((entity: unknown) => Promise.resolve(rows.get(entity))),
    create: (_entity: unknown, row: object) => row,
    save,
  };
  const postTransaction = jest.fn().mockResolvedValue({ id: 'posting-1' });
  const auditRecord = jest.fn();
  const notifyWalletCredited = jest.fn();
  const find = jest.fn().mockResolvedValue([]);
  const service = new StaffCashService(
    { findOne: jest.fn().mockResolvedValue(limit), find } as unknown as Repository<StaffCashLimit>,
    { find } as unknown as Repository<CashTopup>,
    { find } as unknown as Repository<CashHandover>,
    { find } as unknown as Repository<User>,
    {
      getById: jest.fn().mockResolvedValue(user),
      findEmailsByIds: jest.fn().mockResolvedValue(new Map()),
    } as unknown as UsersService,
    { getStaffShopIds: jest.fn().mockResolvedValue(options.shopIds ?? ['shop-1']) } as unknown as ShopsService,
    {
      postTransaction,
      getBalanceForUpdate: jest.fn().mockResolvedValue({ amount: options.held ?? 0, currency: 'NGN' }),
      getBalanceOrZero: jest.fn().mockResolvedValue({ amount: 400_000, currency: 'NGN' }),
    } as unknown as LedgerService,
    { collect: jest.fn().mockResolvedValue(Money.of(100_000, 'NGN')) } as unknown as OutstandingBalanceHandler,
    { record: auditRecord } as unknown as AuditService,
    { notifyWalletCredited } as unknown as NotificationsService,
    {
      transaction: (work: (m: typeof manager) => Promise<unknown>) => work(manager),
    } as unknown as DataSource,
  );
  return { service, manager, save, postTransaction, auditRecord, notifyWalletCredited };
}

describe('StaffCashService.topUp', () => {
  it('moves the cash onto the staff member, credits the customer and notifies them', async () => {
    const harness = buildHarness();

    const result = await harness.service.topUp(STAFF_ID, topupDto);

    const money = Money.of(500_000, 'NGN');
    expect(harness.postTransaction).toHaveBeenCalledWith(
      [
        { accountRef: staffCashRef(STAFF_ID, 'NGN'), direction: EntryDirection.DEBIT, money },
        { accountRef: userWalletRef('customer-1', 'NGN'), direction: EntryDirection.CREDIT, money },
      ],
      expect.anything(),
      harness.manager,
    );
    expect(result).toMatchObject({
      debtCollected: { amount: 100_000 },
      customerBalance: { amount: 400_000 },
    });
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: STAFF_ID, action: 'staff_cash.topup_recorded' }),
      harness.manager,
    );
    expect(harness.notifyWalletCredited).toHaveBeenCalledWith({
      userId: 'customer-1',
      postingId: 'posting-1',
      credited: { amount: 500_000, currency: 'NGN' },
      debtCollected: { amount: 100_000, currency: 'NGN' },
      balance: { amount: 400_000, currency: 'NGN' },
    });
  });

  it('allows a top-up that lands exactly on the limit', async () => {
    const harness = buildHarness({ limit: 1_000_000, held: 500_000 });

    await expect(harness.service.topUp(STAFF_ID, topupDto)).resolves.toBeDefined();
  });

  it.each([
    ['no limit has been set', { limit: null }],
    ['the limit is zero', { limit: 0 }],
    ['the cash held leaves too little room', { limit: 1_000_000, held: 500_001 }],
    ['the limit was lowered below the cash held', { limit: 100_000, held: 900_000 }],
  ])('refuses when %s', async (_reason, options) => {
    const harness = buildHarness(options);

    await expect(harness.service.topUp(STAFF_ID, topupDto)).rejects.toBeInstanceOf(
      StaffCashLimitExceededError,
    );
    expect(harness.postTransaction).not.toHaveBeenCalled();
    expect(harness.notifyWalletCredited).not.toHaveBeenCalled();
  });

  it.each([
    ['staff', { role: UserRole.STAFF }],
    ['admin', { role: UserRole.ADMIN }],
    ['suspended', { status: UserStatus.SUSPENDED }],
  ])('refuses to credit a %s account', async (_label, options) => {
    const harness = buildHarness(options);

    await expect(harness.service.topUp(STAFF_ID, topupDto)).rejects.toBeInstanceOf(
      CashTopupRecipientNotAllowedError,
    );
    expect(harness.postTransaction).not.toHaveBeenCalled();
  });

  it('refuses a shop the staff member is not assigned to', async () => {
    const harness = buildHarness({ shopIds: ['shop-2'] });

    await expect(harness.service.topUp(STAFF_ID, topupDto)).rejects.toBeInstanceOf(
      CashTopupShopAccessDeniedError,
    );
  });

  describe('repeated submissions', () => {
    const existingTopup = {
      id: 'topup-1',
      customerId: 'customer-1',
      shopId: 'shop-1',
      amount: '500000',
      debtCollectedAmount: '0',
      customerBalanceAmount: '500000',
      currency: 'NGN',
      ledgerPostingId: 'posting-1',
      createdAt: new Date(),
    };

    it('returns the first top-up without crediting again', async () => {
      const harness = buildHarness({ existingTopup });

      await expect(harness.service.topUp(STAFF_ID, topupDto)).resolves.toMatchObject({ id: 'topup-1' });
      expect(harness.postTransaction).not.toHaveBeenCalled();
    });

    it('rejects the same key with a different amount', async () => {
      const harness = buildHarness({ existingTopup: { ...existingTopup, amount: '100000' } });

      await expect(harness.service.topUp(STAFF_ID, topupDto)).rejects.toBeInstanceOf(CashRequestReusedError);
    });
  });
});

describe('StaffCashService.confirmHandover', () => {
  it('moves the cash from the staff member to the treasury', async () => {
    const harness = buildHarness({ held: 500_000 });

    await harness.service.confirmHandover(ADMIN_ID, STAFF_ID, handoverDto);

    const money = Money.of(300_000, 'NGN');
    expect(harness.postTransaction).toHaveBeenCalledWith(
      [
        { accountRef: treasuryRef('NGN'), direction: EntryDirection.DEBIT, money },
        { accountRef: staffCashRef(STAFF_ID, 'NGN'), direction: EntryDirection.CREDIT, money },
      ],
      expect.anything(),
      harness.manager,
    );
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        before: { held: 500_000, currency: 'NGN' },
        after: { held: 200_000, currency: 'NGN' },
      }),
      harness.manager,
    );
  });

  it('refuses more than the staff member holds', async () => {
    const harness = buildHarness({ held: 299_999 });

    await expect(
      harness.service.confirmHandover(ADMIN_ID, STAFF_ID, handoverDto),
    ).rejects.toBeInstanceOf(CashHandoverExceedsHeldError);
  });

  it('counts a repeated confirmation once', async () => {
    const harness = buildHarness({ held: 500_000, existingHandover: { amount: '300000' } });

    await harness.service.confirmHandover(ADMIN_ID, STAFF_ID, handoverDto);

    expect(harness.postTransaction).not.toHaveBeenCalled();
  });
});

describe('StaffCashService.setLimit', () => {
  const dto = { limit: { amount: 1_000_000, currency: 'NGN' as const }, reason: 'New starter' };

  it('audits the old and new limit', async () => {
    const harness = buildHarness({ role: UserRole.STAFF });

    await harness.service.setLimit(ADMIN_ID, STAFF_ID, dto);

    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        reason: 'New starter',
        before: { limit: 2_000_000, currency: 'NGN' },
        after: { limit: 1_000_000, currency: 'NGN' },
      }),
      harness.manager,
    );
  });

  it('only gives a limit to staff, but can zero one for someone who left', async () => {
    const harness = buildHarness({ role: UserRole.USER });

    await expect(harness.service.setLimit(ADMIN_ID, STAFF_ID, dto)).rejects.toBeInstanceOf(NotAStaffMemberError);
    await expect(
      harness.service.setLimit(ADMIN_ID, STAFF_ID, { ...dto, limit: { amount: 0, currency: 'NGN' } }),
    ).resolves.toBeDefined();
  });
});
