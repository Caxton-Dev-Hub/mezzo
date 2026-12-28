import { MigrationInterface, QueryRunner } from 'typeorm';

export class FundCashTopupsFromStaffWallet1797200000000 implements MigrationInterface {
  name = 'FundCashTopupsFromStaffWallet1797200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_accounts_type_enum" ADD VALUE IF NOT EXISTS 'STAFF_ADVANCE'`,
    );
    await queryRunner.query(`DROP TABLE "staff_cash_limits"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "staff_cash_limits" (
        "staff_id" uuid NOT NULL,
        "limit_amount" bigint NOT NULL,
        "limit_currency" character varying(3) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_staff_cash_limits" PRIMARY KEY ("staff_id"),
        CONSTRAINT "CHK_staff_cash_limits_limit_amount" CHECK ("limit_amount" >= 0),
        CONSTRAINT "FK_staff_cash_limits_staff_id" FOREIGN KEY ("staff_id") REFERENCES "users"("id")
      )
    `);
    await queryRunner.query(`ALTER TABLE "public"."staff_cash_limits" ENABLE ROW LEVEL SECURITY`);
  }
}
