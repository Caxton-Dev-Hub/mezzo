import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('cash_topups')
export class CashTopup {
  @PrimaryColumn({ type: 'uuid' })
  id!: string;

  @Column({ name: 'staff_id', type: 'uuid' })
  staffId!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ name: 'shop_id', type: 'uuid' })
  shopId!: string;

  @Column({ type: 'bigint' })
  amount!: string;

  @Column({ name: 'debt_collected_amount', type: 'bigint' })
  debtCollectedAmount!: string;

  @Column({ name: 'customer_balance_amount', type: 'bigint' })
  customerBalanceAmount!: string;

  @Column({ type: 'varchar', length: 3 })
  currency!: string;

  @Column({ name: 'idempotency_key', type: 'uuid' })
  idempotencyKey!: string;

  @Column({ name: 'ledger_posting_id', type: 'uuid' })
  ledgerPostingId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
