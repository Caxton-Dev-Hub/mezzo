import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStaffCash1797100000000 implements MigrationInterface {
  name = 'AddStaffCash1797100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."ledger_accounts_type_enum" ADD VALUE IF NOT EXISTS 'STAFF_CASH'`);
    await queryRunner.query(
      `ALTER TYPE "public"."notifications_event_type_enum" ADD VALUE IF NOT EXISTS 'WALLET_CREDITED'`,
    );
    await queryRunner.query(`ALTER TABLE "notifications" ALTER COLUMN "escrow_id" DROP NOT NULL`);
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
    await queryRunner.query(`
      CREATE TABLE "cash_topups" (
        "id" uuid NOT NULL,
        "staff_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "shop_id" uuid NOT NULL,
        "amount" bigint NOT NULL,
        "debt_collected_amount" bigint NOT NULL,
        "customer_balance_amount" bigint NOT NULL,
        "currency" character varying(3) NOT NULL,
        "idempotency_key" uuid NOT NULL,
        "ledger_posting_id" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_cash_topups" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_cash_topups_staff_id_idempotency_key" UNIQUE ("staff_id", "idempotency_key"),
        CONSTRAINT "CHK_cash_topups_amount" CHECK ("amount" > 0),
        CONSTRAINT "FK_cash_topups_staff_id" FOREIGN KEY ("staff_id") REFERENCES "users"("id"),
        CONSTRAINT "FK_cash_topups_customer_id" FOREIGN KEY ("customer_id") REFERENCES "users"("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_cash_topups_staff_id_created_at" ON "cash_topups" ("staff_id", "created_at")`);
    await queryRunner.query(`
      CREATE TABLE "cash_handovers" (
        "id" uuid NOT NULL,
        "staff_id" uuid NOT NULL,
        "confirmed_by_id" uuid NOT NULL,
        "amount" bigint NOT NULL,
        "currency" character varying(3) NOT NULL,
        "reference" character varying(200) NOT NULL,
        "idempotency_key" uuid NOT NULL,
        "ledger_posting_id" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_cash_handovers" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_cash_handovers_staff_id_idempotency_key" UNIQUE ("staff_id", "idempotency_key"),
        CONSTRAINT "CHK_cash_handovers_amount" CHECK ("amount" > 0),
        CONSTRAINT "FK_cash_handovers_staff_id" FOREIGN KEY ("staff_id") REFERENCES "users"("id"),
        CONSTRAINT "FK_cash_handovers_confirmed_by_id" FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_cash_handovers_staff_id_created_at" ON "cash_handovers" ("staff_id", "created_at")`);
    for (const table of ['staff_cash_limits', 'cash_topups', 'cash_handovers']) {
      await queryRunner.query(`ALTER TABLE "public"."${table}" ENABLE ROW LEVEL SECURITY`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "cash_handovers"`);
    await queryRunner.query(`DROP TABLE "cash_topups"`);
    await queryRunner.query(`DROP TABLE "staff_cash_limits"`);
    await queryRunner.query(`DELETE FROM "notifications" WHERE "escrow_id" IS NULL`);
    await queryRunner.query(`ALTER TABLE "notifications" ALTER COLUMN "escrow_id" SET NOT NULL`);
  }
}
