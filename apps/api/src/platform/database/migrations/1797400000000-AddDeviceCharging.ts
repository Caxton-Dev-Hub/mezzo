import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDeviceCharging1797400000000 implements MigrationInterface {
  name = 'AddDeviceCharging1797400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_accounts_type_enum" ADD VALUE IF NOT EXISTS 'DEVICE_CHARGING_REVENUE'`,
    );
    await queryRunner.query(`
      CREATE TABLE "device_charging_prices" (
        "device" character varying(32) NOT NULL,
        "price_amount" bigint NOT NULL,
        "price_currency" character varying(3) NOT NULL,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_device_charging_prices" PRIMARY KEY ("device"),
        CONSTRAINT "CHK_device_charging_prices_price_amount" CHECK ("price_amount" > 0)
      )
    `);
    await queryRunner.query(`
      INSERT INTO "device_charging_prices" ("device", "price_amount", "price_currency") VALUES
        ('PHONE', 15000, 'NGN'),
        ('POWERBANK', 30000, 'NGN'),
        ('MUSIC_BOX', 15000, 'NGN'),
        ('TOUCH_LIGHT', 10000, 'NGN')
    `);
    await queryRunner.query(`
      CREATE TABLE "device_charging_payments" (
        "id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "shop_id" uuid NOT NULL,
        "device" character varying(32) NOT NULL,
        "quantity" integer NOT NULL,
        "unit_price_amount" bigint NOT NULL,
        "total_amount" bigint NOT NULL,
        "currency" character varying(3) NOT NULL,
        "idempotency_key" uuid NOT NULL,
        "ledger_posting_id" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_device_charging_payments" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_device_charging_payments_customer_id_idempotency_key" UNIQUE ("customer_id", "idempotency_key"),
        CONSTRAINT "CHK_device_charging_payments_quantity" CHECK ("quantity" > 0),
        CONSTRAINT "CHK_device_charging_payments_total_amount" CHECK ("total_amount" = "unit_price_amount" * "quantity"),
        CONSTRAINT "FK_device_charging_payments_customer_id" FOREIGN KEY ("customer_id") REFERENCES "users"("id"),
        CONSTRAINT "FK_device_charging_payments_device" FOREIGN KEY ("device") REFERENCES "device_charging_prices"("device")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_device_charging_payments_customer_id_created_at" ON "device_charging_payments" ("customer_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_device_charging_payments_shop_id_created_at" ON "device_charging_payments" ("shop_id", "created_at")`,
    );
    for (const table of ['device_charging_prices', 'device_charging_payments']) {
      await queryRunner.query(`ALTER TABLE "public"."${table}" ENABLE ROW LEVEL SECURITY`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "device_charging_payments"`);
    await queryRunner.query(`DROP TABLE "device_charging_prices"`);
  }
}
