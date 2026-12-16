import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAccessoryLedgerAccountTypes1796500000001 implements MigrationInterface {
  name = 'AddAccessoryLedgerAccountTypes1796500000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."ledger_accounts_type_enum" ADD VALUE IF NOT EXISTS 'SHOP_CASH'`);
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_accounts_type_enum" ADD VALUE IF NOT EXISTS 'ACCESSORY_REVENUE'`,
    );
    await queryRunner.query(`ALTER TABLE "accessory_sales" ADD "ledger_posting_id" uuid`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "accessory_sales" DROP COLUMN "ledger_posting_id"`);
  }
}
