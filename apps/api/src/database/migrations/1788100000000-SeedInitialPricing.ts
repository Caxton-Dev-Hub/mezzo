import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedInitialPricing1788100000000 implements MigrationInterface {
  name = 'SeedInitialPricing1788100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Values are kobo-denominated integers (1 kobo = 1/100 Naira):
    // - base_rate_amount: 60000 kobo = ₦600
    // - hourly_overage_amount: 2500 kobo = ₦25/hr
    // - max_overage_amount: 60000 kobo = ₦600
    // - rental_duration_ms: 86400000 ms = 24 hours
    // PostgreSQL accepts numeric literals for bigint columns; TypeORM entities treat these as strings.
    await queryRunner.query(
      `INSERT INTO "rental_pricing" (
        "base_rate_amount",
        "base_rate_currency",
        "hourly_overage_amount",
        "max_overage_amount",
        "rental_duration_ms",
        "effective_from",
        "created_by"
      ) VALUES (
        60000,
        'NGN',
        2500,
        60000,
        86400000,
        '2024-01-01T00:00:00Z',
        '00000000-0000-0000-0000-000000000000'
      )`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // WARNING: This only deletes the system-created stub row. If admins have created
    // additional pricing rows and you roll back only this seed migration (not the table
    // migration), those rows will remain orphaned in the database.
    // To fully reset pricing, roll back the table migration (1788000000000) instead.
    await queryRunner.query(
      `DELETE FROM "rental_pricing" WHERE "created_by" = '00000000-0000-0000-0000-000000000000'`,
    );
  }
}
