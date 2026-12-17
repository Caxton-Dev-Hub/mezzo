import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Reverts all development seed data from production database.
 * This migration removes test users, shops, powerbanks, and rentals
 * that were accidentally seeded in production.
 */
export class RevertDevelopmentSeeds1796400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    console.log('⚠️  Reverting development seed data from production...');

    // Only run in production to clean up
    const nodeEnv = process.env.NODE_ENV || 'development';
    if (nodeEnv !== 'production') {
      console.log('ℹ️  Skipping - not in production environment');
      return;
    }

    // 1. Delete test verification submissions
    console.log('Deleting test verification submissions...');
    await queryRunner.query(
      `DELETE FROM verification_submissions 
       WHERE user_id IN (
         '33333333-3333-3333-3333-333333333333',
         '44444444-4444-4444-4444-444444444444',
         '55555555-5555-5555-5555-555555555555'
       )`,
    );

    // 2. Delete rentals for test powerbanks/users
    console.log('Deleting test rentals...');
    await queryRunner.query(
      `DELETE FROM rentals 
       WHERE powerbank_id IN (
         SELECT id FROM powerbanks WHERE number LIKE '6f76f8ec' OR number LIKE 'd130e319'
       )`,
    );

    // 3. Delete test powerbanks
    console.log('Deleting test powerbanks...');
    await queryRunner.query(
      `DELETE FROM powerbanks 
       WHERE number LIKE '6f76f8ec' OR number LIKE 'd130e319'`,
    );

    // 4. Delete shop staff assignments
    console.log('Deleting test shop staff...');
    await queryRunner.query(
      `DELETE FROM shop_staff 
       WHERE shop_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'`,
    );

    // 5. Delete test shop
    console.log('Deleting test shops...');
    await queryRunner.query(
      `DELETE FROM shops 
       WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'`,
    );

    // 6. Clear phone verification for test users
    console.log('Clearing test user phone verifications...');
    await queryRunner.query(
      `UPDATE users 
       SET phone = NULL, phone_verified_at = NULL 
       WHERE id IN (
         '33333333-3333-3333-3333-333333333333',
         '44444444-4444-4444-4444-444444444444',
         '55555555-5555-5555-5555-555555555555'
       )`,
    );

    // 7. Delete test customer users (but keep admin and staff)
    console.log('Deleting test customer users...');
    await queryRunner.query(
      `DELETE FROM users 
       WHERE id IN (
         '33333333-3333-3333-3333-333333333333',
         '44444444-4444-4444-4444-444444444444',
         '55555555-5555-5555-5555-555555555555'
       )`,
    );

    // 8. Keep the admin user (11111111-...) and staff (22222222-...) 
    // as they might be useful for administration

    console.log('✅ Development seed data reverted successfully');
    console.log('ℹ️  Admin and staff accounts retained for administration');
  }

  public async down(): Promise<void> {
    // Cannot restore deleted seed data - this is intentional
    console.log('⚠️  Cannot restore development seed data');
    console.log('ℹ️  If needed, run seed migrations in a development environment');
  }
}
