import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Development seed for the powerbank charging system.
 * Creates test users, shops, powerbanks, ledger accounts, and sample data
 * to enable local testing of the complete rental flow.
 * 
 * CAUTION: This is for development/testing only. Do NOT run in production.
 * 
 * Test users will have NULL password hashes - use the password reset flow to set passwords,
 * or manually set password_hash to test with known values.
 */
export class SeedChargingSystemDevelopment1788200000000 implements MigrationInterface {
  name = 'SeedChargingSystemDevelopment1788200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Skip in production - this is development seed data only
    const nodeEnv = process.env.NODE_ENV || 'development';
    if (nodeEnv === 'production') {
      console.log('⏭️  Skipping development seed in production environment');
      return;
    }

    const now = new Date().toISOString();

    // 1. Create test users (admin, staff, regular users)
    console.log('Creating test users...');
    
    // Admin user
    await queryRunner.query(
      `INSERT INTO users (id, email, password_hash, role, status, kyc_tier, email_verified_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (email) DO NOTHING`,
      [
        '11111111-1111-1111-1111-111111111111',
        'admin@mezzo.test',
        null,
        'ADMIN',
        'ACTIVE',
        'TIER_0',
        now,
        now,
        now,
      ],
    );

    // Staff user
    await queryRunner.query(
      `INSERT INTO users (id, email, password_hash, role, status, kyc_tier, email_verified_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (email) DO NOTHING`,
      [
        '22222222-2222-2222-2222-222222222222',
        'staff@mezzo.test',
        null,
        'STAFF',
        'ACTIVE',
        'TIER_0',
        now,
        now,
        now,
      ],
    );

    // Test customer users
    const testCustomers = [
      { id: '33333333-3333-3333-3333-333333333333', email: 'customer1@mezzo.test' },
      { id: '44444444-4444-4444-4444-444444444444', email: 'customer2@mezzo.test' },
      { id: '55555555-5555-5555-5555-555555555555', email: 'customer3@mezzo.test' },
    ];

    for (const customer of testCustomers) {
      await queryRunner.query(
        `INSERT INTO users (id, email, password_hash, role, status, kyc_tier, email_verified_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (email) DO NOTHING`,
        [customer.id, customer.email, null, 'USER', 'ACTIVE', 'TIER_0', now, now, now],
      );
    }

    // 2. Create test shops
    console.log('Creating test shops...');
    
    const shops = [
      { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', name: 'Yaba Tech Hub', location: 'Yaba, Lagos' },
      { id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', name: 'VI Shopping Mall', location: 'Victoria Island, Lagos' },
      { id: 'cccccccc-cccc-cccc-cccc-cccccccccccc', name: 'Ikeja Airport', location: 'Ikeja, Lagos' },
    ];

    for (const shop of shops) {
      await queryRunner.query(
        `INSERT INTO shops (id, name, location, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`,
        [shop.id, shop.name, shop.location, now, now],
      );
    }

    // 3. Assign staff to shops
    console.log('Assigning staff to shops...');
    
    await queryRunner.query(
      `INSERT INTO staff_assignments (user_id, shop_id, created_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, shop_id) DO NOTHING`,
      ['22222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', now],
    );

    // 4. Create powerbanks for each shop
    console.log('Creating powerbanks...');
    
    const powerbankData = [
      // Yaba Tech Hub - 10 powerbanks
      ...Array.from({ length: 10 }, (_, i) => ({
        shopId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        number: `YTH-${String(i + 1).padStart(3, '0')}`,
        status: i < 7 ? 'AVAILABLE' : i < 9 ? 'RENTED' : 'MAINTENANCE',
      })),
      // VI Shopping Mall - 8 powerbanks
      ...Array.from({ length: 8 }, (_, i) => ({
        shopId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        number: `VI-${String(i + 1).padStart(3, '0')}`,
        status: i < 6 ? 'AVAILABLE' : 'RENTED',
      })),
      // Ikeja Airport - 5 powerbanks
      ...Array.from({ length: 5 }, (_, i) => ({
        shopId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        number: `IKJ-${String(i + 1).padStart(3, '0')}`,
        status: 'AVAILABLE',
      })),
    ];

    for (const powerbank of powerbankData) {
      await queryRunner.query(
        `INSERT INTO powerbanks (shop_id, number, status, replacement_price_amount, replacement_price_currency, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (shop_id, number) DO NOTHING`,
        [powerbank.shopId, powerbank.number, powerbank.status, '1500000', 'NGN', now, now],
      );
    }

    // 5. Create ledger accounts for test users
    console.log('Creating ledger accounts...');
    
    const userIds = [
      '11111111-1111-1111-1111-111111111111',
      '22222222-2222-2222-2222-222222222222',
      '33333333-3333-3333-3333-333333333333',
      '44444444-4444-4444-4444-444444444444',
      '55555555-5555-5555-5555-555555555555',
    ];

    for (const userId of userIds) {
      await queryRunner.query(
        `INSERT INTO ledger_accounts (ref, type, currency, normal_balance, cached_balance, cached_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (ref) DO NOTHING`,
        [`user:${userId}:wallet:NGN`, 'USER_WALLET', 'NGN', 'DEBIT', '0', now, now],
      );
    }

    // Create RENTAL_HOLDING and RENTAL_REVENUE accounts if they don't exist
    await queryRunner.query(
      `INSERT INTO ledger_accounts (ref, type, currency, normal_balance, cached_balance, cached_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (ref) DO NOTHING`,
      ['RENTAL_HOLDING:NGN', 'RENTAL_HOLDING', 'NGN', 'CREDIT', '0', now, now],
    );

    await queryRunner.query(
      `INSERT INTO ledger_accounts (ref, type, currency, normal_balance, cached_balance, cached_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (ref) DO NOTHING`,
      ['RENTAL_REVENUE:NGN', 'RENTAL_REVENUE', 'NGN', 'CREDIT', '0', now, now],
    );

    // 6. Fund test user wallets with test money
    console.log('Funding test user wallets...');
    
    // Create a funding posting for each customer with ₦5000
    const fundingPostings = [
      { customerId: '33333333-3333-3333-3333-333333333333', postingId: 'ffffffff-ffff-ffff-ffff-111111111111' },
      { customerId: '44444444-4444-4444-4444-444444444444', postingId: 'ffffffff-ffff-ffff-ffff-222222222222' },
      { customerId: '55555555-5555-5555-5555-555555555555', postingId: 'ffffffff-ffff-ffff-ffff-333333333333' },
    ];

    for (const funding of fundingPostings) {
      // Create posting
      await queryRunner.query(
        `INSERT INTO ledger_postings (id, idempotency_key, created_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [funding.postingId, `dev-seed-funding-${funding.customerId}`, now],
      );

      // Get the user's wallet account ID
      const [account] = (await queryRunner.query(
        `SELECT id FROM ledger_accounts WHERE ref = $1`,
        [`user:${funding.customerId}:wallet:NGN`],
      )) as { id: string }[];

      if (account) {
        // Credit user wallet with ₦5000 (500000 kobo)
        await queryRunner.query(
          `INSERT INTO ledger_entries (posting_id, account_id, direction, amount, currency, created_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [funding.postingId, account.id, 'CREDIT', '500000', 'NGN', now],
        );

        // Update cached balance
        await queryRunner.query(
          `UPDATE ledger_accounts SET cached_balance = cached_balance + $1, cached_at = $2 WHERE id = $3`,
          ['500000', now, account.id],
        );
      }
    }

    // 7. Create sample active rentals for testing
    console.log('Creating sample active rentals...');
    
    // Get some powerbank IDs that are marked as RENTED
    const rentedPowerbanks = (await queryRunner.query(
      `SELECT id, shop_id FROM powerbanks WHERE status = 'RENTED' LIMIT 2`,
    )) as Array<{ id: string; shop_id: string }>;

    if (rentedPowerbanks.length >= 2) {
      // Active rental for customer2 (started 2 hours ago, due in 22 hours)
      const rental1Id = 'eeeeeeee-eeee-eeee-eeee-111111111111';
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
      const twentyTwoHoursFromNow = new Date(Date.now() + 22 * 60 * 60 * 1000);

      await queryRunner.query(
        `INSERT INTO rentals (id, powerbank_id, user_id, shop_id, started_at, due_at, returned_at, status, base_charge_amount, base_charge_currency, total_charged_amount, total_charged_currency, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (id) DO NOTHING`,
        [
          rental1Id,
          rentedPowerbanks[0].id,
          '44444444-4444-4444-4444-444444444444',
          rentedPowerbanks[0].shop_id,
          twoHoursAgo.toISOString(),
          twentyTwoHoursFromNow.toISOString(),
          null,
          'ACTIVE',
          '60000', // ₦600 base charge
          'NGN',
          '60000',
          'NGN',
          twoHoursAgo.toISOString(),
          now,
        ],
      );

      // Create base charge for this rental
      await queryRunner.query(
        `INSERT INTO rental_charges (rental_id, charge_type, amount, currency, charged_at, reason)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [rental1Id, 'BASE', '60000', 'NGN', twoHoursAgo.toISOString(), 'Base rental charge'],
      );

      // Active rental for customer3 (started 20 hours ago, due in 4 hours)
      if (rentedPowerbanks.length > 1) {
        const rental2Id = 'eeeeeeee-eeee-eeee-eeee-222222222222';
        const twentyHoursAgo = new Date(Date.now() - 20 * 60 * 60 * 1000);
        const fourHoursFromNow = new Date(Date.now() + 4 * 60 * 60 * 1000);

        await queryRunner.query(
          `INSERT INTO rentals (id, powerbank_id, user_id, shop_id, started_at, due_at, returned_at, status, base_charge_amount, base_charge_currency, total_charged_amount, total_charged_currency, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           ON CONFLICT (id) DO NOTHING`,
          [
            rental2Id,
            rentedPowerbanks[1].id,
            '55555555-5555-5555-5555-555555555555',
            rentedPowerbanks[1].shop_id,
            twentyHoursAgo.toISOString(),
            fourHoursFromNow.toISOString(),
            null,
            'ACTIVE',
            '60000',
            'NGN',
            '60000',
            'NGN',
            twentyHoursAgo.toISOString(),
            now,
          ],
        );

        await queryRunner.query(
          `INSERT INTO rental_charges (rental_id, charge_type, amount, currency, charged_at, reason)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [rental2Id, 'BASE', '60000', 'NGN', twentyHoursAgo.toISOString(), 'Base rental charge'],
        );
      }
    }

    console.log('✅ Charging system development seed completed!');
    console.log('');
    console.log('📋 Test Accounts Created:');
    console.log('  Admin:     admin@mezzo.test');
    console.log('  Staff:     staff@mezzo.test');
    console.log('  Customer1: customer1@mezzo.test (₦5000 balance)');
    console.log('  Customer2: customer2@mezzo.test (₦5000 balance, has active rental)');
    console.log('  Customer3: customer3@mezzo.test (₦5000 balance, has active rental)');
    console.log('');
    console.log('🔑 Password Setup:');
    console.log('  Users have NULL password_hash (no password set).');
    console.log('  To login, use the "Forgot Password" flow, or manually update the database:');
    console.log('  Example password hash (argon2id of "password123"):');
    console.log('  $argon2id$v=19$m=65540,t=3,p=4$hash...  (contact dev team for pre-computed hash)');
    console.log('');
    console.log('🏪 Test Shops Created:');
    console.log('  - Yaba Tech Hub (10 powerbanks: 7 available, 2 rented, 1 maintenance)');
    console.log('  - VI Shopping Mall (8 powerbanks: 6 available, 2 rented)');
    console.log('  - Ikeja Airport (5 powerbanks: all available)');
    console.log('');
    console.log('💰 All test users have funded wallets and can test the complete rental flow!');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    console.log('Rolling back development seed...');

    // Remove sample rentals and charges
    await queryRunner.query(
      `DELETE FROM rental_charges WHERE rental_id IN ('eeeeeeee-eeee-eeee-eeee-111111111111', 'eeeeeeee-eeee-eeee-eeee-222222222222')`,
    );
    await queryRunner.query(
      `DELETE FROM rentals WHERE id IN ('eeeeeeee-eeee-eeee-eeee-111111111111', 'eeeeeeee-eeee-eeee-eeee-222222222222')`,
    );

    // Remove ledger entries and postings for test users
    const fundingPostings = [
      'ffffffff-ffff-ffff-ffff-111111111111',
      'ffffffff-ffff-ffff-ffff-222222222222',
      'ffffffff-ffff-ffff-ffff-333333333333',
    ];

    for (const postingId of fundingPostings) {
      await queryRunner.query(`DELETE FROM ledger_entries WHERE posting_id = $1`, [postingId]);
      await queryRunner.query(`DELETE FROM ledger_postings WHERE id = $1`, [postingId]);
    }

    const testUserIds = [
      '11111111-1111-1111-1111-111111111111',
      '22222222-2222-2222-2222-222222222222',
      '33333333-3333-3333-3333-333333333333',
      '44444444-4444-4444-4444-444444444444',
      '55555555-5555-5555-5555-555555555555',
    ];

    for (const userId of testUserIds) {
      await queryRunner.query(`DELETE FROM ledger_accounts WHERE ref = $1`, [
        `user:${userId}:wallet:NGN`,
      ]);
    }

    // Remove powerbanks from test shops
    await queryRunner.query(`DELETE FROM powerbanks WHERE number LIKE 'YTH-%' OR number LIKE 'VI-%' OR number LIKE 'IKJ-%'`);

    // Remove staff assignments
    await queryRunner.query(`DELETE FROM staff_assignments WHERE user_id = '22222222-2222-2222-2222-222222222222'`);

    // Remove test shops
    await queryRunner.query(
      `DELETE FROM shops WHERE id IN ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'cccccccc-cccc-cccc-cccc-cccccccccccc')`,
    );

    // Remove test users
    const testEmails = [
      'admin@mezzo.test',
      'staff@mezzo.test',
      'customer1@mezzo.test',
      'customer2@mezzo.test',
      'customer3@mezzo.test',
    ];
    for (const email of testEmails) {
      await queryRunner.query(`DELETE FROM users WHERE email = $1`, [email]);
    }

    console.log('✅ Development seed rollback completed');
  }
}
