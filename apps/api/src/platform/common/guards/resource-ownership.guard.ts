import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Rental } from '../../../charge/database/entities/rental.entity';
import { UserRole } from '../../identity/users/entities/user-role.enum';

export const RESOURCE_OWNERSHIP_KEY = 'resourceOwnership';

export interface ResourceOwnershipConfig {
  entity: 'rental' | 'escrow' | 'dispute';
  paramName?: string; // defaults to 'id'
  allowRoles?: UserRole[]; // roles that bypass ownership check
}

export const CheckResourceOwnership = (config: ResourceOwnershipConfig) =>
  Reflect.metadata(RESOURCE_OWNERSHIP_KEY, config);

@Injectable()
export class ResourceOwnershipGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    @InjectRepository(Rental)
    private rentalsRepo: Repository<Rental>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.reflector.get<ResourceOwnershipConfig>(
      RESOURCE_OWNERSHIP_KEY,
      context.getHandler(),
    );

    if (!config) {
      return true; // No ownership check configured
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    
    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    // Allow bypass for specified roles
    if (config.allowRoles && config.allowRoles.includes(user.role)) {
      return true;
    }

    const paramName = config.paramName || 'id';
    const resourceId = request.params[paramName];

    if (!resourceId) {
      throw new ForbiddenException('Resource ID required');
    }

    // Check ownership based on entity type
    switch (config.entity) {
      case 'rental':
        return this.checkRentalOwnership(resourceId, user.id);
      default:
        throw new Error(`Ownership check not implemented for entity: ${config.entity}`);
    }
  }

  private async checkRentalOwnership(rentalId: string, userId: string): Promise<boolean> {
    const rental = await this.rentalsRepo.findOne({
      where: { id: rentalId },
      select: ['userId'],
    });

    if (!rental) {
      throw new ForbiddenException('Resource not found');
    }

    if (rental.userId !== userId) {
      throw new ForbiddenException('You do not have access to this resource');
    }

    return true;
  }
}
