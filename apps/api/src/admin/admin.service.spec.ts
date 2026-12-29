import { ConfigService } from '@nestjs/config';
import { QueryFailedError, Repository } from 'typeorm';
import { InsufficientAdminWalletError, SelfCreditNotAllowedError } from './admin.errors';
import { AdminService } from './admin.service';
import { EscrowService } from '../escrow/escrow/escrow.service';
import { SettlementService } from '../escrow/escrow/settlement.service';
import { PayoutService } from '../platform/payments/payout.service';
import { PaymentsService } from '../platform/payments/payments.service';
import { ProviderFloatService } from '../platform/payments/provider-float.service';
import { WaitlistService } from '../escrow/waitlist/waitlist.service';
import { ChatService } from '../escrow/chat/chat.service';
import { TokenService } from '../platform/identity/auth/token.service';
import { SettingsService } from '../platform/settings/settings.service';
import { DisputeService } from '../escrow/disputes/dispute.service';
import { DisputeState } from '../escrow/disputes/entities/dispute-state.enum';
import { ArbitrationService } from '../escrow/arbitration/arbitration.service';
import { LedgerService, PostingLine } from '../platform/ledger/ledger.service';
import { ReconciliationService } from '../platform/ledger/reconciliation.service';
import { EntryDirection } from '../platform/ledger/entities/entry-direction.enum';
import { Money } from '../platform/common/money/money';
import { KycService } from '../platform/identity/kyc/kyc.service';
import { KycTier } from '../platform/identity/kyc/entities/kyc-tier.enum';
import { KycVerificationStatus } from '../platform/identity/kyc/entities/kyc-verification-status.enum';
import { NotificationsService } from '../platform/notifications/notifications.service';
import { UsersService } from '../platform/identity/users/users.service';
import { AuditService } from '../platform/audit/audit.service';
import { RequestContextService } from '../platform/common/context/request-context';
import { AuthenticatedUser } from '../platform/common/types/authenticated-user';
import { UserRole } from '../platform/identity/users/entities/user-role.enum';
import { UserStatus } from '../platform/identity/users/entities/user-status.enum';
import { CustomersService } from '../charge/customers/customers.service';
import { ShopsService } from '../charge/shops/shops.service';
import { Rental } from '../charge/database/entities/rental.entity';
import { AccessorySale } from '../charge/database/entities/accessory-sale.entity';
import { RentalPricing } from '../charge/database/entities/rental-pricing.entity';
import { Powerbank } from '../charge/database/entities/powerbank.entity';
import { PricingService } from '../charge/rentals/pricing.service';
import { LedgerEntry } from '../platform/database/entities/ledger-entry.entity';
import { LedgerPosting } from '../platform/database/entities/ledger-posting.entity';
import { User } from '../platform/database/entities/user.entity';
import { callArg } from '../../test/support/mock-calls';

const ADMIN_ID = 'admin-1';
const DISPUTE_ID = 'dispute-1';
const admin: AuthenticatedUser = { id: ADMIN_ID, role: UserRole.ADMIN };

interface Harness {
  service: AdminService;
  eraseRecord: jest.Mock;
  providerFloatReport: jest.Mock;
  listByState: jest.Mock;
  getPacket: jest.Mock;
  listForDispute: jest.Mock;
  postTransaction: jest.Mock;
  listEntriesForPosting: jest.Mock;
  listPostingsByCorrelationId: jest.Mock;
  listEntriesByAccountRef: jest.Mock;
  reconcile: jest.Mock;
  setVerificationEnabled: jest.Mock;
  listVerifications: jest.Mock;
  overrideTier: jest.Mock;
  listDocuments: jest.Mock;
  approveVerification: jest.Mock;
  rejectVerification: jest.Mock;
  findAll: jest.Mock;
  search: jest.Mock;
  getById: jest.Mock;
  updateStatus: jest.Mock;
  updateRole: jest.Mock;
  auditRecord: jest.Mock;
  auditList: jest.Mock;
  waitlistFindAll: jest.Mock;
  revokeAllForUser: jest.Mock;
  cutOffAccessTokens: jest.Mock;
  usersRepository: Repository<User>;
  usersSave: jest.Mock;
  pricing: { getActivePricing: jest.Mock; clearCache: jest.Mock };
  pricingRepository: { find: jest.Mock; create: jest.Mock; save: jest.Mock };
  ledgerEntriesQuery: jest.Mock;
  findUserById: jest.Mock;
  findPosting: jest.Mock;
  findPostingInTransaction: jest.Mock;
  getBalanceForUpdate: jest.Mock;
  notifyWalletCredited: jest.Mock;
}

function buildHarness(
  options: {
    disputes?: unknown[];
    records?: unknown[];
    postings?: unknown[];
  } = {},
): Harness {
  const listByState = jest.fn().mockResolvedValue(options.disputes ?? []);
  const getPacket = jest.fn().mockResolvedValue({ dispute: { id: DISPUTE_ID } });
  const disputeService = { listByState, getPacket } as unknown as DisputeService;

  const listForDispute = jest.fn().mockResolvedValue(options.records ?? []);
  const arbitrationService = { listForDispute } as unknown as ArbitrationService;

  const postTransaction = jest.fn().mockResolvedValue({ id: 'posting-1' });
  const listEntriesForPosting = jest.fn().mockResolvedValue([]);
  const listPostingsByCorrelationId = jest.fn().mockResolvedValue(options.postings ?? []);
  const listEntriesByAccountRef = jest.fn().mockResolvedValue([]);
  const getBalanceForUpdate = jest.fn().mockResolvedValue({ amount: 5_000, currency: 'NGN' });
  const ledgerService = {
    getBalanceForUpdate,
    postTransaction,
    listEntriesForPosting,
    listPostingsByCorrelationId,
    listEntriesByAccountRef,
    getBalance: jest.fn().mockResolvedValue({ amount: 5_000, currency: 'NGN' }),
  } as unknown as LedgerService;

  const reconcile = jest.fn().mockResolvedValue({
    globalBalanced: true,
    totalDebits: 0,
    totalCredits: 0,
    driftedAccountRefs: [],
  });
  const reconciliationService = { reconcile } as unknown as ReconciliationService;

  const listVerifications = jest.fn().mockResolvedValue([]);
  const overrideTier = jest
    .fn()
    .mockResolvedValue({ before: KycTier.TIER_0, after: KycTier.TIER_2 });
  const listDocuments = jest.fn().mockResolvedValue([]);
  const approveVerification = jest.fn().mockResolvedValue({
    id: 'verification-1',
    userId: 'user-1',
    status: 'APPROVED',
    requestedTier: KycTier.TIER_2,
    provider: 'manual',
    providerReference: 'manual-submission:ref-1',
    createdAt: new Date(),
  });
  const rejectVerification = jest.fn().mockResolvedValue({
    id: 'verification-1',
    userId: 'user-1',
    status: 'REJECTED',
    requestedTier: KycTier.TIER_2,
    provider: 'manual',
    providerReference: 'manual-submission:ref-1',
    createdAt: new Date(),
  });
  const kycService = {
    listVerifications,
    overrideTier,
    listDocuments,
    approveVerification,
    rejectVerification,
  } as unknown as KycService;

  const findAll = jest.fn().mockResolvedValue([]);
  const search = jest.fn().mockResolvedValue({ items: [], total: 0 });
  const getById = jest.fn().mockResolvedValue({ id: 'user-1', nickname: 'old-nickname' });
  const updateStatus = jest
    .fn()
    .mockResolvedValue({ before: UserStatus.ACTIVE, after: UserStatus.SUSPENDED });
  const updateRole = jest.fn().mockResolvedValue({ before: 'USER', after: 'STAFF' });
  const findUserById = jest.fn().mockResolvedValue({ id: 'user-1' });
  const usersService = { findById: findUserById, findAll, search, getById, updateStatus, updateRole } as unknown as UsersService;

  const auditRecord = jest.fn().mockResolvedValue(undefined);
  const auditList = jest.fn().mockResolvedValue([]);
  const auditService = { record: auditRecord, list: auditList } as unknown as AuditService;

  const requestContext = {
    correlationId: jest.fn().mockReturnValue('corr-1'),
  } as unknown as RequestContextService;

  const listAllEscrows = jest.fn().mockResolvedValue([]);
  const escrowService = { listAll: listAllEscrows } as unknown as EscrowService;

  const settlementService = {} as unknown as SettlementService;

  const listAllPayouts = jest.fn().mockResolvedValue([]);
  const payoutService = { listAllPayouts } as unknown as PayoutService;

  const listAllIntents = jest.fn().mockResolvedValue([]);
  const paymentsService = { listAllIntents } as unknown as PaymentsService;

  const providerFloatReport = jest.fn().mockResolvedValue([]);
  const providerFloatService = { report: providerFloatReport } as unknown as ProviderFloatService;

  const waitlistFindAll = jest.fn().mockResolvedValue({ items: [], total: 0 });
  const waitlistService = { findAll: waitlistFindAll } as unknown as WaitlistService;

  const chatService = {} as unknown as ChatService;

  const revokeAllForUser = jest.fn().mockResolvedValue(undefined);
  const cutOffAccessTokens = jest.fn().mockResolvedValue(undefined);
  const tokenService = { revokeAllForUser, cutOffAccessTokens } as unknown as TokenService;

  const setVerificationEnabled = jest
    .fn()
    .mockResolvedValue({ before: true, after: false });
  const getPlatformSettings = jest
    .fn()
    .mockResolvedValue({ verificationEnabled: false, updatedAt: new Date(), updatedById: ADMIN_ID });
  const settingsService = {
    setVerificationEnabled,
    getPlatformSettings,
  } as unknown as SettingsService;

  const riskConfig: Record<string, number> = {
    ADMIN_RISK_UNSHIPPED_HOURS: 48,
    ESCROW_INVITE_EXPIRY_HOURS: 72,
    DISPUTE_EVIDENCE_WINDOW_HOURS: 72,
    ADMIN_RISK_STALE_PAYOUT_HOURS: 24,
    ADMIN_RISK_STALE_INTENT_HOURS: 6,
    ADMIN_RISK_UNSETTLED_HOURS: 1,
  };
  const configService = {
    getOrThrow: <T>(key: string): T => riskConfig[key] as T,
  } as unknown as ConfigService;

  const eraseRecord = jest.fn();
  const notifyWalletCredited = jest.fn().mockResolvedValue(undefined);
  const shopsService = {
    listVerificationSubmissions: jest.fn().mockResolvedValue([]),
    getVerification: jest.fn(),
    approveVerification: jest.fn(),
    rejectVerification: jest.fn(),
  } as unknown as ShopsService;

  const rentals = {
    find: jest.fn().mockResolvedValue([]),
    createQueryBuilder: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
    }),
  } as unknown as Repository<Rental>;

  const accessorySales = {
    createQueryBuilder: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
    }),
  } as unknown as Repository<AccessorySale>;

  const ledgerEntriesQuery = jest.fn().mockReturnValue({
      innerJoin: jest.fn().mockReturnThis(),
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ total: '0' }),
      getRawMany: jest.fn().mockResolvedValue([]),
  });
  const ledgerEntries = { createQueryBuilder: ledgerEntriesQuery } as unknown as Repository<LedgerEntry>;

  const findPosting = jest.fn().mockResolvedValue(null);
  const findPostingInTransaction = jest.fn().mockResolvedValue(null);
  const ledgerPostings = {
    count: jest.fn().mockResolvedValue(0),
    findOne: findPosting,
    manager: { transaction: (work: (manager: unknown) => unknown) => work({ findOne: findPostingInTransaction }) },
  } as unknown as Repository<LedgerPosting>;

  const powerbanks = {
    count: jest.fn().mockResolvedValue(0),
  } as unknown as Repository<Powerbank>;

  const usersSave = jest.fn((user: unknown) => Promise.resolve(user));
  const users = {
    count: jest.fn().mockResolvedValue(0),
    save: usersSave,
  } as unknown as Repository<User>;

  const pricingService = {
    getActivePricing: jest.fn(),
    clearCache: jest.fn(),
  };

  const pricingRepository = {
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((entity: unknown) => entity),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
  };

  const service = new AdminService(
    disputeService,
    arbitrationService,
    ledgerService,
    reconciliationService,
    kycService,
    usersService,
    auditService,
    requestContext,
    escrowService,
    settlementService,
    payoutService,
    paymentsService,
    providerFloatService,
    settingsService,
    configService,
    waitlistService,
    chatService,
    tokenService,
    shopsService,
    pricingService as unknown as PricingService,
    { eraseRecord } as unknown as CustomersService,
    { notifyWalletCredited } as unknown as NotificationsService,
    rentals,
    pricingRepository as unknown as Repository<RentalPricing>,
    accessorySales,
    ledgerEntries,
    ledgerPostings,
    powerbanks,
    users,
  );

  return {
    service,
    eraseRecord,
    notifyWalletCredited,
    providerFloatReport,
    listByState,
    getPacket,
    listForDispute,
    postTransaction,
    listEntriesForPosting,
    listPostingsByCorrelationId,
    listEntriesByAccountRef,
    reconcile,
    listVerifications,
    overrideTier,
    listDocuments,
    approveVerification,
    rejectVerification,
    findAll,
    search,
    getById,
    updateStatus,
    updateRole,
    auditRecord,
    auditList,
    setVerificationEnabled,
    waitlistFindAll,
    revokeAllForUser,
    cutOffAccessTokens,
    usersRepository: users,
    usersSave,
    pricing: pricingService,
    pricingRepository,
    ledgerEntriesQuery,
    findUserById,
    findPosting,
    findPostingInTransaction,
    getBalanceForUpdate,
  };
}

describe('AdminService.setVerificationEnabled', () => {
  it('records who turned verification off and why', async () => {
    const harness = buildHarness();

    await harness.service.setVerificationEnabled(ADMIN_ID, {
      enabled: false,
      reason: 'Provider integration not live yet',
    });

    expect(harness.setVerificationEnabled).toHaveBeenCalledWith(ADMIN_ID, false);
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'VERIFICATION_AVAILABILITY_CHANGED',
        entityType: 'platform_flag',
        reason: 'Provider integration not live yet',
        before: { verificationEnabled: true },
        after: { verificationEnabled: false },
      }),
    );
  });
});

describe('AdminService.listDisputes', () => {
  it('passes the state filter straight through', async () => {
    const harness = buildHarness();

    await harness.service.listDisputes(DisputeState.UNDER_REVIEW);

    expect(harness.listByState).toHaveBeenCalledWith(DisputeState.UNDER_REVIEW);
  });

  it('attaches the latest arbitration recommendation to each dispute', async () => {
    const harness = buildHarness({
      disputes: [{ id: DISPUTE_ID, escrowId: 'escrow-1', state: DisputeState.UNDER_REVIEW }],
      records: [{ id: 'record-newest' }, { id: 'record-older' }],
    });

    const summaries = await harness.service.listDisputes();

    expect(harness.listForDispute).toHaveBeenCalledWith(DISPUTE_ID);
    expect(summaries).toHaveLength(1);
  });

  it('copes with a dispute that has no recommendation yet', async () => {
    const harness = buildHarness({
      disputes: [{ id: DISPUTE_ID, escrowId: 'escrow-1', state: DisputeState.EVIDENCE }],
      records: [],
    });

    await expect(harness.service.listDisputes()).resolves.toHaveLength(1);
  });
});

describe('AdminService.getDisputePacket', () => {
  it('returns the packet together with every recommendation on record', async () => {
    const harness = buildHarness({ records: [] });

    const result = await harness.service.getDisputePacket(DISPUTE_ID, admin);

    expect(harness.getPacket).toHaveBeenCalledWith(DISPUTE_ID, admin);
    expect(result.arbitrationRecords).toEqual([]);
  });
});

describe('AdminService.postAdjustment', () => {
  const dto = {
    debitAccountRef: 'platform:fee-revenue',
    creditAccountRef: 'user:user-1:wallet',
    amount: 5_000,
    currency: 'NGN' as const,
    reason: 'Goodwill credit after a support case',
    idempotencyKey: '3f0d1d7e-6f0f-4a5b-9d0c-2f6a3c1b7e10',
  };

  it('posts a balanced two-sided adjustment', async () => {
    const harness = buildHarness();

    await harness.service.postAdjustment(ADMIN_ID, dto);

    const lines = callArg<PostingLine[]>(harness.postTransaction, 0, 0);
    expect(lines).toEqual([
      expect.objectContaining({
        accountRef: 'platform:fee-revenue',
        direction: EntryDirection.DEBIT,
        money: expect.objectContaining({ amount: 5_000, currency: 'NGN' }) as Money,
      }),
      expect.objectContaining({
        accountRef: 'user:user-1:wallet',
        direction: EntryDirection.CREDIT,
        money: expect.objectContaining({ amount: 5_000, currency: 'NGN' }) as Money,
      }),
    ]);
  });

  it('records who made the adjustment and why', async () => {
    const harness = buildHarness();

    await harness.service.postAdjustment(ADMIN_ID, dto);

    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'LEDGER_ADJUSTMENT_POSTED',
        entityType: 'ledger_posting',
        entityId: 'posting-1',
        reason: dto.reason,
        correlationId: 'corr-1',
      }),
      expect.anything(),
    );
  });

  it.each(['NGN', 'USD'])('refuses to credit the %s wallet of the admin posting it', async (currency) => {
    const harness = buildHarness();

    await expect(
      harness.service.postAdjustment(ADMIN_ID, {
        ...dto,
        creditAccountRef: `user:${ADMIN_ID}:wallet:${currency}`,
      }),
    ).rejects.toThrow(SelfCreditNotAllowedError);

    expect(harness.postTransaction).not.toHaveBeenCalled();
  });

  it('scopes the idempotency key to the actor and the exact amounts', async () => {
    const harness = buildHarness();

    await harness.service.postAdjustment(ADMIN_ID, dto);

    const key = callArg<{ idempotencyKey: string }>(harness.postTransaction, 0, 1).idempotencyKey;
    expect(key).toContain(`admin-adjustment:${ADMIN_ID}`);
    expect(key).toContain('platform:fee-revenue');
    expect(key).toContain('5000');
    expect(key).toContain(dto.idempotencyKey);
  });

  it('does not post or audit a repeated submission again', async () => {
    const harness = buildHarness();
    harness.findPosting.mockResolvedValue({ id: 'posting-1' });

    await harness.service.postAdjustment(ADMIN_ID, dto);

    expect(harness.postTransaction).not.toHaveBeenCalled();
    expect(harness.auditRecord).not.toHaveBeenCalled();
  });
});

describe('AdminService.creditUserAccount', () => {
  const dto = {
    amount: 5_000,
    reason: 'Refund for a faulty powerbank',
    idempotencyKey: '8f5c4ac7-5a0e-4f0e-a7b1-0f6f6a3f6f11',
  };

  it('moves the money from the admin wallet once and audits it', async () => {
    const harness = buildHarness();

    const result = await harness.service.creditUserAccount(ADMIN_ID, 'user-1', dto);

    expect(callArg<PostingLine[]>(harness.postTransaction, 0, 0)).toEqual([
      expect.objectContaining({ direction: EntryDirection.DEBIT, accountRef: 'user:admin-1:wallet:NGN' }),
      expect.objectContaining({ direction: EntryDirection.CREDIT, accountRef: 'user:user-1:wallet:NGN' }),
    ]);
    expect(harness.auditRecord).toHaveBeenCalledTimes(1);
    expect(result.transactionId).toBe('posting-1');
  });

  it('also records a staff credit as a debt to the admin', async () => {
    const harness = buildHarness();
    harness.findUserById.mockResolvedValue({ id: 'staff-1', role: UserRole.STAFF });

    await harness.service.creditUserAccount(ADMIN_ID, 'staff-1', dto);

    expect(callArg<PostingLine[]>(harness.postTransaction, 0, 0)).toEqual([
      expect.objectContaining({ direction: EntryDirection.DEBIT, accountRef: 'user:admin-1:wallet:NGN' }),
      expect.objectContaining({ direction: EntryDirection.CREDIT, accountRef: 'user:staff-1:wallet:NGN' }),
      expect.objectContaining({ direction: EntryDirection.DEBIT, accountRef: 'staff:staff-1:advance:NGN' }),
      expect.objectContaining({ direction: EntryDirection.CREDIT, accountRef: 'staff:staff-1:admin_claim:NGN' }),
    ]);
  });

  it('refuses a credit the admin wallet cannot cover', async () => {
    const harness = buildHarness();
    harness.getBalanceForUpdate.mockResolvedValue({ amount: 4_999, currency: 'NGN' });

    await expect(harness.service.creditUserAccount(ADMIN_ID, 'user-1', dto)).rejects.toBeInstanceOf(
      InsufficientAdminWalletError,
    );
    expect(harness.postTransaction).not.toHaveBeenCalled();
    expect(harness.notifyWalletCredited).not.toHaveBeenCalled();
  });

  it('returns the first credit when its copy emptied the wallet while this one waited', async () => {
    const harness = buildHarness();
    harness.getBalanceForUpdate.mockResolvedValue({ amount: 0, currency: 'NGN' });
    harness.findPostingInTransaction.mockResolvedValue({ id: 'posting-winner' });

    const result = await harness.service.creditUserAccount(ADMIN_ID, 'user-1', dto);

    expect(result.transactionId).toBe('posting-winner');
    expect(harness.postTransaction).not.toHaveBeenCalled();
  });

  it('refuses to credit the admin giving it', async () => {
    const harness = buildHarness();

    await expect(harness.service.creditUserAccount(ADMIN_ID, ADMIN_ID, dto)).rejects.toBeInstanceOf(
      SelfCreditNotAllowedError,
    );
  });

  it('returns the first credit when the same submission arrives again', async () => {
    const harness = buildHarness();
    harness.findPosting.mockResolvedValue({ id: 'posting-original' });

    const result = await harness.service.creditUserAccount(ADMIN_ID, 'user-1', dto);

    expect(result.transactionId).toBe('posting-original');
    expect(harness.postTransaction).not.toHaveBeenCalled();
    expect(harness.auditRecord).not.toHaveBeenCalled();
  });

  it('returns the winning credit when two copies race', async () => {
    const harness = buildHarness();
    harness.findPosting.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'posting-winner' });
    harness.postTransaction.mockRejectedValue(
      new QueryFailedError('INSERT', [], Object.assign(new Error('duplicate key'), { code: '23505' })),
    );

    const result = await harness.service.creditUserAccount(ADMIN_ID, 'user-1', dto);

    expect(result.transactionId).toBe('posting-winner');
    expect(harness.auditRecord).not.toHaveBeenCalled();
  });

  it('tells the user the amount credited and their new balance', async () => {
    const harness = buildHarness();

    await harness.service.creditUserAccount(ADMIN_ID, 'user-1', dto);

    expect(harness.notifyWalletCredited).toHaveBeenCalledWith({
      userId: 'user-1',
      postingId: 'posting-1',
      credited: { amount: dto.amount, currency: 'NGN' },
      debtCollected: { amount: 0, currency: 'NGN' },
      balance: { amount: 5_000, currency: 'NGN' },
    });
  });

  it('refuses to credit a user who does not exist', async () => {
    const harness = buildHarness();
    harness.findUserById.mockResolvedValue(null);

    await expect(harness.service.creditUserAccount(ADMIN_ID, 'ghost', dto)).rejects.toThrow('User not found');
    expect(harness.postTransaction).not.toHaveBeenCalled();
  });
});

describe('AdminService.overrideKycTier', () => {
  it('returns both sides of the tier change', async () => {
    const harness = buildHarness();

    const result = await harness.service.overrideKycTier(ADMIN_ID, 'user-1', {
      tier: KycTier.TIER_2,
      reason: 'Verified documents by hand',
    });

    expect(result).toEqual({ before: KycTier.TIER_0, after: KycTier.TIER_2 });
    expect(harness.overrideTier).toHaveBeenCalledWith('user-1', KycTier.TIER_2);
  });

  it('records the override with both tiers for the audit trail', async () => {
    const harness = buildHarness();

    await harness.service.overrideKycTier(ADMIN_ID, 'user-1', {
      tier: KycTier.TIER_2,
      reason: 'Verified documents by hand',
    });

    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'KYC_TIER_OVERRIDE',
        entityType: 'user',
        entityId: 'user-1',
        before: { tier: KycTier.TIER_0 },
        after: { tier: KycTier.TIER_2 },
      }),
    );
  });
});

describe('AdminService.approveKycVerification', () => {
  it('approves the verification and records the audit trail', async () => {
    const harness = buildHarness();

    const result = await harness.service.approveKycVerification(ADMIN_ID, 'verification-1', {
      reason: 'Documents check out',
    });

    expect(harness.approveVerification).toHaveBeenCalledWith('verification-1');
    expect(result.status).toBe('APPROVED');
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'KYC_VERIFICATION_APPROVED',
        entityType: 'kyc_verification',
        entityId: 'verification-1',
        reason: 'Documents check out',
        before: { status: 'PENDING' },
        after: { status: 'APPROVED' },
      }),
    );
  });
});

describe('AdminService.rejectKycVerification', () => {
  it('rejects the verification and records the audit trail', async () => {
    const harness = buildHarness();

    const result = await harness.service.rejectKycVerification(ADMIN_ID, 'verification-1', {
      reason: 'Photo is illegible',
    });

    expect(harness.rejectVerification).toHaveBeenCalledWith('verification-1');
    expect(result.status).toBe('REJECTED');
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'KYC_VERIFICATION_REJECTED',
        entityType: 'kyc_verification',
        entityId: 'verification-1',
        reason: 'Photo is illegible',
        before: { status: 'PENDING' },
        after: { status: 'REJECTED' },
      }),
    );
  });
});

describe('AdminService ledger and kyc queries', () => {
  it('hydrates the entries of every posting for a correlation id', async () => {
    const harness = buildHarness({ postings: [{ id: 'posting-1' }, { id: 'posting-2' }] });

    await harness.service.listPostingsByCorrelationId('corr-1');

    expect(harness.listEntriesForPosting).toHaveBeenCalledWith('posting-1');
    expect(harness.listEntriesForPosting).toHaveBeenCalledWith('posting-2');
  });

  it('passes the account ref and limit through to the ledger', async () => {
    const harness = buildHarness();

    await harness.service.listEntriesByAccountRef('user:user-1:wallet', 10);

    expect(harness.listEntriesByAccountRef).toHaveBeenCalledWith('user:user-1:wallet', 10);
  });

  it('reports the live reconciliation status', async () => {
    const harness = buildHarness();

    const report = await harness.service.getReconciliationStatus();

    expect(report.globalBalanced).toBe(true);
    expect(harness.reconcile).toHaveBeenCalledTimes(1);
  });

  it('filters the kyc queue by status when one is given', async () => {
    const harness = buildHarness();

    await harness.service.listKycQueue(KycVerificationStatus.PENDING);

    expect(harness.listVerifications).toHaveBeenCalledWith(KycVerificationStatus.PENDING);
  });

  it('narrows the audit log to one entity', async () => {
    const harness = buildHarness();

    await harness.service.listAuditEvents('dispute', DISPUTE_ID);

    expect(harness.auditList).toHaveBeenCalledWith({
      entityType: 'dispute',
      entityId: DISPUTE_ID,
    });
  });

  it('lists every user for the admin console', async () => {
    const harness = buildHarness();

    await harness.service.listUsers({ page: 1, pageSize: 20 });

    expect(harness.search).toHaveBeenCalledTimes(1);
  });
});

describe('AdminService.updateUserRole', () => {
  it('cuts off access tokens carrying the old role so the next refresh picks up the new one', async () => {
    const harness = buildHarness();

    await harness.service.updateUserRole(ADMIN_ID, 'user-1', { role: 'STAFF', reason: 'Hired' });

    expect(harness.updateRole).toHaveBeenCalledWith('user-1', 'STAFF');
    expect(harness.cutOffAccessTokens).toHaveBeenCalledWith('user-1');
    expect(harness.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('leaves sessions alone when the role does not actually change', async () => {
    const harness = buildHarness();
    harness.updateRole.mockResolvedValue({ before: 'STAFF', after: 'STAFF' });

    await harness.service.updateUserRole(ADMIN_ID, 'user-1', { role: 'STAFF', reason: 'No-op' });

    expect(harness.cutOffAccessTokens).not.toHaveBeenCalled();
  });
});

describe('AdminService.updateUserStatus', () => {
  it('revokes active sessions when suspending a user', async () => {
    const harness = buildHarness();

    await harness.service.updateUserStatus(ADMIN_ID, 'user-1', {
      status: UserStatus.SUSPENDED,
      reason: 'Fraud report',
    });

    expect(harness.updateStatus).toHaveBeenCalledWith('user-1', UserStatus.SUSPENDED);
    expect(harness.revokeAllForUser).toHaveBeenCalledWith('user-1');
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_STATUS_CHANGED', reason: 'Fraud report' }),
    );
  });

  it('does not revoke sessions when reactivating a user', async () => {
    const harness = buildHarness();
    harness.updateStatus.mockResolvedValue({ before: UserStatus.SUSPENDED, after: UserStatus.ACTIVE });

    await harness.service.updateUserStatus(ADMIN_ID, 'user-1', {
      status: UserStatus.ACTIVE,
      reason: 'Appeal approved',
    });

    expect(harness.revokeAllForUser).not.toHaveBeenCalled();
  });
});

describe('AdminService.verifyUserEmail', () => {
  it('sets emailVerifiedAt to current timestamp', async () => {
    const getById = jest.fn().mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      emailVerifiedAt: null,
      isPremium: false,
    });
    const updateEmailVerifiedAt = jest.fn().mockResolvedValue(undefined);

    const harness = buildHarness();
    const usersService = {
      getById,
      updateEmailVerifiedAt,
    } as unknown as UsersService;
    Object.defineProperty(harness.service, 'usersService', {
      value: usersService,
      writable: false,
    });

    const result = await harness.service.verifyUserEmail(ADMIN_ID, 'user-1');

    expect(getById).toHaveBeenCalledWith('user-1');
    expect(updateEmailVerifiedAt).toHaveBeenCalledWith('user-1', expect.any(Date));
    expect(result.emailVerifiedAt).toBeInstanceOf(Date);
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'USER_EMAIL_VERIFIED',
        entityType: 'user',
        entityId: 'user-1',
        before: { emailVerifiedAt: null },
        after: { emailVerifiedAt: expect.any(Date) as Date },
      }),
    );
  });
});

describe('AdminService.toggleUserPremium', () => {
  it('changes isPremium and creates audit event', async () => {
    const getById = jest.fn().mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      isPremium: false,
    });
    const updatePremiumStatus = jest.fn().mockResolvedValue(undefined);

    const harness = buildHarness();
    const usersService = {
      getById,
      updatePremiumStatus,
    } as unknown as UsersService;
    Object.defineProperty(harness.service, 'usersService', {
      value: usersService,
      writable: false,
    });

    const result = await harness.service.toggleUserPremium(ADMIN_ID, 'user-1', true);

    expect(getById).toHaveBeenCalledWith('user-1');
    expect(updatePremiumStatus).toHaveBeenCalledWith('user-1', true);
    expect(result.isPremium).toBe(true);
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'USER_PREMIUM_TOGGLED',
        entityType: 'user',
        entityId: 'user-1',
        before: { isPremium: false },
        after: { isPremium: true },
      }),
    );
  });
});

describe('AdminService.deleteUser', () => {
  it('sets status to SUSPENDED and creates audit event', async () => {
    const getById = jest.fn().mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      status: UserStatus.ACTIVE,
    });

    const harness = buildHarness();
    const usersService = {
      getById,
      updateStatus: harness.updateStatus,
    } as unknown as UsersService;
    Object.defineProperty(harness.service, 'usersService', {
      value: usersService,
      writable: false,
    });

    const result = await harness.service.deleteUser(ADMIN_ID, 'user-1', 'Terms violation');

    expect(getById).toHaveBeenCalledWith('user-1');
    expect(harness.updateStatus).toHaveBeenCalledWith('user-1', UserStatus.SUSPENDED);
    expect(harness.revokeAllForUser).toHaveBeenCalledWith('user-1');
    expect(harness.eraseRecord).toHaveBeenCalledWith('user-1');
    expect(result.status).toBe(UserStatus.SUSPENDED);
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'USER_DELETED',
        entityType: 'user',
        entityId: 'user-1',
        reason: 'Terms violation',
        before: { status: UserStatus.ACTIVE },
        after: { status: UserStatus.SUSPENDED },
      }),
    );
  });

  it('uses default reason when none provided', async () => {
    const getById = jest.fn().mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      status: UserStatus.ACTIVE,
    });

    const harness = buildHarness();
    const usersService = {
      getById,
      updateStatus: harness.updateStatus,
    } as unknown as UsersService;
    Object.defineProperty(harness.service, 'usersService', {
      value: usersService,
      writable: false,
    });

    await harness.service.deleteUser(ADMIN_ID, 'user-1');

    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'No reason provided',
      }),
    );
  });
});

describe('AdminService.getProviderFloat', () => {
  it('hands back a row per provider so an admin sees both balances at once', async () => {
    const harness = buildHarness();
    const report = [
      {
        provider: 'paystack' as const,
        status: 'BALANCED' as const,
        clearing: { amount: 4_230_000, currency: 'NGN' as const },
        live: { amount: 4_230_000, currency: 'NGN' as const },
        drift: { amount: 0, currency: 'NGN' as const },
      },
      {
        provider: 'flutterwave' as const,
        status: 'SHORTFALL' as const,
        clearing: { amount: 915_000, currency: 'NGN' as const },
        live: { amount: 910_000, currency: 'NGN' as const },
        drift: { amount: 5_000, currency: 'NGN' as const },
      },
    ];
    harness.providerFloatReport.mockResolvedValue(report);

    await expect(harness.service.getProviderFloat()).resolves.toEqual(report);
  });
});

describe('AdminService.updatePricing', () => {
  it('saves new pricing and records audit with before/after values', async () => {
    const harness = buildHarness();
    const mockCurrentPricing = {
      id: 'pricing-1',
      baseRateAmount: '60000',
      baseRateCurrency: 'NGN',
      hourlyOverageAmount: '2500',
      maxOverageAmount: '60000',
      rentalDurationMs: '86400000',
      effectiveFrom: new Date('2024-01-01T00:00:00Z'),
      createdBy: 'system',
      createdAt: new Date('2024-01-01T00:00:00Z'),
    };

    const pricingService = harness.pricing;
    pricingService.getActivePricing.mockResolvedValue(mockCurrentPricing);

    const dto = {
      base_rate_amount: 70000,
      hourly_overage_amount: 3000,
      max_overage_amount: 70000,
      rental_duration_ms: 86400000,
      effective_from: new Date(Date.now() + 120_000).toISOString(),
      reason: 'Price increase for inflation',
    };

    await harness.service.updatePricing(ADMIN_ID, dto);

    const pricingRepository = harness.pricingRepository;
    expect(pricingRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        baseRateAmount: '70000',
        hourlyOverageAmount: '3000',
        maxOverageAmount: '70000',
        rentalDurationMs: '86400000',
        createdBy: ADMIN_ID,
      }),
    );
    expect(pricingRepository.save).toHaveBeenCalled();

    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'RENTAL_PRICING_UPDATED',
        entityType: 'rental_pricing',
        reason: 'Price increase for inflation',
        before: {
          base_rate_amount: 60000,
          hourly_overage_amount: 2500,
          max_overage_amount: 60000,
          rental_duration_ms: 86400000,
        },
        after: expect.objectContaining({
          base_rate_amount: 70000,
          hourly_overage_amount: 3000,
          max_overage_amount: 70000,
          rental_duration_ms: 86400000,
        }) as unknown,
      }),
    );

    expect(pricingService.clearCache).not.toHaveBeenCalled();
  });

  it('clears cache when effectiveFrom is in the past or now', async () => {
    const harness = buildHarness();
    const mockCurrentPricing = {
      id: 'pricing-1',
      baseRateAmount: '60000',
      baseRateCurrency: 'NGN',
      hourlyOverageAmount: '2500',
      maxOverageAmount: '60000',
      rentalDurationMs: '86400000',
      effectiveFrom: new Date('2024-01-01T00:00:00Z'),
      createdBy: 'system',
      createdAt: new Date('2024-01-01T00:00:00Z'),
    };

    const pricingService = harness.pricing;
    pricingService.getActivePricing.mockResolvedValue(mockCurrentPricing);

    const dto = {
      base_rate_amount: 70000,
      hourly_overage_amount: 3000,
      max_overage_amount: 70000,
      rental_duration_ms: 86400000,
      effective_from: new Date(Date.now() - 1000).toISOString(),
      reason: 'Immediate price change',
    };

    await harness.service.updatePricing(ADMIN_ID, dto);

    expect(pricingService.clearCache).toHaveBeenCalled();
  });

  it('sets audit before-state to null when current pricing is fallback', async () => {
    const harness = buildHarness();
    const mockFallbackPricing = {
      id: '00000000-0000-0000-0000-000000000000',
      baseRateAmount: '60000',
      baseRateCurrency: 'NGN',
      hourlyOverageAmount: '2500',
      maxOverageAmount: '60000',
      rentalDurationMs: '86400000',
      effectiveFrom: new Date('2024-01-01T00:00:00Z'),
      createdBy: '00000000-0000-0000-0000-000000000000',
      createdAt: new Date('2024-01-01T00:00:00Z'),
    };

    const pricingService = harness.pricing;
    pricingService.getActivePricing.mockResolvedValue(mockFallbackPricing);

    const dto = {
      base_rate_amount: 70000,
      hourly_overage_amount: 3000,
      max_overage_amount: 70000,
      rental_duration_ms: 86400000,
      effective_from: new Date(Date.now() + 120_000).toISOString(),
      reason: 'Setting pricing for the first time',
    };

    await harness.service.updatePricing(ADMIN_ID, dto);

    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'RENTAL_PRICING_UPDATED',
        entityType: 'rental_pricing',
        reason: 'Setting pricing for the first time',
        before: null,
        after: expect.objectContaining({
          base_rate_amount: 70000,
          hourly_overage_amount: 3000,
          max_overage_amount: 70000,
          rental_duration_ms: 86400000,
        }) as unknown,
      }),
    );
  });
});

describe('AdminService revenue reporting', () => {
  const buildQueryBuilder = (raw: unknown) => {
    const qb = {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      setParameter: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue(raw),
    };
    return qb;
  };

  const withQueryBuilder = (raw: unknown) => {
    const harness = buildHarness();
    const qb = buildQueryBuilder(raw);
    harness.ledgerEntriesQuery.mockReturnValue(qb);
    return { harness, qb };
  };

  it('reads rental and accessory revenue accounts, netting reversals against credits', async () => {
    const { harness, qb } = withQueryBuilder([]);

    await harness.service.getMonthlyRevenue(6);

    expect(qb.innerJoin).toHaveBeenCalledWith('entry.account', 'account');
    expect(qb.where).toHaveBeenCalledWith('account.type IN (:...revenueTypes)', {
      revenueTypes: ['RENTAL_REVENUE', 'ACCESSORY_REVENUE', 'DEVICE_CHARGING_REVENUE'],
    });
    expect(qb.setParameter).toHaveBeenCalledWith('credit', 'CREDIT');
    expect(qb.addSelect).toHaveBeenCalledWith(expect.stringContaining('ELSE -CAST(entry.amount AS BIGINT)'), 'revenueAmount');
  });

  it('binds the month window as a parameter instead of splicing it into SQL', async () => {
    const { harness, qb } = withQueryBuilder([]);

    await harness.service.getMonthlyRevenue(6);

    expect(qb.andWhere).toHaveBeenCalledWith(expect.stringContaining('make_interval(months => :months)'), { months: 6 });
    for (const [sql] of qb.andWhere.mock.calls as [string][]) {
      expect(sql).not.toContain('6 months');
    }
  });

  it('defaults to a 12 month window', async () => {
    const { harness, qb } = withQueryBuilder([]);

    await harness.service.getMonthlyRevenue();

    expect(qb.andWhere).toHaveBeenCalledWith(expect.any(String), { months: 12 });
  });

  it('converts raw rows into numbers', async () => {
    const { harness } = withQueryBuilder([
      { month: '2024-02', revenueAmount: '75000', revenueCurrency: 'NGN', transactionCount: '15' },
    ]);

    await expect(harness.service.getMonthlyRevenue(3)).resolves.toEqual([
      { month: '2024-02', revenueAmount: 75000, revenueCurrency: 'NGN', transactionCount: 15 },
    ]);
  });

  it('splits revenue by source with percentages', async () => {
    const { harness } = withQueryBuilder([
      { type: 'RENTAL_REVENUE', amount: '75000' },
      { type: 'ACCESSORY_REVENUE', amount: '15000' },
      { type: 'DEVICE_CHARGING_REVENUE', amount: '10000' },
    ]);

    await expect(harness.service.getRevenueByType()).resolves.toEqual([
      { type: 'Rentals', amount: 75000, currency: 'NGN', percentage: 75 },
      { type: 'Accessories', amount: 15000, currency: 'NGN', percentage: 15 },
      { type: 'Device charging', amount: 10000, currency: 'NGN', percentage: 10 },
    ]);
  });

  it('reports zero percentages when there is no revenue yet', async () => {
    const { harness } = withQueryBuilder([]);

    await expect(harness.service.getRevenueByType()).resolves.toEqual([
      { type: 'Rentals', amount: 0, currency: 'NGN', percentage: 0 },
      { type: 'Accessories', amount: 0, currency: 'NGN', percentage: 0 },
      { type: 'Device charging', amount: 0, currency: 'NGN', percentage: 0 },
    ]);
  });
});

describe('AdminService.updateNickname', () => {
  it('sets nickname and records audit event', async () => {
    const harness = buildHarness();
    const userId = 'user-1';
    const newNickname = 'Big Joe';

    const result = await harness.service.updateNickname({ id: ADMIN_ID, role: UserRole.ADMIN }, userId, newNickname);

    expect(harness.getById).toHaveBeenCalledWith(userId);
    expect(harness.usersSave).toHaveBeenCalled();
    const saveCall = callArg<User>(harness.usersSave, 0, 0);
    expect(saveCall).toMatchObject({
      id: userId,
      nickname: newNickname,
    });
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'user.update_nickname',
        entityType: 'user',
        entityId: userId,
        before: { nickname: 'old-nickname' },
        after: { nickname: newNickname },
      }),
    );
    expect(result).toEqual({ nickname: newNickname });
  });

  it.each([
    [UserRole.USER, true],
    [UserRole.STAFF, false],
    [UserRole.ADMIN, false],
  ])('lets staff edit the nickname of a %s account: %s', async (role, allowed) => {
    const harness = buildHarness();
    harness.getById.mockResolvedValue({ id: 'user-1', nickname: null, role });

    const edit = harness.service.updateNickname({ id: 'staff-1', role: UserRole.STAFF }, 'user-1', 'Joe');

    if (allowed) {
      await expect(edit).resolves.toEqual({ nickname: 'Joe' });
    } else {
      await expect(edit).rejects.toMatchObject({ code: 'STAFF_NICKNAME_EDIT_NOT_ALLOWED' });
      expect(harness.usersSave).not.toHaveBeenCalled();
    }
  });

  it('allows setting nickname to null', async () => {
    const harness = buildHarness();
    const userId = 'user-1';

    const result = await harness.service.updateNickname({ id: ADMIN_ID, role: UserRole.ADMIN }, userId, null);

    expect(harness.usersSave).toHaveBeenCalled();
    const saveCall = callArg<User>(harness.usersSave, 0, 0);
    expect(saveCall).toMatchObject({
      id: userId,
      nickname: null,
    });
    expect(result).toEqual({ nickname: null });
  });
});

