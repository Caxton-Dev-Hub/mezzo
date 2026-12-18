import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveDevSeedWalletFunding1796700000000 implements MigrationInterface {
  name = 'RemoveDevSeedWalletFunding1796700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const accounts = (await queryRunner.query(
      `SELECT DISTINCT e.account_id
       FROM ledger_entries e
       JOIN ledger_postings p ON p.id = e.posting_id
       WHERE p.idempotency_key LIKE 'dev-seed-funding-%'`,
    )) as { account_id: string }[];

    await queryRunner.query(
      `DELETE FROM ledger_entries e
       USING ledger_postings p
       WHERE p.id = e.posting_id AND p.idempotency_key LIKE 'dev-seed-funding-%'`,
    );
    await queryRunner.query(
      `DELETE FROM ledger_postings WHERE idempotency_key LIKE 'dev-seed-funding-%'`,
    );

    if (accounts.length === 0) {
      return;
    }

    await queryRunner.query(
      `UPDATE ledger_accounts a
       SET cached_balance = COALESCE((
             SELECT SUM(CASE WHEN e.direction::text = a.normal_balance::text THEN e.amount ELSE -e.amount END)
             FROM ledger_entries e
             WHERE e.account_id = a.id
           ), 0),
           cached_at = now()
       WHERE a.id = ANY($1::uuid[])`,
      [accounts.map((row) => row.account_id)],
    );
  }

  public async down(): Promise<void> {}
}
