import { MigrationInterface, QueryRunner } from 'typeorm';

export class RecognizeStuckRentalBaseCharges1797500000000 implements MigrationInterface {
  name = 'RecognizeStuckRentalBaseCharges1797500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO ledger_accounts (ref, type, currency, normal_balance)
       VALUES ('platform:rental_revenue:NGN', 'RENTAL_REVENUE', 'NGN', 'CREDIT')
       ON CONFLICT (ref) DO NOTHING`,
    );

    const accounts = (await queryRunner.query(
      `WITH stuck AS (
         SELECT r.id AS rental_id,
                h.id AS holding_id,
                SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END) AS amount
         FROM rentals r
         JOIN ledger_accounts h ON h.ref = 'holding:rental:' || r.id || ':NGN'
         JOIN ledger_entries e ON e.account_id = h.id
         WHERE r.status = 'UNRETURNED'
           AND NOT EXISTS (
             SELECT 1 FROM ledger_postings p
             WHERE p.idempotency_key = 'rental-base-recognize:' || r.id
           )
         GROUP BY r.id, h.id
         HAVING SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END) > 0
       ),
       posted AS (
         INSERT INTO ledger_postings (idempotency_key, correlation_id)
         SELECT 'rental-base-recognize:' || rental_id, rental_id FROM stuck
         RETURNING id, correlation_id
       )
       INSERT INTO ledger_entries (posting_id, account_id, direction, amount, currency)
       SELECT posted.id, line.account_id, line.direction::ledger_entries_direction_enum, stuck.amount, 'NGN'
       FROM posted
       JOIN stuck ON stuck.rental_id = posted.correlation_id
       JOIN ledger_accounts revenue ON revenue.ref = 'platform:rental_revenue:NGN'
       CROSS JOIN LATERAL (
         VALUES (stuck.holding_id, 'DEBIT'), (revenue.id, 'CREDIT')
       ) AS line (account_id, direction)
       RETURNING account_id`,
    )) as { account_id: string }[];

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
