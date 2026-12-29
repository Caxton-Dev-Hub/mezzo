import type { ChargeableDevice } from '@mezzo/shared-types';
import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('device_charging_prices')
export class DeviceChargingPrice {
  @PrimaryColumn({ type: 'varchar', length: 32 })
  device!: ChargeableDevice;

  @Column({ name: 'price_amount', type: 'bigint' })
  priceAmount!: string;

  @Column({ name: 'price_currency', type: 'varchar', length: 3 })
  priceCurrency!: string;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
