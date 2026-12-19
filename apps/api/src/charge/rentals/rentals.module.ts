import { Module, OnModuleInit } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Rental } from '../database/entities/rental.entity';
import { RentalCharge } from '../database/entities/rental-charge.entity';
import { RentalPricing } from '../database/entities/rental-pricing.entity';
import { Powerbank } from '../database/entities/powerbank.entity';
import { OutstandingBalance } from '../database/entities/outstanding-balance.entity';
import { VerificationSubmission } from '../database/entities/verification-submission.entity';
import { User } from '../../platform/database/entities/user.entity';
import { LedgerModule } from '../../platform/ledger/ledger.module';
import { AuditModule } from '../../platform/audit/audit.module';
import { ShopsModule } from '../shops/shops.module';
import { SettingsModule } from '../../platform/settings/settings.module';
import { UsersModule } from '../../platform/identity/users/users.module';
import { PaymentsModule } from '../../platform/payments/payments.module';
import { RentalsService } from './rentals.service';
import { RentalsController } from './rentals.controller';
import { OverdueAccrualProcessor } from './overdue-accrual.processor';
import { PricingService } from './pricing.service';
import { OutstandingBalanceHandler } from './outstanding-balance.handler';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Rental,
      RentalCharge,
      RentalPricing,
      Powerbank,
      OutstandingBalance,
      VerificationSubmission,
      User,
    ]),
    BullModule.registerQueue({ name: 'rental-accrual' }),
    LedgerModule,
    AuditModule,
    ShopsModule,
    SettingsModule,
    UsersModule,
    PaymentsModule,
  ],
  providers: [RentalsService, PricingService, OverdueAccrualProcessor, OutstandingBalanceHandler],
  controllers: [RentalsController],
  exports: [RentalsService, PricingService],
})
export class RentalsModule implements OnModuleInit {
  constructor(
    @InjectQueue('rental-accrual')
    private readonly rentalAccrualQueue: Queue,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.rentalAccrualQueue.add(
      'overdue-accrual',
      {},
      {
        repeat: {
          pattern: '0 * * * *',
        },
      },
    );
  }
}
