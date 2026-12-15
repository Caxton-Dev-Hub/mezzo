import { Module } from '@nestjs/common';
import { ShopsModule } from './shops/shops.module';
import { RentalsModule } from './rentals/rentals.module';
import { AccessoriesModule } from './accessories/accessories.module';
import { PowerbanksModule } from './powerbanks/powerbanks.module';

@Module({
  imports: [ShopsModule, RentalsModule, AccessoriesModule, PowerbanksModule],
})
export class ChargeProductModule {}
