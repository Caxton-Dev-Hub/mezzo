import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../../platform/audit/audit.module';
import { UsersModule } from '../../platform/identity/users/users.module';
import { StorageModule } from '../../platform/storage/storage.module';
import { CustomerRecord } from '../database/entities/customer-record.entity';
import { PhoneVerificationWaiver } from '../database/entities/phone-verification-waiver.entity';
import { ShopsModule } from '../shops/shops.module';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([CustomerRecord, PhoneVerificationWaiver]),
    AuditModule,
    ShopsModule,
    StorageModule,
    UsersModule,
  ],
  providers: [CustomersService],
  controllers: [CustomersController],
  exports: [CustomersService],
})
export class CustomersModule {}
