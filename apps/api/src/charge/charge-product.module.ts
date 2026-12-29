import { Module } from '@nestjs/common';
import { ShopsModule } from './shops/shops.module';
import { CustomersModule } from './customers/customers.module';
import { RentalsModule } from './rentals/rentals.module';
import { StaffCashModule } from './staff-cash/staff-cash.module';
import { AccessoriesModule } from './accessories/accessories.module';
import { PowerbanksModule } from './powerbanks/powerbanks.module';
import { DeviceChargingModule } from './device-charging/device-charging.module';

@Module({
  imports: [
    ShopsModule,
    CustomersModule,
    RentalsModule,
    AccessoriesModule,
    PowerbanksModule,
    StaffCashModule,
    DeviceChargingModule,
  ],
})
export class ChargeProductModule {}
