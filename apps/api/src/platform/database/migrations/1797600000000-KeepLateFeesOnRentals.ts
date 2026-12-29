import { MigrationInterface, QueryRunner } from 'typeorm';

export class KeepLateFeesOnRentals1797600000000 implements MigrationInterface {
  name = 'KeepLateFeesOnRentals1797600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE rentals ADD hourly_overage_amount bigint, ADD max_overage_amount bigint`,
    );
    await queryRunner.query(
      `UPDATE rentals r
       SET hourly_overage_amount = p.hourly_overage_amount,
           max_overage_amount = p.max_overage_amount
       FROM rentals self
       CROSS JOIN LATERAL (
         SELECT hourly_overage_amount, max_overage_amount
         FROM rental_pricing
         WHERE effective_from <= self.started_at
         ORDER BY effective_from DESC
         LIMIT 1
       ) p
       WHERE self.id = r.id`,
    );
    await queryRunner.query(
      `UPDATE rentals
       SET hourly_overage_amount = 2500, max_overage_amount = 60000
       WHERE hourly_overage_amount IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE rentals
         ALTER COLUMN hourly_overage_amount SET NOT NULL,
         ALTER COLUMN max_overage_amount SET NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE rentals DROP COLUMN max_overage_amount, DROP COLUMN hourly_overage_amount`,
    );
  }
}
