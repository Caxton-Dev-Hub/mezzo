import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds verification submissions and phone verifications for test customers
 * so they can rent powerbanks without manual admin approval.
 */
export class SeedTestVerifications1796300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Skip in production - this is development seed data only
    const nodeEnv = process.env.NODE_ENV || 'development';
    if (nodeEnv === 'production') {
      console.log('⏭️  Skipping test verifications seed in production environment');
      return;
    }

    console.log('Seeding test user verifications...');

    const now = new Date().toISOString();
    
    // Test customer IDs from the charging seed
    const testCustomers = [
      { id: '33333333-3333-3333-3333-333333333333', email: 'customer1@mezzo.test', phone: '+2348012345671' },
      { id: '44444444-4444-4444-4444-444444444444', email: 'customer2@mezzo.test', phone: '+2348012345672' },
      { id: '55555555-5555-5555-5555-555555555555', email: 'customer3@mezzo.test', phone: '+2348012345673' },
    ];

    // 1. Update users to set phone numbers and phone_verified_at
    console.log('Setting phone numbers and verification timestamps...');
    for (const customer of testCustomers) {
      await queryRunner.query(
        `UPDATE users 
         SET phone = $1, phone_verified_at = $2
         WHERE id = $3`,
        [customer.phone, now, customer.id],
      );
    }

    // 2. Create APPROVED verification submissions for each test customer
    console.log('Creating approved verification submissions...');
    for (const customer of testCustomers) {
      await queryRunner.query(
        `INSERT INTO verification_submissions (
          id,
          user_id,
          full_name,
          phone_number,
          photo_storage_key,
          status,
          submitted_at,
          reviewed_at,
          reviewed_by,
          review_notes
        )
        VALUES (
          gen_random_uuid(),
          $1,
          $2,
          $3,
          $4,
          'APPROVED',
          $5,
          $6,
          $7,
          'Auto-approved test account'
        )
        ON CONFLICT DO NOTHING`,
        [
          customer.id,
          `Test Customer ${customer.id.split('-')[0]}`, // e.g., "Test Customer 33333333"
          customer.phone,
          `test-photo-${customer.id}.jpg`, // Dummy storage key
          now,
          now,
          '11111111-1111-1111-1111-111111111111', // Admin user ID
        ],
      );
    }

    console.log('✅ Test user verifications seeded successfully');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    console.log('Removing test user verifications...');

    const testCustomerIds = [
      '33333333-3333-3333-3333-333333333333',
      '44444444-4444-4444-4444-444444444444',
      '55555555-5555-5555-5555-555555555555',
    ];

    // Remove verification submissions
    await queryRunner.query(
      `DELETE FROM verification_submissions WHERE user_id = ANY($1)`,
      [testCustomerIds],
    );

    // Clear phone verification
    await queryRunner.query(
      `UPDATE users SET phone = NULL, phone_verified_at = NULL WHERE id = ANY($1)`,
      [testCustomerIds],
    );

    console.log('✅ Test user verifications removed');
  }
}
