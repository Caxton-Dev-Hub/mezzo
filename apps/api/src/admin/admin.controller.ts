import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { AdminService } from './admin.service';
import {
  AdminDisputePacketResponse,
  AdminUserDetailResponse,
  adminUserListQuerySchema,
  AdminUserListQuery,
  AdminUserListResponse,
  adminWaitlistListQuerySchema,
  AdminWaitlistListQuery,
  AdminWaitlistListResponse,
  adminActionReasonSchema,
  AdminActionReasonDto,
  HideChatMessageResponse,
  PlatformSettingsResponse,
  updateUserRoleSchema,
  UpdateUserRoleDto,
  UpdateUserRoleResult,
  updateUserStatusSchema,
  UpdateUserStatusDto,
  UpdateUserStatusResult,
  PhoneVerificationSettingResponse,
  updatePhoneVerificationRequiredSchema,
  UpdatePhoneVerificationRequiredDto,
  updateVerificationEnabledSchema,
  UpdateVerificationEnabledDto,
  reviewKycVerificationSchema,
  ReviewKycVerificationDto,
  togglePremiumSchema,
  TogglePremiumDto,
  deleteUserSchema,
  DeleteUserDto,
  updatePricingSchema,
  UpdatePricingDto,
  monthlyRevenueQuerySchema,
  MonthlyRevenueQuery,
  recentTransactionsQuerySchema,
  RecentTransactionsQuery,
} from '@mezzo/shared-types';
import { CurrentUser } from '../platform/common/decorators/current-user.decorator';
import { Roles } from '../platform/common/decorators/roles.decorator';
import { AuthenticatedUser } from '../platform/common/types/authenticated-user';
import { ZodValidationPipe } from '../platform/common/pipes/zod-validation.pipe';
import { UserRole } from '../platform/identity/users/entities/user-role.enum';
import { DisputeState } from '../escrow/disputes/entities/dispute-state.enum';
import { EscrowState } from '../escrow/escrow/entities/escrow-state.enum';
import { KycVerificationStatus } from '../platform/identity/kyc/entities/kyc-verification-status.enum';
import { PayoutStatus } from '../platform/payments/entities/payout-status.enum';
import { PaymentIntentStatus } from '../platform/payments/entities/payment-intent-status.enum';
import { ReconciliationReport } from '../platform/ledger/reconciliation.service';
import { ProviderFloatReport } from '../platform/payments/provider-float.service';
import { VerificationSubmissionStatus } from '../charge/database/entities/verification-submission.entity';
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
} from './dto/admin-response';
import {
  overrideKycTierSchema,
  OverrideKycTierDto,
  postAdjustmentSchema,
  PostAdjustmentDto,
  updateWhatsappTransactionalEnabledSchema,
  UpdateWhatsappTransactionalEnabledDto,
  creditUserAccountSchema,
  CreditUserAccountDto,
  updateUserNicknameSchema,
  UpdateUserNicknameDto,
} from './dto/admin.schemas';
import { WhatsappTransactionalSettingsResponse } from './dto/admin-response';

@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('disputes')
  @Roles(UserRole.ARBITER, UserRole.ADMIN)
  async listDisputes(@Query('state') state?: DisputeState): Promise<AdminDisputeSummaryResponse[]> {
    return this.adminService.listDisputes(state);
  }

  @Get('disputes/:id')
  @Roles(UserRole.ARBITER, UserRole.ADMIN)
  async getDisputePacket(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<AdminDisputePacketResponse> {
    return this.adminService.getDisputePacket(id, currentUser);
  }

  @Get('ledger/postings')
  @Roles(UserRole.ADMIN)
  async listPostings(@Query('correlationId') correlationId: string): Promise<LedgerPostingResponse[]> {
    return this.adminService.listPostingsByCorrelationId(correlationId);
  }

  @Get('ledger/entries')
  @Roles(UserRole.ADMIN)
  async listEntries(
    @Query('accountRef') accountRef: string,
    @Query('limit') limit?: string,
  ): Promise<LedgerEntryResponse[]> {
    return this.adminService.listEntriesByAccountRef(accountRef, limit ? Number(limit) : undefined);
  }

  @Get('ledger/reconciliation')
  @Roles(UserRole.ADMIN)
  async getReconciliation(): Promise<ReconciliationReport> {
    return this.adminService.getReconciliationStatus();
  }

  @Get('payments/provider-float')
  @Roles(UserRole.ADMIN)
  async getProviderFloat(): Promise<ProviderFloatReport[]> {
    return this.adminService.getProviderFloat();
  }

  @Post('ledger/adjustments')
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.ADMIN)
  async postAdjustment(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(postAdjustmentSchema)) dto: PostAdjustmentDto,
  ): Promise<LedgerPostingResponse> {
    return this.adminService.postAdjustment(currentUser.id, dto);
  }

  @Get('kyc/queue')
  @Roles(UserRole.ADMIN)
  async listKycQueue(@Query('status') status?: KycVerificationStatus): Promise<AdminKycVerificationResponse[]> {
    return this.adminService.listKycQueue(status);
  }

  @Post('kyc/users/:userId/tier')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async overrideKycTier(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(overrideKycTierSchema)) dto: OverrideKycTierDto,
  ): Promise<{ before: string; after: string }> {
    return this.adminService.overrideKycTier(currentUser.id, userId, dto);
  }

  @Post('kyc/verifications/:id/approve')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async approveKycVerification(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(reviewKycVerificationSchema)) dto: ReviewKycVerificationDto,
  ): Promise<AdminKycVerificationResponse> {
    return this.adminService.approveKycVerification(currentUser.id, id, dto);
  }

  @Post('kyc/verifications/:id/reject')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async rejectKycVerification(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(reviewKycVerificationSchema)) dto: ReviewKycVerificationDto,
  ): Promise<AdminKycVerificationResponse> {
    return this.adminService.rejectKycVerification(currentUser.id, id, dto);
  }

  @Get('users')
  @Roles(UserRole.ADMIN)
  async listUsers(
    @Query(new ZodValidationPipe(adminUserListQuerySchema)) query: AdminUserListQuery,
  ): Promise<AdminUserListResponse> {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  @Roles(UserRole.ADMIN)
  async getUserDetail(@Param('id') id: string): Promise<AdminUserDetailResponse> {
    return this.adminService.getUserDetail(id);
  }

  @Patch('users/:id/role')
  @Roles(UserRole.ADMIN)
  async updateUserRole(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateUserRoleSchema)) dto: UpdateUserRoleDto,
  ): Promise<UpdateUserRoleResult> {
    return this.adminService.updateUserRole(currentUser.id, id, dto);
  }

  @Patch('users/:id/status')
  @Roles(UserRole.ADMIN)
  async updateUserStatus(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateUserStatusSchema)) dto: UpdateUserStatusDto,
  ): Promise<UpdateUserStatusResult> {
    return this.adminService.updateUserStatus(currentUser.id, id, dto);
  }

  @Patch('users/:id/nickname')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async updateUserNickname(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateUserNicknameSchema)) dto: UpdateUserNicknameDto,
  ): Promise<{ nickname: string | null }> {
    return this.adminService.updateNickname(currentUser.id, id, dto.nickname);
  }

  @Patch('users/:id/verify-email')
  @Roles(UserRole.ADMIN)
  async verifyUserEmail(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<{ emailVerifiedAt: Date }> {
    return this.adminService.verifyUserEmail(currentUser.id, id);
  }

  @Patch('users/:id/premium')
  @Roles(UserRole.ADMIN)
  async toggleUserPremium(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(togglePremiumSchema)) dto: TogglePremiumDto,
  ): Promise<{ isPremium: boolean }> {
    return this.adminService.toggleUserPremium(currentUser.id, id, dto.isPremium);
  }

  @Delete('users/:id')
  @Roles(UserRole.ADMIN)
  async deleteUser(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(deleteUserSchema)) dto: DeleteUserDto,
  ): Promise<{ status: string }> {
    return this.adminService.deleteUser(currentUser.id, id, dto.reason);
  }

  @Get('waitlist')
  @Roles(UserRole.ADMIN)
  async listWaitlist(
    @Query(new ZodValidationPipe(adminWaitlistListQuerySchema)) query: AdminWaitlistListQuery,
  ): Promise<AdminWaitlistListResponse> {
    return this.adminService.listWaitlist(query);
  }

  @Get('audit')
  @Roles(UserRole.ADMIN)
  async listAuditEvents(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
  ): Promise<AuditEventResponse[]> {
    return this.adminService.listAuditEvents(entityType, entityId);
  }

  @Get('escrows')
  @Roles(UserRole.ADMIN)
  async listEscrows(@Query('state') state?: EscrowState): Promise<AdminEscrowResponse[]> {
    return this.adminService.listEscrows(state);
  }

  @Get('escrows/at-risk')
  @Roles(UserRole.ADMIN)
  async listAtRisk(): Promise<AdminRiskItemResponse[]> {
    return this.adminService.listAtRisk();
  }

  @Post('escrows/:id/force-release')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async forceReleaseEscrow(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminActionReasonSchema)) dto: AdminActionReasonDto,
  ): Promise<AdminEscrowResponse> {
    return this.adminService.forceReleaseEscrow(currentUser.id, id, dto.reason);
  }

  @Post('escrows/:id/force-refund')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async forceRefundEscrow(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminActionReasonSchema)) dto: AdminActionReasonDto,
  ): Promise<AdminEscrowResponse> {
    return this.adminService.forceRefundEscrow(currentUser.id, id, dto.reason);
  }

  @Get('payouts')
  @Roles(UserRole.ADMIN)
  async listPayouts(@Query('status') status?: PayoutStatus): Promise<AdminPayoutResponse[]> {
    return this.adminService.listPayouts(status);
  }

  @Post('payouts/:id/retry')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async retryPayout(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminActionReasonSchema)) dto: AdminActionReasonDto,
  ): Promise<AdminPayoutResponse> {
    return this.adminService.retryPayout(currentUser.id, id, dto.reason);
  }

  @Get('payment-intents')
  @Roles(UserRole.ADMIN)
  async listPaymentIntents(
    @Query('status') status?: PaymentIntentStatus,
  ): Promise<AdminPaymentIntentResponse[]> {
    return this.adminService.listPaymentIntents(status);
  }

  @Post('payment-intents/:id/resolve-quarantine')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async resolvePaymentIntentQuarantine(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminActionReasonSchema)) dto: AdminActionReasonDto,
  ): Promise<AdminPaymentIntentResponse> {
    return this.adminService.resolvePaymentIntentQuarantine(currentUser.id, id, dto.reason);
  }

  @Post('chat/messages/:id/hide')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async hideChatMessage(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminActionReasonSchema)) dto: AdminActionReasonDto,
  ): Promise<HideChatMessageResponse> {
    return this.adminService.hideChatMessage(currentUser.id, id, dto.reason);
  }

  @Get('settings')
  @Roles(UserRole.ADMIN)
  async getSettings(): Promise<PlatformSettingsResponse> {
    return this.adminService.getPlatformSettings();
  }

  @Post('settings/verification')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async setVerificationEnabled(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateVerificationEnabledSchema)) dto: UpdateVerificationEnabledDto,
  ): Promise<PlatformSettingsResponse> {
    return this.adminService.setVerificationEnabled(currentUser.id, dto);
  }

  @Get('settings/phone-verification')
  @Roles(UserRole.ADMIN)
  async getPhoneVerificationSetting(): Promise<PhoneVerificationSettingResponse> {
    return this.adminService.getPhoneVerificationSetting();
  }

  @Post('settings/phone-verification')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async setPhoneVerificationRequired(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(updatePhoneVerificationRequiredSchema))
    dto: UpdatePhoneVerificationRequiredDto,
  ): Promise<PhoneVerificationSettingResponse> {
    return this.adminService.setPhoneVerificationRequired(currentUser.id, dto);
  }

  @Get('settings/whatsapp-transactional')
  @Roles(UserRole.ADMIN)
  async getWhatsappTransactionalSetting(): Promise<WhatsappTransactionalSettingsResponse> {
    return this.adminService.getWhatsappTransactionalSetting();
  }

  @Post('settings/whatsapp-transactional')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async setWhatsappTransactionalEnabled(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateWhatsappTransactionalEnabledSchema))
    dto: UpdateWhatsappTransactionalEnabledDto,
  ): Promise<WhatsappTransactionalSettingsResponse> {
    return this.adminService.setWhatsappTransactionalEnabled(currentUser.id, dto);
  }

  @Get('charge/rentals/overdue')
  @Roles(UserRole.ADMIN)
  async listOverdueRentals() {
    return this.adminService.listOverdueRentals();
  }

  @Get('charge/rentals/unreturned')
  @Roles(UserRole.ADMIN)
  async listUnreturnedRentals() {
    return this.adminService.listUnreturnedRentals();
  }

  @Get('charge/shops/revenue')
  @Roles(UserRole.ADMIN)
  async listShopRevenue() {
    return this.adminService.listShopRevenue();
  }

  @Get('charge/verifications')
  @Roles(UserRole.ADMIN)
  async listVerificationQueue(@Query('status') status?: string) {
    const validStatus = status
      ? (status.toUpperCase() as VerificationSubmissionStatus)
      : undefined;
    return this.adminService.listVerificationQueue(validStatus);
  }

  @Get('charge/verifications/:id')
  @Roles(UserRole.ADMIN)
  async getVerification(@Param('id') id: string) {
    return this.adminService.getVerification(id);
  }

  @Post('charge/verifications/:id/approve')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async approveChargeVerification(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminActionReasonSchema)) dto: AdminActionReasonDto,
  ) {
    return this.adminService.approveVerification(currentUser.id, id, dto.reason);
  }

  @Post('charge/verifications/:id/reject')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async rejectChargeVerification(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminActionReasonSchema)) dto: AdminActionReasonDto,
  ) {
    return this.adminService.rejectVerification(currentUser.id, id, dto.reason);
  }

  @Get('dashboard/statistics')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async getDashboardStatistics() {
    return this.adminService.getDashboardStatistics();
  }

  @Get('dashboard/revenue/monthly')
  @Roles(UserRole.ADMIN)
  async getMonthlyRevenue(
    @Query(new ZodValidationPipe(monthlyRevenueQuerySchema)) query: MonthlyRevenueQuery,
  ) {
    return this.adminService.getMonthlyRevenue(query.months);
  }

  @Get('dashboard/revenue/daily')
  @Roles(UserRole.ADMIN)
  async getDailyRevenue() {
    return this.adminService.getDailyRevenue(true);
  }

  @Get('dashboard/transactions/recent')
  @Roles(UserRole.ADMIN)
  async getRecentTransactions(
    @Query(new ZodValidationPipe(recentTransactionsQuerySchema)) query: RecentTransactionsQuery,
  ) {
    return this.adminService.getRecentTransactions(query.limit);
  }

  @Get('dashboard/revenue/by-type')
  @Roles(UserRole.ADMIN)
  async getRevenueByType() {
    return this.adminService.getRevenueByType();
  }

  @Post('users/:id/credit')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN)
  async creditUserAccount(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(creditUserAccountSchema)) dto: CreditUserAccountDto,
  ) {
    return this.adminService.creditUserAccount(currentUser.id, id, dto);
  }

  @Get('charge/pricing')
  @Roles(UserRole.ADMIN)
  async getChargePricing() {
    const pricing = await this.adminService.getCurrentPricing();
    return {
      id: pricing.id,
      base_rate_amount: Number(pricing.baseRateAmount),
      base_rate_currency: pricing.baseRateCurrency,
      hourly_overage_amount: Number(pricing.hourlyOverageAmount),
      max_overage_amount: Number(pricing.maxOverageAmount),
      rental_duration_ms: Number(pricing.rentalDurationMs),
      effective_from: pricing.effectiveFrom.toISOString(),
      created_by: pricing.createdBy,
      created_at: pricing.createdAt.toISOString(),
    };
  }

  @Put('charge/pricing')
  @Roles(UserRole.ADMIN)
  async updateChargePricing(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(updatePricingSchema)) dto: UpdatePricingDto,
  ) {
    const pricing = await this.adminService.updatePricing(currentUser.id, dto);
    return {
      id: pricing.id,
      base_rate_amount: Number(pricing.baseRateAmount),
      base_rate_currency: pricing.baseRateCurrency,
      hourly_overage_amount: Number(pricing.hourlyOverageAmount),
      max_overage_amount: Number(pricing.maxOverageAmount),
      rental_duration_ms: Number(pricing.rentalDurationMs),
      effective_from: pricing.effectiveFrom.toISOString(),
      created_by: pricing.createdBy,
      created_at: pricing.createdAt.toISOString(),
    };
  }
}

