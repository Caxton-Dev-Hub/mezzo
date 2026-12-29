import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../../platform/audit/audit.module';
import { UsersModule } from '../../platform/identity/users/users.module';
import { LedgerModule } from '../../platform/ledger/ledger.module';
import { DeviceChargingPayment } from '../database/entities/device-charging-payment.entity';
import { DeviceChargingPrice } from '../database/entities/device-charging-price.entity';
import { ShopsModule } from '../shops/shops.module';
import { DeviceChargingController } from './device-charging.controller';
import { DeviceChargingService } from './device-charging.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([DeviceChargingPrice, DeviceChargingPayment]),
    AuditModule,
    LedgerModule,
    ShopsModule,
    UsersModule,
  ],
  providers: [DeviceChargingService],
  controllers: [DeviceChargingController],
})
export class DeviceChargingModule {}
