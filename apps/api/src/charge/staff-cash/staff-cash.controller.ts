import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import {
  CashTopupDto,
  CashTopupResponse,
  cashTopupSchema,
  ConfirmCashHandoverDto,
  confirmCashHandoverSchema,
  SetStaffCashLimitDto,
  setStaffCashLimitSchema,
  StaffCashDetail,
  StaffCashSummary,
} from '@mezzo/shared-types';
import { CurrentUser } from '../../platform/common/decorators/current-user.decorator';
import { Roles } from '../../platform/common/decorators/roles.decorator';
import { UuidValidationPipe } from '../../platform/common/pipes/uuid-validation.pipe';
import { ZodValidationPipe } from '../../platform/common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { StaffCashService } from './staff-cash.service';

@Controller('staff-cash')
export class StaffCashController {
  constructor(private readonly staffCashService: StaffCashService) {}

  @Post('topups')
  @Roles(UserRole.STAFF)
  topUp(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(cashTopupSchema)) dto: CashTopupDto,
  ): Promise<CashTopupResponse> {
    return this.staffCashService.topUp(currentUser.id, dto);
  }

  @Get('me')
  @Roles(UserRole.STAFF)
  getOwn(@CurrentUser() currentUser: AuthenticatedUser): Promise<StaffCashDetail> {
    return this.staffCashService.getDetail(currentUser.id);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  list(): Promise<StaffCashSummary[]> {
    return this.staffCashService.list();
  }

  @Get(':staffId')
  @Roles(UserRole.ADMIN)
  getDetail(@Param('staffId', UuidValidationPipe) staffId: string): Promise<StaffCashDetail> {
    return this.staffCashService.getDetail(staffId);
  }

  @Put(':staffId/limit')
  @Roles(UserRole.ADMIN)
  setLimit(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('staffId', UuidValidationPipe) staffId: string,
    @Body(new ZodValidationPipe(setStaffCashLimitSchema)) dto: SetStaffCashLimitDto,
  ): Promise<StaffCashDetail> {
    return this.staffCashService.setLimit(currentUser.id, staffId, dto);
  }

  @Post(':staffId/handovers')
  @Roles(UserRole.ADMIN)
  confirmHandover(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('staffId', UuidValidationPipe) staffId: string,
    @Body(new ZodValidationPipe(confirmCashHandoverSchema)) dto: ConfirmCashHandoverDto,
  ): Promise<StaffCashDetail> {
    return this.staffCashService.confirmHandover(currentUser.id, staffId, dto);
  }
}
