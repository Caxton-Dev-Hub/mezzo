import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../../platform/audit/audit.module';
import { User } from '../../platform/database/entities/user.entity';
import { UsersModule } from '../../platform/identity/users/users.module';
import { LedgerModule } from '../../platform/ledger/ledger.module';
import { NotificationsModule } from '../../platform/notifications/notifications.module';
import { CashHandover } from '../database/entities/cash-handover.entity';
import { CashTopup } from '../database/entities/cash-topup.entity';
import { StaffCashLimit } from '../database/entities/staff-cash-limit.entity';
import { RentalsModule } from '../rentals/rentals.module';
import { ShopsModule } from '../shops/shops.module';
import { StaffCashController } from './staff-cash.controller';
import { StaffCashService } from './staff-cash.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([StaffCashLimit, CashTopup, CashHandover, User]),
    AuditModule,
    LedgerModule,
    NotificationsModule,
    RentalsModule,
    ShopsModule,
    UsersModule,
  ],
  providers: [StaffCashService],
  controllers: [StaffCashController],
})
export class StaffCashModule {}
