import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Powerbank } from '../database/entities/powerbank.entity';
import { StaffAssignment } from '../database/entities/staff-assignment.entity';
import { AuditModule } from '../../platform/audit/audit.module';
import { RentalsModule } from '../rentals/rentals.module';
import { ShopsModule } from '../shops/shops.module';
import { ShopAccessGuard } from '../guards/shop-access.guard';
import { PowerbanksService } from './powerbanks.service';
import { PowerbanksController } from './powerbanks.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Powerbank, StaffAssignment]),
    AuditModule,
    RentalsModule,
    ShopsModule,
  ],
  providers: [PowerbanksService, ShopAccessGuard],
  controllers: [PowerbanksController],
  exports: [PowerbanksService],
})
export class PowerbanksModule {}
