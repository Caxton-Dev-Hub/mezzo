import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StaffAssignment } from '../database/entities/staff-assignment.entity';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { AuthenticatedUser } from '../../platform/common/types/authenticated-user';
import { Powerbank } from '../database/entities/powerbank.entity';

export const SHOP_ACCESS_KEY = 'shopAccess';

export interface ShopAccessConfig {
  source: 'param' | 'body' | 'query';
  field: string;
  resourceType?: 'powerbank' | 'rental' | 'accessory';
}

export const RequireShopAccess = (config: ShopAccessConfig) =>
  Reflect.metadata(SHOP_ACCESS_KEY, config);

interface ShopAccessRequest {
  user?: AuthenticatedUser;
  params: Record<string, unknown>;
  query: Record<string, unknown>;
  body?: Record<string, unknown>;
}

@Injectable()
export class ShopAccessGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    @InjectRepository(StaffAssignment)
    private staffAssignmentsRepo: Repository<StaffAssignment>,
    @InjectRepository(Powerbank)
    private powerbanksRepo: Repository<Powerbank>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.reflector.get<ShopAccessConfig>(SHOP_ACCESS_KEY, context.getHandler());

    if (!config) {
      return true;
    }

    const request = context.switchToHttp().getRequest<ShopAccessRequest>();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    if (user.role === UserRole.ADMIN) {
      return true;
    }

    if (user.role === UserRole.STAFF) {
      const shopId = await this.extractShopId(request, config);

      if (!shopId) {
        throw new ForbiddenException('Shop ID required');
      }

      const assignment = await this.staffAssignmentsRepo.findOne({
        where: {
          userId: user.id,
          shopId: shopId,
        },
      });

      if (!assignment) {
        throw new ForbiddenException('You do not have access to this shop');
      }

      return true;
    }

    throw new ForbiddenException('Insufficient permissions');
  }

  private async extractShopId(request: ShopAccessRequest, config: ShopAccessConfig): Promise<string | null> {
    const fields = {
      param: request.params,
      body: request.body,
      query: request.query,
    }[config.source];
    const field = fields?.[config.field];
    const value = typeof field === 'string' ? field : undefined;

    if (value && config.field === 'shopId') {
      return value;
    }

    if (config.resourceType && value) {
      return this.getShopIdFromResource(config.resourceType, value);
    }

    return null;
  }

  private async getShopIdFromResource(
    resourceType: string,
    resourceId: string,
  ): Promise<string | null> {
    switch (resourceType) {
      case 'powerbank': {
        const powerbank = await this.powerbanksRepo.findOne({
          where: { id: resourceId },
          select: ['shopId'],
        });
        return powerbank?.shopId || null;
      }
      default:
        return null;
    }
  }
}
