import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('customer_records')
export class CustomerRecord {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'photo_storage_key', type: 'text' })
  photoStorageKey!: string;

  @Column({ type: 'varchar', length: 500 })
  address!: string;

  @Column({ name: 'full_name', type: 'varchar', length: 255, nullable: true })
  fullName!: string | null;

  @Column({ name: 'alternative_phone', type: 'varchar', length: 32, nullable: true })
  alternativePhone!: string | null;

  @Column({ name: 'next_of_kin_name', type: 'varchar', length: 255, nullable: true })
  nextOfKinName!: string | null;

  @Column({ name: 'next_of_kin_phone', type: 'varchar', length: 32, nullable: true })
  nextOfKinPhone!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  workplace!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  landmark!: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  notes!: string | null;

  @Column({ name: 'captured_by_id', type: 'uuid', nullable: true })
  capturedById!: string | null;

  @Column({ name: 'updated_by_id', type: 'uuid', nullable: true })
  updatedById!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
