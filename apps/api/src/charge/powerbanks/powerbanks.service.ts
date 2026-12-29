import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, QueryFailedError } from 'typeorm';
import { Powerbank, PowerbankStatus } from '../database/entities/powerbank.entity';
import { AuditService } from '../../platform/audit/audit.service';
import { RentalsService } from '../rentals/rentals.service';
import { ShopsService } from '../shops/shops.service';
import {
  PowerbankNotFoundError,
  PowerbankNumberInUseError,
  PowerbankOnRentalError,
  InvalidPowerbankNumberError,
} from './powerbanks.errors';
import { CreatePowerbankDto } from './dto/powerbanks.schemas';

@Injectable()
export class PowerbanksService {
  constructor(
    @InjectRepository(Powerbank)
    private readonly powerbanks: Repository<Powerbank>,
    private readonly shopsService: ShopsService,
    private readonly auditService: AuditService,
    private readonly rentalsService: RentalsService,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async createPowerbank(dto: CreatePowerbankDto): Promise<Powerbank> {
    await this.shopsService.getShop(dto.shopId);

    const numberValue = parseInt(dto.number, 10);
    if (isNaN(numberValue) || numberValue < 1 || numberValue > 99) {
      throw new InvalidPowerbankNumberError(dto.number);
    }

    const powerbank = this.powerbanks.create({
      shopId: dto.shopId,
      number: dto.number,
      status: PowerbankStatus.AVAILABLE,
      replacementPriceAmount: '1500000',
      replacementPriceCurrency: 'NGN',
    });

    try {
      return await this.powerbanks.save(powerbank);
    } catch (error) {
      if (error instanceof QueryFailedError && error.message.includes('unique')) {
        throw new PowerbankNumberInUseError(dto.shopId, dto.number);
      }
      throw error;
    }
  }

  async listPowerbanks(shopId?: string): Promise<Powerbank[]> {
    return this.powerbanks.find({
      where: shopId ? { shopId } : {},
      order: { number: 'ASC' },
    });
  }

  async listAvailablePowerbanks(shopId?: string): Promise<Powerbank[]> {
    return this.powerbanks.find({
      where: shopId ? { shopId, status: PowerbankStatus.AVAILABLE } : { status: PowerbankStatus.AVAILABLE },
      order: { number: 'ASC' },
    });
  }

  async markAvailable(id: string, actorId: string): Promise<Powerbank> {
    const powerbank = await this.powerbanks.findOne({ where: { id } });
    if (!powerbank) {
      throw new PowerbankNotFoundError(id);
    }

    this.assertNotOnRental(powerbank);

    const previousStatus = powerbank.status;
    powerbank.status = PowerbankStatus.AVAILABLE;
    const updated = await this.powerbanks.save(powerbank);

    await this.auditService.record({
      actorId,
      action: 'powerbank.mark_available',
      entityType: 'Powerbank',
      entityId: id,
      before: { status: previousStatus, shopId: powerbank.shopId },
      after: { status: PowerbankStatus.AVAILABLE, shopId: powerbank.shopId },
    });

    return updated;
  }

  async markMaintenance(id: string, actorId: string): Promise<Powerbank> {
    const powerbank = await this.powerbanks.findOne({ where: { id } });
    if (!powerbank) {
      throw new PowerbankNotFoundError(id);
    }

    this.assertNotOnRental(powerbank);

    const previousStatus = powerbank.status;
    powerbank.status = PowerbankStatus.MAINTENANCE;
    const updated = await this.powerbanks.save(powerbank);

    await this.auditService.record({
      actorId,
      action: 'powerbank.mark_maintenance',
      entityType: 'Powerbank',
      entityId: id,
      before: { status: previousStatus, shopId: powerbank.shopId },
      after: { status: PowerbankStatus.MAINTENANCE, shopId: powerbank.shopId },
    });

    return updated;
  }

  async markLost(id: string, actorId: string): Promise<Powerbank> {
    return this.markMissing(id, actorId, PowerbankStatus.LOST, 'powerbank.mark_lost');
  }

  async markUnreturned(id: string, actorId: string): Promise<Powerbank> {
    return this.markMissing(id, actorId, PowerbankStatus.UNRETURNED, 'powerbank.mark_unreturned');
  }

  async getPowerbank(id: string): Promise<Powerbank> {
    const powerbank = await this.powerbanks.findOne({ where: { id } });
    if (!powerbank) {
      throw new PowerbankNotFoundError(id);
    }
    return powerbank;
  }

  private async markMissing(
    id: string,
    actorId: string,
    status: PowerbankStatus.LOST | PowerbankStatus.UNRETURNED,
    action: string,
  ): Promise<Powerbank> {
    return this.dataSource.transaction(async (manager) => {
      await this.rentalsService.closeForMissingPowerbank(id, actorId, manager);

      const powerbank = await manager.findOne(Powerbank, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!powerbank) {
        throw new PowerbankNotFoundError(id);
      }

      const previousStatus = powerbank.status;
      powerbank.status = status;
      const updated = await manager.save(Powerbank, powerbank);

      await this.auditService.record(
        {
          actorId,
          action,
          entityType: 'Powerbank',
          entityId: id,
          before: { status: previousStatus, shopId: powerbank.shopId },
          after: { status, shopId: powerbank.shopId },
        },
        manager,
      );

      return updated;
    });
  }

  private assertNotOnRental(powerbank: Powerbank): void {
    if (
      powerbank.status === PowerbankStatus.RENTED ||
      powerbank.status === PowerbankStatus.OVERDUE
    ) {
      throw new PowerbankOnRentalError(powerbank.id);
    }
  }
}
