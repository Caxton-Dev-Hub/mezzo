import { Module } from '@nestjs/common';
import { ShopsModule } from './shops/shops.module';
import { CustomersModule } from './customers/customers.module';
import { RentalsModule } from './rentals/rentals.module';
import { StaffCashModule } from './staff-cash/staff-cash.module';
import { AccessoriesModule } from './accessories/accessories.module';
import { PowerbanksModule } from './powerbanks/powerbanks.module';

@Module({
  imports: [ShopsModule, CustomersModule, RentalsModule, AccessoriesModule, PowerbanksModule, StaffCashModule],
})
export class ChargeProductModule {}
