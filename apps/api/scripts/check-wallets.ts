#!/usr/bin/env ts-node
import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(__dirname, '../.env') });

async function checkWallets() {
  const dataSource = new DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL,
  });

  try {
    await dataSource.initialize();

    // Check wallet balances - look for the correct ref format
    const wallets = await dataSource.query(
      `SELECT id, ref, cached_balance, type FROM ledger_accounts WHERE ref LIKE 'user:%:wallet:%' ORDER BY ref`,
    );

    console.log('💰 Ledger Accounts (Correct Format):');
    wallets.forEach((w: any) => {
      const balance = parseInt(w.cached_balance) / 100;
      console.log(`  ${w.ref}: ID=${w.id.substring(0, 8)}, cached=₦${balance.toFixed(2)} (${w.cached_balance} kobo)`);
    });

    console.log('\n📊 Ledger Entries Detail:');
    const entries = await dataSource.query(
      `SELECT le.id, le.direction, le.amount, le.currency, le.created_at, la.ref, la.id as account_id
       FROM ledger_entries le
       JOIN ledger_accounts la ON le.account_id = la.id
       WHERE la.ref LIKE 'user:%:wallet:%'
       ORDER BY le.created_at DESC
       LIMIT 20`,
    );

    if (entries.length === 0) {
      console.log('  ❌ No user wallet entries found!');
    } else {
      entries.forEach((e: any) => {
        const amount = parseInt(e.amount) / 100;
        console.log(`  ${e.ref}: account_id=${e.account_id.substring(0, 8)}, ${e.direction} ₦${amount.toFixed(2)}`);
      });
    }

    console.log('\n🔍 Computed Balance vs Cached for Each User:');
    for (const wallet of wallets) {
      // Compute balance from entries
      const result = await dataSource.query(
        `SELECT entry.direction, COALESCE(SUM(entry.amount), 0) as total
         FROM ledger_entries entry
         WHERE entry.account_id = $1
         GROUP BY entry.direction`,
        [wallet.id],
      );

      let computed = 0;
      result.forEach((row: any) => {
        const total = Number(row.total);
        if (row.direction === 'CREDIT') {
          computed = total; // USER_WALLET has DEBIT as normal, so credit - debit
        }
      });

      console.log(`  ${wallet.ref.substring(0, 20)}... : computed=${computed}, cached=${wallet.cached_balance}`);
    }

  } catch (error) {
    console.error('Error:', error);
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

checkWallets();
