import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ConfigModule } from './platform/config/config.module';
import { DatabaseModule } from './platform/database/database.module';
import { isDatabaseConfigured } from './platform/database/persistence-mode';
import { HealthModule } from './platform/health/health.module';
import { CommonModule } from './platform/common/common.module';
import { ObservabilityModule } from './platform/observability/observability.module';
import { AuditModule } from './platform/audit/audit.module';
import { QueueModule } from './platform/queue/queue.module';
import { UsersModule } from './platform/identity/users/users.module';
import { AuthModule } from './platform/identity/auth/auth.module';
import { KycModule } from './platform/identity/kyc/kyc.module';
import { SettingsModule } from './platform/settings/settings.module';
import { NotificationsModule } from './platform/notifications/notifications.module';
import { LedgerModule } from './platform/ledger/ledger.module';
import { PaymentsModule } from './platform/payments/payments.module';
import { AdminModule } from './admin/admin.module';
import { EscrowProductModule } from './escrow/escrow-product.module';
import { ChargeProductModule } from './charge/charge-product.module';

const databaseBacked = isDatabaseConfigured();

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ConfigModule,
    DatabaseModule.register(),
    HealthModule,
    CommonModule,
    ...(databaseBacked ? [ObservabilityModule, AuditModule, QueueModule] : []),
    UsersModule,
    AuthModule,
    ...(databaseBacked
      ? [
          SettingsModule,
          KycModule,
          NotificationsModule,
          LedgerModule,
          PaymentsModule,
          AdminModule,
          EscrowProductModule,
          ChargeProductModule,
        ]
      : []),
  ],
})
export class AppModule {}
