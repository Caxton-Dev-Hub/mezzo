#!/usr/bin/env ts-node
/**
 * Setup script to hash and set passwords for test accounts
 * Run with: pnpm exec ts-node scripts/setup-test-passwords.ts
 */

import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import { resolve } from 'path';
import * as argon2 from 'argon2';

// Load environment variables
config({ path: resolve(__dirname, '../.env') });

const testAccounts = [
  'admin@mezzo.test',
  'staff@mezzo.test',
  'customer1@mezzo.test',
  'customer2@mezzo.test',
  'customer3@mezzo.test',
];

const testPassword = 'password123';

async function setupTestPasswords() {
  console.log('🔐 Setting up test account passwords...\n');

  // Parse DATABASE_URL to get connection config
  const dbUrl = process.env.DATABASE_URL || 'postgresql://mezzo:mezzo@localhost:5432/mezzo';
  
  const dataSource = new DataSource({
    type: 'postgres',
    url: dbUrl,
  });

  try {
    await dataSource.initialize();
    console.log('✅ Database connected\n');

    // Hash the password
    const passwordHash = await argon2.hash(testPassword, { type: argon2.argon2id });
    console.log('🔑 Password hashed with argon2id\n');

    // Update all test accounts
    let updated = 0;
    for (const email of testAccounts) {
      const result = await dataSource.query(
        `UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING id, email`,
        [passwordHash, email],
      );

      if (result.length > 0) {
        console.log(`✅ ${email} - password set`);
        updated++;
      } else {
        console.log(`⚠️  ${email} - account not found`);
      }
    }

    console.log(`\n✅ ${updated}/${testAccounts.length} test accounts updated with password!\n`);
    console.log('📋 You can now login with:');
    console.log(`   Email: any of the above`);
    console.log(`   Password: ${testPassword}\n`);

  } catch (error) {
    console.error('❌ Setup failed:', error);
    process.exit(1);
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

setupTestPasswords();
