import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PowerbanksService } from './powerbanks.service';
import { Roles } from '../../platform/common/decorators/roles.decorator';
import { Public } from '../../platform/common/decorators/public.decorator';
import { ZodValidationPipe } from '../../platform/common/pipes/zod-validation.pipe';
import { UuidValidationPipe } from '../../platform/common/pipes/uuid-validation.pipe';
import { ShopAccessGuard, RequireShopAccess } from '../guards/shop-access.guard';
import { CurrentUser } from '../../platform/common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import {
  createPowerbankSchema,
  CreatePowerbankDto,
} from './dto/powerbanks.schemas';
import {
  PowerbankDetailResponse,
  PowerbankListResponse,
  toPowerbankDetailResponse,
} from './dto/powerbanks-response';

@Controller('powerbanks')
export class PowerbanksController {
  constructor(private readonly powerbanksService: PowerbanksService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async createPowerbank(
    @Body(new ZodValidationPipe(createPowerbankSchema)) dto: CreatePowerbankDto,
  ): Promise<PowerbankDetailResponse> {
    const powerbank = await this.powerbanksService.createPowerbank(dto);
    return toPowerbankDetailResponse(powerbank);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async listPowerbanks(@Query('shopId') shopId?: string): Promise<PowerbankListResponse> {
    const powerbanks = await this.powerbanksService.listPowerbanks(shopId);
    return { items: powerbanks.map(toPowerbankDetailResponse) };
  }

  @Get('available')
  @Public()
  async listAvailablePowerbanks(@Query('shopId') shopId?: string): Promise<PowerbankListResponse> {
    const powerbanks = await this.powerbanksService.listAvailablePowerbanks(shopId);
    return { items: powerbanks.map(toPowerbankDetailResponse) };
  }

  @Patch(':id/mark-available')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @UseGuards(ShopAccessGuard)
  @RequireShopAccess({ source: 'param', field: 'id', resourceType: 'powerbank' })
  async markAvailable(
    @Param('id', UuidValidationPipe) id: string,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<PowerbankDetailResponse> {
    const powerbank = await this.powerbanksService.markAvailable(id, currentUser.id);
    return toPowerbankDetailResponse(powerbank);
  }

  @Patch(':id/mark-maintenance')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @UseGuards(ShopAccessGuard)
  @RequireShopAccess({ source: 'param', field: 'id', resourceType: 'powerbank' })
  async markMaintenance(
    @Param('id', UuidValidationPipe) id: string,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<PowerbankDetailResponse> {
    const powerbank = await this.powerbanksService.markMaintenance(id, currentUser.id);
    return toPowerbankDetailResponse(powerbank);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  async getPowerbank(@Param('id', UuidValidationPipe) id: string): Promise<PowerbankDetailResponse> {
    const powerbank = await this.powerbanksService.getPowerbank(id);
    return toPowerbankDetailResponse(powerbank);
  }

  @Patch(':id/mark-lost')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @UseGuards(ShopAccessGuard)
  @RequireShopAccess({ source: 'param', field: 'id', resourceType: 'powerbank' })
  async markLost(
    @Param('id', UuidValidationPipe) id: string,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<PowerbankDetailResponse> {
    const powerbank = await this.powerbanksService.markLost(id, currentUser.id);
    return toPowerbankDetailResponse(powerbank);
  }

  @Patch(':id/mark-unreturned')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @UseGuards(ShopAccessGuard)
  @RequireShopAccess({ source: 'param', field: 'id', resourceType: 'powerbank' })
  async markUnreturned(
    @Param('id', UuidValidationPipe) id: string,
    @CurrentUser() currentUser: AuthenticatedUser,
  ): Promise<PowerbankDetailResponse> {
    const powerbank = await this.powerbanksService.markUnreturned(id, currentUser.id);
    return toPowerbankDetailResponse(powerbank);
  }
}
