import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import {
  CustomerIdentity,
  PresignCustomerPhotoDto,
  presignCustomerPhotoSchema,
  PresignCustomerPhotoResponse,
  SaveCustomerRecordDto,
  saveCustomerRecordSchema,
  SetPhoneWaiverDto,
  setPhoneWaiverSchema,
} from '@mezzo/shared-types';
import { CurrentUser } from '../../platform/common/decorators/current-user.decorator';
import { Roles } from '../../platform/common/decorators/roles.decorator';
import { UuidValidationPipe } from '../../platform/common/pipes/uuid-validation.pipe';
import { ZodValidationPipe } from '../../platform/common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { CustomersService } from './customers.service';

@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get(':userId')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  getIdentity(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', UuidValidationPipe) userId: string,
  ): Promise<CustomerIdentity> {
    return this.customersService.getIdentity(currentUser, userId);
  }

  @Post(':userId/photo/presign')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  presignPhoto(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', UuidValidationPipe) userId: string,
    @Body(new ZodValidationPipe(presignCustomerPhotoSchema)) dto: PresignCustomerPhotoDto,
  ): Promise<PresignCustomerPhotoResponse> {
    return this.customersService.presignPhoto(currentUser, userId, dto);
  }

  @Put(':userId/record')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  saveRecord(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', UuidValidationPipe) userId: string,
    @Body(new ZodValidationPipe(saveCustomerRecordSchema)) dto: SaveCustomerRecordDto,
  ): Promise<CustomerIdentity> {
    return this.customersService.saveRecord(currentUser, userId, dto);
  }

  @Put(':userId/phone-waiver')
  @Roles(UserRole.ADMIN)
  setPhoneWaiver(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Param('userId', UuidValidationPipe) userId: string,
    @Body(new ZodValidationPipe(setPhoneWaiverSchema)) dto: SetPhoneWaiverDto,
  ): Promise<CustomerIdentity> {
    return this.customersService.setPhoneWaiver(currentUser.id, userId, dto);
  }
}
