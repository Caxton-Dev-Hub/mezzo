import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DisputeModule } from '../escrow/disputes/dispute.module';
import { ArbitrationModule } from '../escrow/arbitration/arbitration.module';
import { LedgerModule } from '../platform/ledger/ledger.module';
import { KycModule } from '../platform/identity/kyc/kyc.module';
import { UsersModule } from '../platform/identity/users/users.module';
import { AuditModule } from '../platform/audit/audit.module';
import { EscrowModule } from '../escrow/escrow/escrow.module';
import { PaymentsModule } from '../platform/payments/payments.module';
import { NotificationsModule } from '../platform/notifications/notifications.module';
import { SettingsModule } from '../platform/settings/settings.module';
import { WaitlistModule } from '../escrow/waitlist/waitlist.module';
import { ChatModule } from '../escrow/chat/chat.module';
import { AuthModule } from '../platform/identity/auth/auth.module';
import { CustomersModule } from '../charge/customers/customers.module';
import { ShopsModule } from '../charge/shops/shops.module';
import { RentalsModule } from '../charge/rentals/rentals.module';
import { AccessoriesModule } from '../charge/accessories/accessories.module';
import { Rental } from '../charge/database/entities/rental.entity';
import { RentalPricing } from '../charge/database/entities/rental-pricing.entity';
import { AccessorySale } from '../charge/database/entities/accessory-sale.entity';
import { LedgerEntry } from '../platform/database/entities/ledger-entry.entity';
import { LedgerPosting } from '../platform/database/entities/ledger-posting.entity';
import { Powerbank } from '../charge/database/entities/powerbank.entity';
import { User } from '../platform/database/entities/user.entity';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Rental,
      RentalPricing,
      AccessorySale,
      LedgerEntry,
      LedgerPosting,
      Powerbank,
      User,
    ]),
    DisputeModule,
    ArbitrationModule,
    LedgerModule,
    KycModule,
    UsersModule,
    AuditModule,
    EscrowModule,
    PaymentsModule,
    NotificationsModule,
    SettingsModule,
    WaitlistModule,
    ChatModule,
    AuthModule,
    ShopsModule,
    CustomersModule,
    RentalsModule,
    AccessoriesModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
