import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AdminDisputePacketResponse,
  AdminUserDetailResponse,
  AdminUserListQuery,
  AdminUserListResponse,
  AdminWaitlistListQuery,
  AdminWaitlistListResponse,
  PlatformSettingsResponse,
  UpdateUserRoleDto,
  UpdateUserRoleResult,
  UpdateUserStatusDto,
  UpdateUserStatusResult,
  UpdateVerificationEnabledDto,
} from '@mezzo/shared-types';
import { EscrowService } from '../escrow/escrow/escrow.service';
import { SettlementService } from '../escrow/escrow/settlement.service';
import { EscrowState } from '../escrow/escrow/entities/escrow-state.enum';
import { PayoutService } from '../platform/payments/payout.service';
import { PaymentsService } from '../platform/payments/payments.service';
import { ProviderFloatReport, ProviderFloatService } from '../platform/payments/provider-float.service';
import { PayoutStatus } from '../platform/payments/entities/payout-status.enum';
import { PaymentIntentStatus } from '../platform/payments/entities/payment-intent-status.enum';
import { SettingsService } from '../platform/settings/settings.service';
import { VERIFICATION_FLAG_KEY, WHATSAPP_TRANSACTIONAL_FLAG_KEY } from '../platform/settings/platform-flag-key';
import { computeRiskItems } from './escrow-risk';
import { DisputeService } from '../escrow/disputes/dispute.service';
import { DisputeState } from '../escrow/disputes/entities/dispute-state.enum';
import { ArbitrationService } from '../escrow/arbitration/arbitration.service';
import { LedgerService, PostingLine } from '../platform/ledger/ledger.service';
import { ReconciliationService, ReconciliationReport } from '../platform/ledger/reconciliation.service';
import { EntryDirection } from '../platform/ledger/entities/entry-direction.enum';
import { LedgerAccountType } from '../platform/ledger/entities/ledger-account-type.enum';
import { Money } from '../platform/common/money/money';
import { staffAdminClaimRef, staffAdvanceRef, userWalletRef } from '../platform/ledger/account-refs';
import {
  InsufficientAdminWalletError,
  SelfCreditNotAllowedError,
  StaffNicknameEditNotAllowedError,
} from './admin.errors';
import { KycService } from '../platform/identity/kyc/kyc.service';
import { KycTier } from '../platform/identity/kyc/entities/kyc-tier.enum';
import { KycVerificationStatus } from '../platform/identity/kyc/entities/kyc-verification-status.enum';
import { UsersService } from '../platform/identity/users/users.service';
import { NotificationsService } from '../platform/notifications/notifications.service';
import { UserRole } from '../platform/identity/users/entities/user-role.enum';
import { UserStatus } from '../platform/identity/users/entities/user-status.enum';
import { WaitlistService } from '../escrow/waitlist/waitlist.service';
import { ChatService } from '../escrow/chat/chat.service';
import { TokenService } from '../platform/identity/auth/token.service';
import { AuditService, RecordAuditEventInput } from '../platform/audit/audit.service';
import { RequestContextService } from '../platform/common/context/request-context';
import { AuthenticatedUser } from '../platform/common/types/authenticated-user';
import { toArbitrationRecordResponse } from '../escrow/arbitration/dto/arbitration-response';
import {
  AdminDisputeSummaryResponse,
  AdminEscrowResponse,
  AdminKycVerificationResponse,
  AdminPaymentIntentResponse,
  AdminPayoutResponse,
  AdminRiskItemResponse,
  AuditEventResponse,
  LedgerEntryResponse,
  LedgerPostingResponse,
  toAdminDisputeSummaryResponse,
  toAdminEscrowResponse,
  toAdminKycVerificationResponse,
  toAdminPaymentIntentResponse,
  toAdminPayoutResponse,
  toAdminUserDetailResponse,
  toAdminUserListItemResponse,
  toAuditEventResponse,
  toLedgerEntryResponse,
  toLedgerPostingResponse,
  WhatsappTransactionalSettingsResponse,
} from './dto/admin-response';
import {
  CreditUserAccountDto,
  OverrideKycTierDto,
  PostAdjustmentDto,
  UpdateWhatsappTransactionalEnabledDto,
} from './dto/admin.schemas';
import type { ReviewKycVerificationDto, UpdatePricingDto } from '@mezzo/shared-types';
import { isUniqueViolation } from '../platform/ledger/is-unique-violation';
import { User } from '../platform/database/entities/user.entity';
import { Rental, RentalStatus } from '../charge/database/entities/rental.entity';
import { RentalPricing } from '../charge/database/entities/rental-pricing.entity';
import { AccessorySale } from '../charge/database/entities/accessory-sale.entity';
import { LedgerEntry } from '../platform/database/entities/ledger-entry.entity';
import { LedgerPosting } from '../platform/database/entities/ledger-posting.entity';
import { Powerbank } from '../charge/database/entities/powerbank.entity';
import { CustomersService } from '../charge/customers/customers.service';
import { ShopsService } from '../charge/shops/shops.service';
import { PricingService } from '../charge/rentals/pricing.service';
import { VerificationSubmissionStatus } from '../charge/database/entities/verification-submission.entity';

export type { AdminDisputePacketResponse };

const REVENUE_ACCOUNT_TYPES = [
  LedgerAccountType.RENTAL_REVENUE,
  LedgerAccountType.ACCESSORY_REVENUE,
  LedgerAccountType.DEVICE_CHARGING_REVENUE,
];
const NET_REVENUE_SQL =
  'COALESCE(SUM(CASE WHEN entry.direction = :credit THEN CAST(entry.amount AS BIGINT) ELSE -CAST(entry.amount AS BIGINT) END), 0)';
const SALES_COUNT_SQL = 'COUNT(*) FILTER (WHERE entry.direction = :credit)';

interface RecentTransactionRow {
  entry_id: string;
  entry_amount: string;
  entry_currency: string;
  entry_direction: EntryDirection;
  entry_created_at: Date;
  account_type: LedgerAccountType;
  user_id: string | null;
  user_email: string | null;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly disputeService: DisputeService,
    private readonly arbitrationService: ArbitrationService,
    private readonly ledgerService: LedgerService,
    private readonly reconciliationService: ReconciliationService,
    private readonly kycService: KycService,
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
    private readonly requestContext: RequestContextService,
    private readonly escrowService: EscrowService,
    private readonly settlementService: SettlementService,
    private readonly payoutService: PayoutService,
    private readonly paymentsService: PaymentsService,
    private readonly providerFloatService: ProviderFloatService,
    private readonly settingsService: SettingsService,
    private readonly configService: ConfigService,
    private readonly waitlistService: WaitlistService,
    private readonly chatService: ChatService,
    private readonly tokenService: TokenService,
    private readonly shopsService: ShopsService,
    private readonly pricingService: PricingService,
    private readonly customersService: CustomersService,
    private readonly notificationsService: NotificationsService,
    @InjectRepository(Rental)
    private readonly rentals: Repository<Rental>,
    @InjectRepository(RentalPricing)
    private readonly pricingRepository: Repository<RentalPricing>,
    @InjectRepository(AccessorySale)
    private readonly accessorySales: Repository<AccessorySale>,
    @InjectRepository(LedgerEntry)
    private readonly ledgerEntries: Repository<LedgerEntry>,
    @InjectRepository(LedgerPosting)
    private readonly ledgerPostings: Repository<LedgerPosting>,
    @InjectRepository(Powerbank)
    private readonly powerbanks: Repository<Powerbank>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  async listDisputes(state?: DisputeState): Promise<AdminDisputeSummaryResponse[]> {
    const disputes = await this.disputeService.listByState(state);
    return Promise.all(
      disputes.map(async (dispute) => {
        const records = await this.arbitrationService.listForDispute(dispute.id);
        return toAdminDisputeSummaryResponse(dispute, records[0] ?? null);
      }),
    );
  }

  async getDisputePacket(disputeId: string, currentUser: AuthenticatedUser): Promise<AdminDisputePacketResponse> {
    const [packet, records] = await Promise.all([
      this.disputeService.getPacket(disputeId, currentUser),
      this.arbitrationService.listForDispute(disputeId),
    ]);
    return { packet, arbitrationRecords: records.map(toArbitrationRecordResponse) };
  }

  async listPostingsByCorrelationId(correlationId: string): Promise<LedgerPostingResponse[]> {
    const postings = await this.ledgerService.listPostingsByCorrelationId(correlationId);
    return Promise.all(
      postings.map(async (posting) => {
        const entries = await this.ledgerService.listEntriesForPosting(posting.id);
        return toLedgerPostingResponse(posting, entries);
      }),
    );
  }

  async listEntriesByAccountRef(ref: string, limit?: number): Promise<LedgerEntryResponse[]> {
    const entries = await this.ledgerService.listEntriesByAccountRef(ref, limit);
    return entries.map(toLedgerEntryResponse);
  }

  async getReconciliationStatus(): Promise<ReconciliationReport> {
    return this.reconciliationService.reconcile();
  }

  async getProviderFloat(): Promise<ProviderFloatReport[]> {
    return this.providerFloatService.report();
  }

  async postAdjustment(actorId: string, dto: PostAdjustmentDto): Promise<LedgerPostingResponse> {
    if (dto.creditAccountRef.startsWith(`user:${actorId}:wallet:`)) {
      throw new SelfCreditNotAllowedError();
    }

    const money = Money.of(dto.amount, dto.currency);
    const lines: PostingLine[] = [
      { accountRef: dto.debitAccountRef, direction: EntryDirection.DEBIT, money },
      { accountRef: dto.creditAccountRef, direction: EntryDirection.CREDIT, money },
    ];

    const idempotencyKey = `admin-adjustment:${actorId}:${dto.debitAccountRef}:${dto.creditAccountRef}:${dto.amount}:${dto.currency}:${dto.idempotencyKey}`;

    const posting = await this.postAudited(lines, idempotencyKey, (posted) => ({
      actorId,
      action: 'LEDGER_ADJUSTMENT_POSTED',
      entityType: 'ledger_posting',
      entityId: posted.id,
      reason: dto.reason,
      after: {
        debitAccountRef: dto.debitAccountRef,
        creditAccountRef: dto.creditAccountRef,
        amount: dto.amount,
        currency: dto.currency,
      },
    }));
    const entries = await this.ledgerService.listEntriesForPosting(posting.id);

    return toLedgerPostingResponse(posting, entries);
  }

  private async postAudited(
    lines: PostingLine[],
    idempotencyKey: string,
    auditEvent: (posting: LedgerPosting) => RecordAuditEventInput,
    payer?: { walletRef: string; money: Money },
  ): Promise<LedgerPosting> {
    const correlationId = this.requestContext.correlationId();
    const existing = await this.ledgerPostings.findOne({ where: { idempotencyKey } });
    if (existing) {
      return existing;
    }

    try {
      return await this.ledgerPostings.manager.transaction(async (manager) => {
        if (payer) {
          const { walletRef, money } = payer;
          const balance = await this.ledgerService.getBalanceForUpdate(walletRef, money.currency, manager);
          const repeated = await manager.findOne(LedgerPosting, { where: { idempotencyKey } });
          if (repeated) {
            return repeated;
          }
          if (balance.amount < money.amount) {
            throw new InsufficientAdminWalletError(balance.amount, money.amount);
          }
        }
        const posting = await this.ledgerService.postTransaction(
          lines,
          { idempotencyKey, correlationId },
          manager,
        );
        await this.auditService.record({ ...auditEvent(posting), correlationId }, manager);
        return posting;
      });
    } catch (error) {
      const raced = isUniqueViolation(error)
        ? await this.ledgerPostings.findOne({ where: { idempotencyKey } })
        : null;
      if (raced) {
        return raced;
      }
      throw error;
    }
  }

  async listKycQueue(status?: KycVerificationStatus): Promise<AdminKycVerificationResponse[]> {
    const verifications = await this.kycService.listVerifications(status);
    return Promise.all(
      verifications.map(async (verification) => {
        const documents = await this.kycService.listDocuments(verification.id);
        return toAdminKycVerificationResponse(verification, documents);
      }),
    );
  }

  async approveKycVerification(
    actorId: string,
    verificationId: string,
    dto: ReviewKycVerificationDto,
  ): Promise<AdminKycVerificationResponse> {
    const correlationId = this.requestContext.correlationId();
    const verification = await this.kycService.approveVerification(verificationId);

    await this.auditService.record({
      actorId,
      action: 'KYC_VERIFICATION_APPROVED',
      entityType: 'kyc_verification',
      entityId: verification.id,
      reason: dto.reason,
      before: { status: 'PENDING' },
      after: { status: verification.status },
      correlationId,
    });

    const documents = await this.kycService.listDocuments(verification.id);
    return toAdminKycVerificationResponse(verification, documents);
  }

  async rejectKycVerification(
    actorId: string,
    verificationId: string,
    dto: ReviewKycVerificationDto,
  ): Promise<AdminKycVerificationResponse> {
    const correlationId = this.requestContext.correlationId();
    const verification = await this.kycService.rejectVerification(verificationId);

    await this.auditService.record({
      actorId,
      action: 'KYC_VERIFICATION_REJECTED',
      entityType: 'kyc_verification',
      entityId: verification.id,
      reason: dto.reason,
      before: { status: 'PENDING' },
      after: { status: verification.status },
      correlationId,
    });

    const documents = await this.kycService.listDocuments(verification.id);
    return toAdminKycVerificationResponse(verification, documents);
  }

  async overrideKycTier(actorId: string, userId: string, dto: OverrideKycTierDto): Promise<{ before: string; after: string }> {
    const correlationId = this.requestContext.correlationId();
    const { before, after } = await this.kycService.overrideTier(userId, dto.tier);

    await this.auditService.record({
      actorId,
      action: 'KYC_TIER_OVERRIDE',
      entityType: 'user',
      entityId: userId,
      reason: dto.reason,
      before: { tier: before },
      after: { tier: after },
      correlationId,
    });

    return { before, after };
  }

  async listUsers(query: AdminUserListQuery): Promise<AdminUserListResponse> {
    const { items, total } = await this.usersService.search({
      q: query.q,
      role: query.role as UserRole | undefined,
      status: query.status as UserStatus | undefined,
      kycTier: query.kycTier as KycTier | undefined,
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      items: items.map(toAdminUserListItemResponse),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getUserDetail(userId: string): Promise<AdminUserDetailResponse> {
    const user = await this.usersService.getById(userId);

    const [escrowResult, disputes, paymentIntents, payouts] = await Promise.all([
      this.escrowService.listForUser(userId, {
        page: 1,
        pageSize: 50,
        sortBy: 'updatedAt',
        sortDir: 'desc',
      }),
      this.disputeService.listForEscrowIds(await this.escrowService.listEscrowIdsForUser(userId)),
      this.paymentsService.listIntentsForUser(userId),
      this.payoutService.listPayouts(userId),
    ]);

    const escrows = escrowResult.items.flatMap(({ escrow, terms, parties }) => {
      const party = parties.find((p) => p.userId === userId);
      return party ? [{ escrow, terms, role: party.role }] : [];
    });

    return toAdminUserDetailResponse({
      user,
      escrows,
      disputes,
      paymentIntents,
      payouts,
    });
  }

  async updateUserRole(
    actorId: string,
    userId: string,
    dto: UpdateUserRoleDto,
  ): Promise<UpdateUserRoleResult> {
    const correlationId = this.requestContext.correlationId();
    const { before, after } = await this.usersService.updateRole(userId, dto.role as UserRole);

    if (before !== after) {
      await this.tokenService.cutOffAccessTokens(userId);
    }

    await this.auditService.record({
      actorId,
      action: 'USER_ROLE_CHANGED',
      entityType: 'user',
      entityId: userId,
      reason: dto.reason,
      before: { role: before },
      after: { role: after },
      correlationId,
    });

    return { before, after };
  }

  async updateUserStatus(
    actorId: string,
    userId: string,
    dto: UpdateUserStatusDto,
  ): Promise<UpdateUserStatusResult> {
    const correlationId = this.requestContext.correlationId();
    const { before, after } = await this.usersService.updateStatus(userId, dto.status as UserStatus);

    if (after === UserStatus.SUSPENDED) {
      await this.tokenService.revokeAllForUser(userId);
    }

    await this.auditService.record({
      actorId,
      action: 'USER_STATUS_CHANGED',
      entityType: 'user',
      entityId: userId,
      reason: dto.reason,
      before: { status: before },
      after: { status: after },
      correlationId,
    });

    return { before, after };
  }

  async updateNickname(
    actor: AuthenticatedUser,
    userId: string,
    nickname: string | null,
  ): Promise<{ nickname: string | null }> {
    const correlationId = this.requestContext.correlationId();
    const user = await this.usersService.getById(userId);

    if (actor.role === UserRole.STAFF && user.role !== UserRole.USER) {
      throw new StaffNicknameEditNotAllowedError();
    }

    const beforeNickname = user.nickname;
    user.nickname = nickname;
    await this.users.save(user);

    await this.auditService.record({
      actorId: actor.id,
      action: 'user.update_nickname',
      entityType: 'user',
      entityId: userId,
      before: { nickname: beforeNickname },
      after: { nickname },
      correlationId,
    });

    return { nickname };
  }

  async verifyUserEmail(actorId: string, userId: string): Promise<{ emailVerifiedAt: Date }> {
    const correlationId = this.requestContext.correlationId();
    const user = await this.usersService.getById(userId);

    const emailVerifiedAt = new Date();
    await this.usersService.updateEmailVerifiedAt(userId, emailVerifiedAt);

    await this.auditService.record({
      actorId,
      action: 'USER_EMAIL_VERIFIED',
      entityType: 'user',
      entityId: userId,
      before: { emailVerifiedAt: user.emailVerifiedAt },
      after: { emailVerifiedAt },
      correlationId,
    });

    return { emailVerifiedAt };
  }

  async toggleUserPremium(
    actorId: string,
    userId: string,
    isPremium: boolean,
  ): Promise<{ isPremium: boolean }> {
    const correlationId = this.requestContext.correlationId();
    const user = await this.usersService.getById(userId);

    await this.usersService.updatePremiumStatus(userId, isPremium);

    await this.auditService.record({
      actorId,
      action: 'USER_PREMIUM_TOGGLED',
      entityType: 'user',
      entityId: userId,
      before: { isPremium: user.isPremium },
      after: { isPremium },
      correlationId,
    });

    return { isPremium };
  }

  async deleteUser(
    actorId: string,
    userId: string,
    reason?: string,
  ): Promise<{ status: string }> {
    const correlationId = this.requestContext.correlationId();
    const user = await this.usersService.getById(userId);

    const { after } = await this.usersService.updateStatus(userId, UserStatus.SUSPENDED);
    await this.tokenService.revokeAllForUser(userId);
    await this.customersService.eraseRecord(userId);

    await this.auditService.record({
      actorId,
      action: 'USER_DELETED',
      entityType: 'user',
      entityId: userId,
      reason: reason ?? 'No reason provided',
      before: { status: user.status },
      after: { status: after },
      correlationId,
    });

    return { status: after };
  }

  async listWaitlist(query: AdminWaitlistListQuery): Promise<AdminWaitlistListResponse> {
    const { items, total } = await this.waitlistService.findAll({
      page: query.page,
      pageSize: query.pageSize,
    });

    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async listAuditEvents(entityType?: string, entityId?: string): Promise<AuditEventResponse[]> {
    const events = await this.auditService.list({ entityType, entityId });
    return events.map(toAuditEventResponse);
  }

  async listEscrows(state?: EscrowState): Promise<AdminEscrowResponse[]> {
    const rows = await this.escrowService.listAll(state);
    const emails = await this.usersService.findEmailsByIds(
      rows.flatMap(({ parties }) => parties.map((party) => party.userId)),
    );

    return rows.map(({ escrow, terms, parties }) =>
      toAdminEscrowResponse(escrow, terms, parties, emails),
    );
  }

  async listPayouts(status?: PayoutStatus): Promise<AdminPayoutResponse[]> {
    const payouts = await this.payoutService.listAllPayouts(status);
    const emails = await this.usersService.findEmailsByIds(
      payouts.map((payout) => payout.sellerId),
    );

    return payouts.map((payout) => toAdminPayoutResponse(payout, emails));
  }

  async listPaymentIntents(status?: PaymentIntentStatus): Promise<AdminPaymentIntentResponse[]> {
    const intents = await this.paymentsService.listAllIntents(status);
    const emails = await this.usersService.findEmailsByIds(
      intents.map((intent) => intent.buyerId),
    );

    return intents.map((intent) => toAdminPaymentIntentResponse(intent, emails));
  }

  async listAtRisk(): Promise<AdminRiskItemResponse[]> {
    const [escrows, payouts, intents] = await Promise.all([
      this.escrowService.listAll(),
      this.payoutService.listAllPayouts(),
      this.paymentsService.listAllIntents(),
    ]);

    return computeRiskItems(
      { escrows, payouts, intents, now: new Date() },
      {
        unshippedHours: this.configService.getOrThrow<number>('ADMIN_RISK_UNSHIPPED_HOURS'),
        inviteExpiryHours: this.configService.getOrThrow<number>('ESCROW_INVITE_EXPIRY_HOURS'),
        disputeWindowHours: this.configService.getOrThrow<number>('DISPUTE_EVIDENCE_WINDOW_HOURS'),
        stalePayoutHours: this.configService.getOrThrow<number>('ADMIN_RISK_STALE_PAYOUT_HOURS'),
        staleIntentHours: this.configService.getOrThrow<number>('ADMIN_RISK_STALE_INTENT_HOURS'),
        unsettledHours: this.configService.getOrThrow<number>('ADMIN_RISK_UNSETTLED_HOURS'),
      },
    );
  }

  async resolvePaymentIntentQuarantine(
    actorId: string,
    intentId: string,
    reason: string,
  ): Promise<AdminPaymentIntentResponse> {
    const correlationId = this.requestContext.correlationId();
    const intent = await this.paymentsService.resolveQuarantinedIntent(intentId);

    await this.auditService.record({
      actorId,
      action: 'PAYMENT_INTENT_QUARANTINE_RESOLVED',
      entityType: 'payment_intent',
      entityId: intentId,
      reason,
      after: { status: intent.status },
      correlationId,
    });

    const emails = await this.usersService.findEmailsByIds([intent.buyerId]);
    return toAdminPaymentIntentResponse(intent, emails);
  }

  async retryPayout(actorId: string, payoutId: string, reason: string): Promise<AdminPayoutResponse> {
    const correlationId = this.requestContext.correlationId();
    const retried = await this.payoutService.retryPayout(payoutId);

    await this.auditService.record({
      actorId,
      action: 'PAYOUT_RETRIED',
      entityType: 'payout',
      entityId: payoutId,
      reason,
      after: { newPayoutId: retried.id, status: retried.status },
      correlationId,
    });

    const emails = await this.usersService.findEmailsByIds([retried.sellerId]);
    return toAdminPayoutResponse(retried, emails);
  }

  async forceReleaseEscrow(actorId: string, escrowId: string, reason: string): Promise<AdminEscrowResponse> {
    const correlationId = this.requestContext.correlationId();
    await this.settlementService.adminRelease(escrowId, actorId);

    await this.auditService.record({
      actorId,
      action: 'ESCROW_FORCE_RELEASED',
      entityType: 'escrow',
      entityId: escrowId,
      reason,
      correlationId,
    });

    return this.getEscrowById(escrowId);
  }

  async forceRefundEscrow(actorId: string, escrowId: string, reason: string): Promise<AdminEscrowResponse> {
    const correlationId = this.requestContext.correlationId();
    await this.settlementService.refund(escrowId, actorId);

    await this.auditService.record({
      actorId,
      action: 'ESCROW_FORCE_REFUNDED',
      entityType: 'escrow',
      entityId: escrowId,
      reason,
      correlationId,
    });

    return this.getEscrowById(escrowId);
  }

  private async getEscrowById(escrowId: string): Promise<AdminEscrowResponse> {
    const { escrow, terms, parties } = await this.escrowService.getDetail(escrowId);
    const emails = await this.usersService.findEmailsByIds(parties.map((party) => party.userId));
    return toAdminEscrowResponse(escrow, terms, parties, emails);
  }

  async hideChatMessage(
    actorId: string,
    messageId: string,
    reason: string,
  ): Promise<{ id: string; hiddenAt: Date; hiddenBy: string }> {
    const correlationId = this.requestContext.correlationId();
    const message = await this.chatService.hideMessage(messageId, actorId);

    await this.auditService.record({
      actorId,
      action: 'CHAT_MESSAGE_HIDDEN',
      entityType: 'chat_message',
      entityId: messageId,
      reason,
      correlationId,
    });

    if (!message.hiddenAt) {
      throw new Error('Chat message hide did not persist hiddenAt');
    }

    return { id: message.id, hiddenAt: message.hiddenAt, hiddenBy: actorId };
  }

  async getPlatformSettings(): Promise<PlatformSettingsResponse> {
    return this.settingsService.getPlatformSettings();
  }

  async getWhatsappTransactionalSetting(): Promise<WhatsappTransactionalSettingsResponse> {
    const enabled = await this.settingsService.isWhatsappTransactionalEnabled();
    return { whatsappTransactionalEnabled: enabled };
  }

  async setVerificationEnabled(
    actorId: string,
    dto: UpdateVerificationEnabledDto,
  ): Promise<PlatformSettingsResponse> {
    const correlationId = this.requestContext.correlationId();
    const { before, after } = await this.settingsService.setVerificationEnabled(
      actorId,
      dto.enabled,
    );

    await this.auditService.record({
      actorId,
      action: 'VERIFICATION_AVAILABILITY_CHANGED',
      entityType: 'platform_flag',
      entityId: VERIFICATION_FLAG_KEY,
      reason: dto.reason,
      before: { verificationEnabled: before },
      after: { verificationEnabled: after },
      correlationId,
    });

    return this.settingsService.getPlatformSettings();
  }

  async setWhatsappTransactionalEnabled(
    actorId: string,
    dto: UpdateWhatsappTransactionalEnabledDto,
  ): Promise<WhatsappTransactionalSettingsResponse> {
    const correlationId = this.requestContext.correlationId();
    const { before, after } = await this.settingsService.setWhatsappTransactionalEnabled(
      actorId,
      dto.enabled,
    );

    await this.auditService.record({
      actorId,
      action: 'WHATSAPP_TRANSACTIONAL_AVAILABILITY_CHANGED',
      entityType: 'platform_flag',
      entityId: WHATSAPP_TRANSACTIONAL_FLAG_KEY,
      reason: dto.reason,
      before: { whatsappTransactionalEnabled: before },
      after: { whatsappTransactionalEnabled: after },
      correlationId,
    });

    return { whatsappTransactionalEnabled: after };
  }

  async listOverdueRentals(): Promise<Rental[]> {
    return this.rentals.find({
      where: { status: RentalStatus.OVERDUE },
      order: { dueAt: 'ASC' },
    });
  }

  async listUnreturnedRentals(): Promise<Rental[]> {
    return this.rentals.find({
      where: { status: RentalStatus.UNRETURNED },
      order: { startedAt: 'DESC' },
    });
  }

  async listShopRevenue(): Promise<{ shopId: string; rentalRevenue: string; accessoryRevenue: string }[]> {
    interface RentalAggregate {
      shopId: string;
      totalRentalRevenue: string;
    }

    interface AccessoryAggregate {
      shopId: string;
      totalAccessoryRevenue: string;
    }

    const rentalAggregates = await this.rentals
      .createQueryBuilder('rental')
      .select('rental.shopId', 'shopId')
      .addSelect('SUM(CAST(rental.totalChargedAmount AS BIGINT))', 'totalRentalRevenue')
      .where('rental.status IN (:...statuses)', { statuses: [RentalStatus.RETURNED, RentalStatus.OVERDUE, RentalStatus.UNRETURNED] })
      .groupBy('rental.shopId')
      .getRawMany<RentalAggregate>();

    const accessoryAggregates = await this.accessorySales
      .createQueryBuilder('sale')
      .select('sale.shopId', 'shopId')
      .addSelect('SUM(CAST(sale.totalAmount AS BIGINT))', 'totalAccessoryRevenue')
      .groupBy('sale.shopId')
      .getRawMany<AccessoryAggregate>();

    const shopIds = Array.from(
      new Set([...rentalAggregates.map((r) => r.shopId), ...accessoryAggregates.map((a) => a.shopId)]),
    );

    return shopIds.map((shopId) => {
      const rentalRecord = rentalAggregates.find((r) => r.shopId === shopId);
      const accessoryRecord = accessoryAggregates.find((a) => a.shopId === shopId);

      return {
        shopId,
        rentalRevenue: rentalRecord?.totalRentalRevenue || '0',
        accessoryRevenue: accessoryRecord?.totalAccessoryRevenue || '0',
      };
    });
  }

  async listVerificationQueue(status?: VerificationSubmissionStatus) {
    return this.shopsService.listVerificationSubmissions(status);
  }

  async getVerification(id: string) {
    return this.shopsService.getVerification(id);
  }

  async approveVerification(actorId: string, id: string, notes?: string) {
    return this.shopsService.approveVerification(actorId, id, notes ? { notes } : undefined);
  }

  async rejectVerification(actorId: string, id: string, notes: string) {
    return this.shopsService.rejectVerification(actorId, id, { notes });
  }

  async getDashboardStatistics() {
    const [
      totalRevenueResult,
      monthlyRevenueResult,
      dailyRevenueResult,
      activeRentalsCount,
      totalUsersCount,
      totalTransactionsCount,
      totalPowerbanksCount,
    ] = await Promise.all([
      this.revenueQuery().select(NET_REVENUE_SQL, 'total').getRawOne<{ total: string }>(),
      this.revenueQuery()
        .select(NET_REVENUE_SQL, 'total')
        .andWhere("entry.created_at >= date_trunc('month', CURRENT_DATE)")
        .getRawOne<{ total: string }>(),
      this.revenueQuery()
        .select(NET_REVENUE_SQL, 'total')
        .andWhere('entry.created_at >= CURRENT_DATE')
        .getRawOne<{ total: string }>(),
      this.rentals.count({ where: { status: RentalStatus.ACTIVE } }),
      this.users.count(),
      this.ledgerPostings.count(),
      this.powerbanks.count(),
    ]);

    const totalRevenue = Number(totalRevenueResult?.total ?? 0);
    const monthlyRevenue = Number(monthlyRevenueResult?.total ?? 0);
    const dailyRevenue = Number(dailyRevenueResult?.total ?? 0);
    const averageTransactionValue = totalTransactionsCount > 0 ? Math.round(totalRevenue / totalTransactionsCount) : 0;

    return {
      totalRevenueAllTime: totalRevenue,
      monthlyRevenue,
      dailyRevenue,
      activeRentalsCount,
      totalUsersCount,
      totalTransactionsCount,
      averageTransactionValue,
      totalPowerbanksCount,
    };
  }

  async getMonthlyRevenue(months = 12) {
    const result = await this.revenueQuery()
      .select("TO_CHAR(entry.created_at, 'YYYY-MM')", 'month')
      .addSelect(NET_REVENUE_SQL, 'revenueAmount')
      .addSelect('entry.currency', 'revenueCurrency')
      .addSelect(SALES_COUNT_SQL, 'transactionCount')
      .andWhere("entry.created_at >= date_trunc('month', CURRENT_DATE - make_interval(months => :months))", {
        months,
      })
      .groupBy("TO_CHAR(entry.created_at, 'YYYY-MM')")
      .addGroupBy('entry.currency')
      .orderBy('month', 'DESC')
      .getRawMany<{ month: string; revenueAmount: string; revenueCurrency: string; transactionCount: string }>();

    return result.map((row) => ({
      month: row.month,
      revenueAmount: Number(row.revenueAmount),
      revenueCurrency: row.revenueCurrency,
      transactionCount: Number(row.transactionCount),
    }));
  }

  async getDailyRevenue(currentMonthOnly = true) {
    const query = this.revenueQuery()
      .select("TO_CHAR(entry.created_at, 'YYYY-MM-DD')", 'date')
      .addSelect(NET_REVENUE_SQL, 'revenueAmount')
      .addSelect('entry.currency', 'revenueCurrency')
      .addSelect(SALES_COUNT_SQL, 'transactionCount');

    if (currentMonthOnly) {
      query.andWhere('entry.created_at >= date_trunc(\'month\', CURRENT_DATE)');
    }

    const result = await query
      .groupBy('TO_CHAR(entry.created_at, \'YYYY-MM-DD\')')
      .addGroupBy('entry.currency')
      .orderBy('date', 'DESC')
      .getRawMany<{ date: string; revenueAmount: string; revenueCurrency: string; transactionCount: string }>();

    return result.map((row) => ({
      date: row.date,
      revenueAmount: Number(row.revenueAmount),
      revenueCurrency: row.revenueCurrency,
      transactionCount: Number(row.transactionCount),
    }));
  }

  async getRecentTransactions(limit = 50) {
    const entries = await this.ledgerEntries
      .createQueryBuilder('entry')
      .innerJoinAndSelect('entry.account', 'account')
      .leftJoin(User, 'user', 'account.ref LIKE CONCAT(\'user:\', user.id, \':%\')')
      .select([
        'entry.id',
        'entry.amount',
        'entry.currency',
        'entry.direction',
        'entry.createdAt',
        'account.ref',
        'account.type',
        'user.id',
        'user.email',
      ])
      .orderBy('entry.createdAt', 'DESC')
      .limit(limit)
      .getRawMany<RecentTransactionRow>();

    return entries.map((row) => ({
      id: row.entry_id,
      userId: row.user_id || 'system',
      userEmail: row.user_email || 'system',
      type: row.account_type,
      amount: Number(row.entry_amount),
      currency: row.entry_currency,
      createdAt: row.entry_created_at,
      description: `${row.entry_direction} to ${row.account_type}`,
    }));
  }

  async getRevenueByType() {
    const rows = await this.revenueQuery()
      .select('account.type', 'type')
      .addSelect(NET_REVENUE_SQL, 'amount')
      .groupBy('account.type')
      .getRawMany<{ type: LedgerAccountType; amount: string }>();

    const amountFor = (type: LedgerAccountType) => Number(rows.find((row) => row.type === type)?.amount ?? 0);
    const breakdown = [
      { type: 'Rentals', amount: amountFor(LedgerAccountType.RENTAL_REVENUE) },
      { type: 'Accessories', amount: amountFor(LedgerAccountType.ACCESSORY_REVENUE) },
      { type: 'Device charging', amount: amountFor(LedgerAccountType.DEVICE_CHARGING_REVENUE) },
    ];
    const total = breakdown.reduce((sum, entry) => sum + entry.amount, 0);

    return breakdown.map((entry) => ({
      ...entry,
      currency: 'NGN',
      percentage: total > 0 ? Math.round((entry.amount / total) * 100) : 0,
    }));
  }

  private revenueQuery() {
    return this.ledgerEntries
      .createQueryBuilder('entry')
      .innerJoin('entry.account', 'account')
      .where('account.type IN (:...revenueTypes)', { revenueTypes: REVENUE_ACCOUNT_TYPES })
      .setParameter('credit', EntryDirection.CREDIT);
  }

  async creditUserAccount(adminId: string, userId: string, dto: CreditUserAccountDto) {
    if (userId === adminId) {
      throw new SelfCreditNotAllowedError();
    }
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const money = Money.of(dto.amount, 'NGN');
    const adminWalletRef = userWalletRef(adminId, 'NGN');
    const lines: PostingLine[] = [
      { accountRef: adminWalletRef, direction: EntryDirection.DEBIT, money },
      { accountRef: userWalletRef(userId, 'NGN'), direction: EntryDirection.CREDIT, money },
    ];
    if (user.role === UserRole.STAFF) {
      lines.push(
        { accountRef: staffAdvanceRef(userId, 'NGN'), direction: EntryDirection.DEBIT, money },
        { accountRef: staffAdminClaimRef(userId, 'NGN'), direction: EntryDirection.CREDIT, money },
      );
    }

    const idempotencyKey = `admin-credit:${adminId}:${userId}:${dto.amount}:${dto.idempotencyKey}`;
    const posting = await this.postAudited(
      lines,
      idempotencyKey,
      (posted) => ({
        actorId: adminId,
        action: 'USER_ACCOUNT_CREDITED',
        entityType: 'user',
        entityId: userId,
        reason: dto.reason,
        after: { amount: dto.amount, currency: 'NGN', transactionId: posted.id },
      }),
      { walletRef: adminWalletRef, money },
    );

    const walletRef = userWalletRef(userId, 'NGN');
    const balance = await this.ledgerService.getBalance(walletRef);
    await this.notificationsService.notifyWalletCredited({
      userId,
      postingId: posting.id,
      credited: money.toJSON(),
      debtCollected: Money.zero('NGN').toJSON(),
      balance,
    });

    return {
      success: true,
      newBalance: {
        amount: balance.amount,
        currency: balance.currency,
      },
      transactionId: posting.id,
    };
  }

  async getCurrentPricing() {
    return this.pricingService.getActivePricing();
  }

  async getPricingHistory(limit = 10) {
    return this.pricingRepository.find({
      order: { effectiveFrom: 'DESC' },
      take: limit,
    });
  }

  async updatePricing(actorId: string, dto: UpdatePricingDto) {
    const correlationId = this.requestContext.correlationId();

    const currentPricing = await this.pricingService.getActivePricing();

    const isFallbackPricing = currentPricing.id === '00000000-0000-0000-0000-000000000000';

    const newPricing = this.pricingRepository.create({
      baseRateAmount: dto.base_rate_amount.toString(),
      baseRateCurrency: 'NGN',
      hourlyOverageAmount: dto.hourly_overage_amount.toString(),
      maxOverageAmount: dto.max_overage_amount.toString(),
      rentalDurationMs: (dto.rental_duration_ms || Number(currentPricing.rentalDurationMs)).toString(),
      effectiveFrom: new Date(dto.effective_from),
      createdBy: actorId,
    });

    const savedPricing = await this.pricingRepository.save(newPricing);

    const now = new Date();
    if (savedPricing.effectiveFrom <= now) {
      this.pricingService.clearCache();
    }

    await this.auditService.record({
      actorId,
      action: 'RENTAL_PRICING_UPDATED',
      entityType: 'rental_pricing',
      entityId: savedPricing.id,
      reason: dto.reason,
      before: isFallbackPricing
        ? null
        : {
            base_rate_amount: Number(currentPricing.baseRateAmount),
            hourly_overage_amount: Number(currentPricing.hourlyOverageAmount),
            max_overage_amount: Number(currentPricing.maxOverageAmount),
            rental_duration_ms: Number(currentPricing.rentalDurationMs),
          },
      after: {
        base_rate_amount: Number(savedPricing.baseRateAmount),
        hourly_overage_amount: Number(savedPricing.hourlyOverageAmount),
        max_overage_amount: Number(savedPricing.maxOverageAmount),
        rental_duration_ms: Number(savedPricing.rentalDurationMs),
        effective_from: savedPricing.effectiveFrom,
      },
      correlationId,
    });

    return savedPricing;
  }
}

