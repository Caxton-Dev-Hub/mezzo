import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('cash_handovers')
export class CashHandover {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ name: 'staff_id', type: 'uuid' })
  staffId!: string;

  @Column({ name: 'confirmed_by_id', type: 'uuid' })
  confirmedById!: string;

  @Column({ type: 'bigint' })
  amount!: string;

  @Column({ type: 'varchar', length: 3 })
  currency!: string;

  @Column({ type: 'varchar', length: 200 })
  reference!: string;

  @Column({ name: 'idempotency_key', type: 'uuid' })
  idempotencyKey!: string;

  @Column({ name: 'ledger_posting_id', type: 'uuid' })
  ledgerPostingId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
