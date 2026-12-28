import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStaffAdminClaimAccountType1797300000000 implements MigrationInterface {
  name = 'AddStaffAdminClaimAccountType1797300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_accounts_type_enum" ADD VALUE IF NOT EXISTS 'STAFF_ADMIN_CLAIM'`,
    );
  }

  public async down(): Promise<void> {}
}
