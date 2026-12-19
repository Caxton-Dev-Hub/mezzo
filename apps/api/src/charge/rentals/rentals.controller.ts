import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { Roles } from '../../platform/common/decorators/roles.decorator';
import { CurrentUser } from '../../platform/common/decorators/current-user.decorator';
import { Public } from '../../platform/common/decorators/public.decorator';
import { ZodValidationPipe } from '../../platform/common/pipes/zod-validation.pipe';
import { UuidValidationPipe } from '../../platform/common/pipes/uuid-validation.pipe';
import { OperationRateLimitGuard, RateLimit } from '../../platform/common/guards/operation-rate-limit.guard';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { RentalsService } from './rentals.service';
import { PricingService } from './pricing.service';
import {
  CheckoutDto,
  checkoutSchema,
  MarkUnreturnedDto,
  markUnreturnedSchema,
  ChargeReplacementDto,
  chargeReplacementSchema,
  ReverseReplacementDto,
  reverseReplacementSchema,
} from './dto/rentals.schemas';
import { RentalRequirements, UnreturnedRental } from '@mezzo/shared-types';
import {
  CheckoutResponse,
  RentalListResponse,
  RentalDetailResponse,
  toRentalDetailResponse,
} from './dto/rentals-response';

@Controller('rentals')
export class RentalsController {
  constructor(
    private readonly rentalsService: RentalsService,
    private readonly pricingService: PricingService,
  ) {}

  @Post('checkout')
  @UseGuards(OperationRateLimitGuard)
  @RateLimit({
    points: 5,
    duration: 60,
    keyPrefix: 'checkout',
    blockDuration: 300,
  })
  @HttpCode(HttpStatus.CREATED)
  async checkout(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(checkoutSchema)) dto: CheckoutDto,
  ): Promise<CheckoutResponse> {
    const rental = await this.rentalsService.checkout(user, dto);
    return { rental: toRentalDetailResponse(rental) };
  }

  @Public()
  @Get('pricing')
  async getPublicPricing() {
    const pricing = await this.pricingService.getActivePricing();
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

  @Get('requirements')
  getRequirements(@CurrentUser() user: AuthenticatedUser): Promise<RentalRequirements> {
    return this.rentalsService.getRequirements(user.id);
  }

  @Post(':id/checkin')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @UseGuards(OperationRateLimitGuard)
  @RateLimit({
    points: 10,
    duration: 60,
    keyPrefix: 'checkin',
  })
  @HttpCode(HttpStatus.OK)
  async checkin(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidValidationPipe) rentalId: string,
  ): Promise<RentalDetailResponse> {
    const rental = await this.rentalsService.checkin(rentalId, user);
    return toRentalDetailResponse(rental);
  }

  @Get()
  async listRentals(@CurrentUser() user: AuthenticatedUser): Promise<RentalListResponse> {
    const rentals = await this.rentalsService.listRentals(user);
    return { rentals: rentals.map(toRentalDetailResponse) };
  }

  @Get('unreturned')
  @Roles(UserRole.ADMIN)
  listUnreturned(): Promise<UnreturnedRental[]> {
    return this.rentalsService.listUnreturned();
  }

  @Get(':id')
  async getRental(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidValidationPipe) id: string,
  ): Promise<RentalDetailResponse> {
    const rental = await this.rentalsService.getRental(id, user);
    return toRentalDetailResponse(rental);
  }

  @Post(':id/mark-unreturned')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @HttpCode(HttpStatus.OK)
  async markUnreturned(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidValidationPipe) rentalId: string,
    @Body(new ZodValidationPipe(markUnreturnedSchema)) dto: MarkUnreturnedDto,
  ): Promise<RentalDetailResponse> {
    const rental = await this.rentalsService.markUnreturned(rentalId, user, dto.reason);
    return toRentalDetailResponse(rental);
  }

  @Post(':id/charge-replacement')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async chargeReplacement(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidValidationPipe) rentalId: string,
    @Body(new ZodValidationPipe(chargeReplacementSchema)) dto: ChargeReplacementDto,
  ): Promise<void> {
    await this.rentalsService.chargeReplacement(rentalId, user.id, dto.reason);
  }

  @Post(':id/reverse-replacement')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async reverseReplacement(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') rentalId: string,
    @Body(new ZodValidationPipe(reverseReplacementSchema)) dto: ReverseReplacementDto,
  ): Promise<void> {
    await this.rentalsService.reverseReplacement(rentalId, user.id, dto.reason);
  }
}
