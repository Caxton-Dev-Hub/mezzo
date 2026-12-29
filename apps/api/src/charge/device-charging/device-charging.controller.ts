import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import {
  ChargeableDevice,
  chargeableDeviceSchema,
  DeviceChargingPaymentResponse,
  DeviceChargingPriceResponse,
  PayForDeviceChargingDto,
  payForDeviceChargingSchema,
  UpdateDeviceChargingPriceDto,
  updateDeviceChargingPriceSchema,
} from '@mezzo/shared-types';
import { CurrentUser } from '../../platform/common/decorators/current-user.decorator';
import { Roles } from '../../platform/common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../platform/common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { DeviceChargingService } from './device-charging.service';

@Controller('device-charging')
export class DeviceChargingController {
  constructor(private readonly deviceChargingService: DeviceChargingService) {}

  @Get('prices')
  listPrices(): Promise<DeviceChargingPriceResponse[]> {
    return this.deviceChargingService.listPrices();
  }

  @Put('prices/:device')
  @Roles(UserRole.ADMIN)
  updatePrice(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('device', new ZodValidationPipe(chargeableDeviceSchema)) device: ChargeableDevice,
    @Body(new ZodValidationPipe(updateDeviceChargingPriceSchema)) dto: UpdateDeviceChargingPriceDto,
  ): Promise<DeviceChargingPriceResponse> {
    return this.deviceChargingService.updatePrice(currentUser.id, device, dto);
  }

  @Post('payments')
  pay(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(payForDeviceChargingSchema)) dto: PayForDeviceChargingDto,
  ): Promise<DeviceChargingPaymentResponse> {
    return this.deviceChargingService.pay(currentUser.id, dto);
  }

  @Get('payments/me')
  listOwnPayments(
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<DeviceChargingPaymentResponse[]> {
    return this.deviceChargingService.listOwnPayments(currentUser.id);
  }

  @Get('payments')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  listShopPayments(
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<DeviceChargingPaymentResponse[]> {
    return this.deviceChargingService.listShopPayments(currentUser);
  }
}
