import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StaffAssignment } from '../database/entities/staff-assignment.entity';
import { UserRole } from '../../platform/identity/users/entities/user-role.enum';
import { Powerbank } from '../database/entities/powerbank.entity';

export const SHOP_ACCESS_KEY = 'shopAccess';

export interface ShopAccessConfig {
  source: 'param' | 'body' | 'query'; // Where to find shopId
  field: string; // Field name (e.g., 'shopId')
  resourceType?: 'powerbank' | 'rental' | 'accessory'; // If checking via related resource
}

export const RequireShopAccess = (config: ShopAccessConfig) =>
  Reflect.metadata(SHOP_ACCESS_KEY, config);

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
      return true; // No shop access check configured
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    // Admins have access to all shops
    if (user.role === UserRole.ADMIN) {
      return true;
    }

    // Staff must be assigned to the shop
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

    // Other roles don't have shop access
    throw new ForbiddenException('Insufficient permissions');
  }

  private async extractShopId(request: any, config: ShopAccessConfig): Promise<string | null> {
    let value: string | undefined;

    switch (config.source) {
      case 'param':
        value = request.params[config.field];
        break;
      case 'body':
        value = request.body[config.field];
        break;
      case 'query':
        value = request.query[config.field];
        break;
    }

    // If we have a direct shopId, return it
    if (value && config.field === 'shopId') {
      return value;
    }

    // If we're checking via a related resource, look it up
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
