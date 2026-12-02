#!/usr/bin/env tsx
/**
 * Verification script for charging system development seed
 * Run with: npx tsx scripts/verify-charging-seed.ts
 */

import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import { resolve } from 'path';

// Load environment variables
config({ path: resolve(__dirname, '../.env') });

interface VerificationResult {
  category: string;
  expected: number;
  actual: number;
  details?: string[];
  passed: boolean;
}

async function verifyChargingSeed() {
  console.log('🔍 Verifying Charging System Development Seed...\n');

  // Parse DATABASE_URL to get connection config
  const dbUrl = process.env.DATABASE_URL || 'postgresql://mezzo:mezzo@localhost:5432/mezzo';
  
  const dataSource = new DataSource({
    type: 'postgres',
    url: dbUrl,
  });

  try {
    await dataSource.initialize();
    console.log('✅ Database connected\n');

    const results: VerificationResult[] = [];

    // 1. Verify test users
    const users = await dataSource.query(
      `SELECT email, role, kyc_tier FROM users WHERE email LIKE '%@mezzo.test' ORDER BY email`,
    );
    results.push({
      category: 'Test Users',
      expected: 5,
      actual: users.length,
      details: users.map((u: any) => `${u.email} (${u.role})`),
      passed: users.length === 5,
    });

    // 2. Verify test shops
    const shops = await dataSource.query(
      `SELECT name, location FROM shops WHERE id IN ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'cccccccc-cccc-cccc-cccc-cccccccccccc')`,
    );
    results.push({
      category: 'Test Shops',
      expected: 3,
      actual: shops.length,
      details: shops.map((s: any) => `${s.name} (${s.location})`),
      passed: shops.length === 3,
    });

    // 3. Verify powerbanks
    const powerbanks = await dataSource.query(
      `SELECT number, status, shop_id FROM powerbanks WHERE number LIKE 'YTH-%' OR number LIKE 'VI-%' OR number LIKE 'IKJ-%' ORDER BY number`,
    );
    const availableCount = powerbanks.filter((p: any) => p.status === 'AVAILABLE').length;
    const rentedCount = powerbanks.filter((p: any) => p.status === 'RENTED').length;
    const maintenanceCount = powerbanks.filter((p: any) => p.status === 'MAINTENANCE').length;

    results.push({
      category: 'Powerbanks',
      expected: 23,
      actual: powerbanks.length,
      details: [
        `Available: ${availableCount}`,
        `Rented: ${rentedCount}`,
        `Maintenance: ${maintenanceCount}`,
      ],
      passed: powerbanks.length === 23,
    });

    // 4. Verify staff assignments
    const staffAssignments = await dataSource.query(
      `SELECT user_id, shop_id FROM staff_assignments WHERE user_id = '22222222-2222-2222-2222-222222222222'`,
    );
    results.push({
      category: 'Staff Assignments',
      expected: 1,
      actual: staffAssignments.length,
      passed: staffAssignments.length === 1,
    });

    // 5. Verify user wallets with balances
    const wallets = await dataSource.query(
      `SELECT ref, type, cached_balance FROM ledger_accounts WHERE ref LIKE 'USER:%' AND ref LIKE '%:NGN' ORDER BY ref`,
    );
    const fundedWallets = wallets.filter((w: any) => parseInt(w.cached_balance) > 0);
    
    results.push({
      category: 'User Wallets',
      expected: 5,
      actual: wallets.length,
      details: wallets.map((w: any) => {
        const balance = parseInt(w.cached_balance) / 100;
        const userId = w.ref.split(':')[1];
        return `${userId.substring(0, 8)}...: ₦${balance.toFixed(2)}`;
      }),
      passed: wallets.length === 5,
    });

    results.push({
      category: 'Funded Wallets',
      expected: 3,
      actual: fundedWallets.length,
      details: fundedWallets.length > 0 ? fundedWallets.map((w: any) => {
        const balance = parseInt(w.cached_balance) / 100;
        return `Balance: ₦${balance.toFixed(2)}`;
      }) : [`Expected customers to have ₦5000 each`],
      passed: fundedWallets.length === 3,
    });

    // 6. Verify rental system accounts
    const rentalAccounts = await dataSource.query(
      `SELECT ref, type FROM ledger_accounts WHERE type IN ('RENTAL_HOLDING', 'RENTAL_REVENUE')`,
    );
    results.push({
      category: 'Rental System Accounts',
      expected: 2,
      actual: rentalAccounts.length,
      details: rentalAccounts.map((a: any) => `${a.ref} (${a.type})`),
      passed: rentalAccounts.length === 2,
    });

    // 7. Verify active rentals
    const activeRentals = await dataSource.query(
      `SELECT r.id, r.user_id, r.status, r.started_at, r.due_at, u.email 
       FROM rentals r 
       JOIN users u ON r.user_id = u.id 
       WHERE r.status = 'ACTIVE' AND u.email LIKE '%@mezzo.test'`,
    );
    results.push({
      category: 'Active Rentals',
      expected: 2,
      actual: activeRentals.length,
      details: activeRentals.map((r: any) => {
        const started = new Date(r.started_at);
        const due = new Date(r.due_at);
        const hoursActive = Math.floor((Date.now() - started.getTime()) / (1000 * 60 * 60));
        const hoursRemaining = Math.floor((due.getTime() - Date.now()) / (1000 * 60 * 60));
        return `${r.email}: ${hoursActive}h active, ${hoursRemaining}h remaining`;
      }),
      passed: activeRentals.length === 2,
    });

    // 8. Verify rental charges
    const rentalCharges = await dataSource.query(
      `SELECT rc.charge_type, rc.amount, rc.currency 
       FROM rental_charges rc
       JOIN rentals r ON rc.rental_id = r.id
       JOIN users u ON r.user_id = u.id
       WHERE u.email LIKE '%@mezzo.test'`,
    );
    results.push({
      category: 'Rental Charges',
      expected: 2,
      actual: rentalCharges.length,
      details: rentalCharges.map((c: any) => `${c.charge_type}: ${parseInt(c.amount)/100} ${c.currency}`),
      passed: rentalCharges.length === 2,
    });

    // 9. Verify pricing configuration
    const pricing = await dataSource.query(
      `SELECT base_rate_amount, hourly_overage_amount, max_overage_amount, rental_duration_ms 
       FROM rental_pricing 
       ORDER BY effective_from DESC 
       LIMIT 1`,
    );
    const pricingExists = pricing.length > 0;
    results.push({
      category: 'Pricing Configuration',
      expected: 1,
      actual: pricing.length,
      details: pricingExists ? [
        `Base: ₦${parseInt(pricing[0].base_rate_amount)/100}`,
        `Overage: ₦${parseInt(pricing[0].hourly_overage_amount)/100}/hour`,
        `Max Overage: ₦${parseInt(pricing[0].max_overage_amount)/100}`,
        `Duration: ${parseInt(pricing[0].rental_duration_ms)/(1000*60*60)}h`,
      ] : [],
      passed: pricingExists,
    });

    // Print results
    console.log('═══════════════════════════════════════════════════════════\n');
    
    let allPassed = true;
    for (const result of results) {
      const icon = result.passed ? '✅' : '❌';
      console.log(`${icon} ${result.category}`);
      console.log(`   Expected: ${result.expected}, Actual: ${result.actual}`);
      
      if (result.details && result.details.length > 0) {
        result.details.forEach(detail => {
          console.log(`   - ${detail}`);
        });
      }
      console.log('');
      
      if (!result.passed) allPassed = false;
    }

    console.log('═══════════════════════════════════════════════════════════\n');

    if (allPassed) {
      console.log('🎉 All verifications passed! The charging system seed is complete.\n');
      console.log('📋 You can now test with these accounts:');
      console.log('   - admin@mezzo.test / password123');
      console.log('   - staff@mezzo.test / password123');
      console.log('   - customer1@mezzo.test / password123');
      console.log('   - customer2@mezzo.test / password123');
      console.log('   - customer3@mezzo.test / password123\n');
      process.exit(0);
    } else {
      console.log('⚠️  Some verifications failed. Please review the results above.\n');
      process.exit(1);
    }

  } catch (error) {
    console.error('❌ Verification failed:', error);
    process.exit(1);
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

verifyChargingSeed();
