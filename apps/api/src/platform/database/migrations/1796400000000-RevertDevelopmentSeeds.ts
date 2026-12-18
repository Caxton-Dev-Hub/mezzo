import { MigrationInterface, QueryRunner } from 'typeorm';

const TEST_CUSTOMER_IDS = [
  '33333333-3333-3333-3333-333333333333',
  '44444444-4444-4444-4444-444444444444',
  '55555555-5555-5555-5555-555555555555',
];
const TEST_SHOP_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const TEST_POWERBANK_NUMBERS = ['6f76f8ec', 'd130e319'];

export class RevertDevelopmentSeeds1796400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    if ((process.env.NODE_ENV ?? 'development') !== 'production') {
      return;
    }

    await queryRunner.query(
      `DELETE FROM verification_submissions WHERE user_id = ANY($1::uuid[])`,
      [TEST_CUSTOMER_IDS],
    );

    await queryRunner.query(
      `DELETE FROM rentals
       WHERE user_id = ANY($1::uuid[])
          OR powerbank_id IN (SELECT id FROM powerbanks WHERE number = ANY($2::text[]))`,
      [TEST_CUSTOMER_IDS, TEST_POWERBANK_NUMBERS],
    );

    await queryRunner.query(`DELETE FROM powerbanks WHERE number = ANY($1::text[])`, [
      TEST_POWERBANK_NUMBERS,
    ]);

    await queryRunner.query(`DELETE FROM staff_assignments WHERE shop_id = $1`, [TEST_SHOP_ID]);

    await queryRunner.query(
      `DELETE FROM powerbanks p
       WHERE p.shop_id = $1
         AND NOT EXISTS (SELECT 1 FROM rentals r WHERE r.powerbank_id = p.id)`,
      [TEST_SHOP_ID],
    );

    await queryRunner.query(
      `DELETE FROM shops s
       WHERE s.id = $1
         AND NOT EXISTS (SELECT 1 FROM powerbanks p WHERE p.shop_id = s.id)
         AND NOT EXISTS (SELECT 1 FROM rentals r WHERE r.shop_id = s.id)
         AND NOT EXISTS (SELECT 1 FROM accessory_sales a WHERE a.shop_id = s.id)`,
      [TEST_SHOP_ID],
    );

    await queryRunner.query(
      `DELETE FROM users u
       WHERE u.id = ANY($1::uuid[])
         AND NOT EXISTS (SELECT 1 FROM accessory_sales a WHERE a.sold_by = u.id)`,
      [TEST_CUSTOMER_IDS],
    );
  }

  public async down(): Promise<void> {}
}
