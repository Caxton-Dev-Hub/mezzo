import type { ChargeableDevice } from '@mezzo/shared-types';
import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('device_charging_payments')
export class DeviceChargingPayment {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ name: 'shop_id', type: 'uuid' })
  shopId!: string;

  @Column({ type: 'varchar', length: 32 })
  device!: ChargeableDevice;

  @Column({ type: 'int' })
  quantity!: number;

  @Column({ name: 'unit_price_amount', type: 'bigint' })
  unitPriceAmount!: string;

  @Column({ name: 'total_amount', type: 'bigint' })
  totalAmount!: string;

  @Column({ type: 'varchar', length: 3 })
  currency!: string;

  @Column({ name: 'idempotency_key', type: 'uuid' })
  idempotencyKey!: string;

  @Column({ name: 'ledger_posting_id', type: 'uuid' })
  ledgerPostingId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
