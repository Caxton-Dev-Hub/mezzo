import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('rental_pricing')
export class RentalPricing {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'base_rate_amount', type: 'bigint' })
  baseRateAmount!: string;

  @Column({ name: 'base_rate_currency', type: 'varchar', length: 3, default: 'NGN' })
  baseRateCurrency!: string;

  @Column({ name: 'hourly_overage_amount', type: 'bigint' })
  hourlyOverageAmount!: string;

  @Column({ name: 'max_overage_amount', type: 'bigint' })
  maxOverageAmount!: string;

  @Column({ name: 'rental_duration_ms', type: 'bigint' })
  rentalDurationMs!: string;

  @Column({ name: 'effective_from', type: 'timestamptz' })
  effectiveFrom!: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
