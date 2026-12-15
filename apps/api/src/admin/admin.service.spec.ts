import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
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
import { UsersService } from '../platform/identity/users/users.service';
import { AuditService } from '../platform/audit/audit.service';
import { RequestContextService } from '../platform/common/context/request-context';
import { AuthenticatedUser } from '../platform/common/types/authenticated-user';
import { UserRole } from '../platform/identity/users/entities/user-role.enum';
import { UserStatus } from '../platform/identity/users/entities/user-status.enum';
import { ShopsService } from '../charge/shops/shops.service';
import { Rental } from '../charge/database/entities/rental.entity';
import { AccessorySale } from '../charge/database/entities/accessory-sale.entity';
import { callArg } from '../../test/support/mock-calls';

const ADMIN_ID = 'admin-1';
const DISPUTE_ID = 'dispute-1';
const admin: AuthenticatedUser = { id: ADMIN_ID, role: UserRole.ADMIN };

interface Harness {
  service: AdminService;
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
  auditRecord: jest.Mock;
  auditList: jest.Mock;
  waitlistFindAll: jest.Mock;
  revokeAllForUser: jest.Mock;
  usersRepository: Repository<any>;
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
  const ledgerService = {
    postTransaction,
    listEntriesForPosting,
    listPostingsByCorrelationId,
    listEntriesByAccountRef,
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
  const usersService = { findAll, search, getById, updateStatus } as unknown as UsersService;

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
  const tokenService = { revokeAllForUser } as unknown as TokenService;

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

  const ledgerEntries = {
    createQueryBuilder: jest.fn().mockReturnValue({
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
    }),
  } as unknown as Repository<any>;

  const ledgerPostings = {
    count: jest.fn().mockResolvedValue(0),
  } as unknown as Repository<any>;

  const powerbanks = {
    count: jest.fn().mockResolvedValue(0),
  } as unknown as Repository<any>;

  const users = {
    count: jest.fn().mockResolvedValue(0),
    save: jest.fn((user) => Promise.resolve(user)),
  } as unknown as Repository<any>;

  const pricingService = {
    getActivePricing: jest.fn(),
    clearCache: jest.fn(),
  } as any;

  const pricingRepository = {
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((entity) => entity),
    save: jest.fn((entity) => Promise.resolve(entity)),
  } as unknown as Repository<any>;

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
    pricingService,
    rentals,
    pricingRepository,
    accessorySales,
    ledgerEntries,
    ledgerPostings,
    powerbanks,
    users,
  );

  return {
    service,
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
    auditRecord,
    auditList,
    setVerificationEnabled,
    waitlistFindAll,
    revokeAllForUser,
    usersRepository: users,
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
    );
  });

  it('scopes the idempotency key to the actor and the exact amounts', async () => {
    const harness = buildHarness();

    await harness.service.postAdjustment(ADMIN_ID, dto);

    const key = callArg<{ idempotencyKey: string }>(harness.postTransaction, 0, 1).idempotencyKey;
    expect(key).toContain(`admin-adjustment:${ADMIN_ID}`);
    expect(key).toContain('platform:fee-revenue');
    expect(key).toContain('5000');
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
        after: { emailVerifiedAt: expect.any(Date) },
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

    // Mock pricingService.getActivePricing to return current pricing
    const pricingService = (harness.service as any).pricingService;
    pricingService.getActivePricing.mockResolvedValue(mockCurrentPricing);

    const dto = {
      base_rate_amount: 70000,
      hourly_overage_amount: 3000,
      max_overage_amount: 70000,
      rental_duration_ms: 86400000,
      effective_from: new Date(Date.now() + 120_000).toISOString(), // 2 minutes in future
      reason: 'Price increase for inflation',
    };

    await harness.service.updatePricing(ADMIN_ID, dto);

    // Verify pricing was saved
    const pricingRepository = (harness.service as any).pricingRepository;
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

    // Verify audit event was recorded with correct before/after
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
        }),
      }),
    );

    // Cache should NOT be cleared because effectiveFrom is in the future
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

    const pricingService = (harness.service as any).pricingService;
    pricingService.getActivePricing.mockResolvedValue(mockCurrentPricing);

    const dto = {
      base_rate_amount: 70000,
      hourly_overage_amount: 3000,
      max_overage_amount: 70000,
      rental_duration_ms: 86400000,
      effective_from: new Date(Date.now() - 1000).toISOString(), // 1 second in past
      reason: 'Immediate price change',
    };

    await harness.service.updatePricing(ADMIN_ID, dto);

    // Cache SHOULD be cleared because effectiveFrom is in the past
    expect(pricingService.clearCache).toHaveBeenCalled();
  });

  it('sets audit before-state to null when current pricing is fallback', async () => {
    const harness = buildHarness();
    const mockFallbackPricing = {
      id: '00000000-0000-0000-0000-000000000000', // Fallback stub ID
      baseRateAmount: '60000',
      baseRateCurrency: 'NGN',
      hourlyOverageAmount: '2500',
      maxOverageAmount: '60000',
      rentalDurationMs: '86400000',
      effectiveFrom: new Date('2024-01-01T00:00:00Z'),
      createdBy: '00000000-0000-0000-0000-000000000000',
      createdAt: new Date('2024-01-01T00:00:00Z'),
    };

    const pricingService = (harness.service as any).pricingService;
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

    // Verify audit event has null before-state
    expect(harness.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN_ID,
        action: 'RENTAL_PRICING_UPDATED',
        entityType: 'rental_pricing',
        reason: 'Setting pricing for the first time',
        before: null, // No prior database pricing
        after: expect.objectContaining({
          base_rate_amount: 70000,
          hourly_overage_amount: 3000,
          max_overage_amount: 70000,
          rental_duration_ms: 86400000,
        }),
      }),
    );
  });
});

describe('AdminService.getMonthlyRevenue', () => {
  it('queries monthly revenue with correct interval calculation', async () => {
    const harness = buildHarness();
    const mockQueryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([
        {
          month: '2024-01',
          revenueAmount: '50000',
          revenueCurrency: 'NGN',
          transactionCount: '10',
        },
        {
          month: '2024-02',
          revenueAmount: '75000',
          revenueCurrency: 'NGN',
          transactionCount: '15',
        },
      ]),
    };

    const ledgerEntries = (harness.service as any).ledgerEntries;
    ledgerEntries.createQueryBuilder.mockReturnValue(mockQueryBuilder);

    const result = await harness.service.getMonthlyRevenue(6);

    // Verify the query was built correctly
    expect(ledgerEntries.createQueryBuilder).toHaveBeenCalledWith('entry');
    expect(mockQueryBuilder.innerJoin).toHaveBeenCalledWith('entry.account', 'account');
    expect(mockQueryBuilder.where).toHaveBeenCalledWith('account.type = :type', {
      type: 'RENTAL_REVENUE',
    });
    expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith('entry.direction = :direction', {
      direction: 'CREDIT',
    });
    // The fix: verify that the interval is calculated with template literal, not parameterized
    expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
      expect.stringContaining("interval '6 months'"),
    );

    // Verify the result is properly transformed
    expect(result).toEqual([
      {
        month: '2024-01',
        revenueAmount: 50000,
        revenueCurrency: 'NGN',
        transactionCount: 10,
      },
      {
        month: '2024-02',
        revenueAmount: 75000,
        revenueCurrency: 'NGN',
        transactionCount: 15,
      },
    ]);
  });

  it('defaults to 12 months when no parameter provided', async () => {
    const harness = buildHarness();
    const mockQueryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
    };

    const ledgerEntries = (harness.service as any).ledgerEntries;
    ledgerEntries.createQueryBuilder.mockReturnValue(mockQueryBuilder);

    await harness.service.getMonthlyRevenue();

    // Verify default 12 months is used
    expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
      expect.stringContaining("interval '12 months'"),
    );
  });

  it('handles single month correctly', async () => {
    const harness = buildHarness();
    const mockQueryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
    };

    const ledgerEntries = (harness.service as any).ledgerEntries;
    ledgerEntries.createQueryBuilder.mockReturnValue(mockQueryBuilder);

    await harness.service.getMonthlyRevenue(1);

    expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
      expect.stringContaining("interval '1 months'"),
    );
  });

  it('handles large month values within bounds correctly', async () => {
    const harness = buildHarness();
    const mockQueryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
    };

    const ledgerEntries = (harness.service as any).ledgerEntries;
    ledgerEntries.createQueryBuilder.mockReturnValue(mockQueryBuilder);

    await harness.service.getMonthlyRevenue(120);

    expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
      expect.stringContaining("interval '120 months'"),
    );
  });
});

describe('AdminService.updateNickname', () => {
  it('sets nickname and records audit event', async () => {
    const harness = buildHarness();
    const userId = 'user-1';
    const newNickname = 'Big Joe';

    const result = await harness.service.updateNickname(ADMIN_ID, userId, newNickname);

    expect(harness.getById).toHaveBeenCalledWith(userId);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(harness.usersRepository.save).toHaveBeenCalled();
    const saveCall = (harness.usersRepository.save as jest.Mock).mock.calls[0][0];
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

  it('allows setting nickname to null', async () => {
    const harness = buildHarness();
    const userId = 'user-1';

    const result = await harness.service.updateNickname(ADMIN_ID, userId, null);

    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(harness.usersRepository.save).toHaveBeenCalled();
    const saveCall = (harness.usersRepository.save as jest.Mock).mock.calls[0][0];
    expect(saveCall).toMatchObject({
      id: userId,
      nickname: null,
    });
    expect(result).toEqual({ nickname: null });
  });
});


