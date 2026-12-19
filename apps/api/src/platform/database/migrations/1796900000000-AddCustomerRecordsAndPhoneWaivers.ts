import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCustomerRecordsAndPhoneWaivers1796900000000 implements MigrationInterface {
  name = 'AddCustomerRecordsAndPhoneWaivers1796900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "customer_records" (
        "user_id" uuid NOT NULL,
        "photo_storage_key" text NOT NULL,
        "address" character varying(500) NOT NULL,
        "full_name" character varying(255),
        "alternative_phone" character varying(32),
        "next_of_kin_name" character varying(255),
        "next_of_kin_phone" character varying(32),
        "workplace" character varying(255),
        "landmark" character varying(255),
        "notes" character varying(1000),
        "captured_by_id" uuid,
        "updated_by_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_customer_records" PRIMARY KEY ("user_id"),
        CONSTRAINT "FK_customer_records_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_customer_records_captured_by_id" FOREIGN KEY ("captured_by_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_customer_records_updated_by_id" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "phone_verification_waivers" (
        "user_id" uuid NOT NULL,
        "waived_by_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_phone_verification_waivers" PRIMARY KEY ("user_id"),
        CONSTRAINT "FK_phone_verification_waivers_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_phone_verification_waivers_waived_by_id" FOREIGN KEY ("waived_by_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`DELETE FROM "platform_flags" WHERE "key" = 'PHONE_VERIFICATION_REQUIRED'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "phone_verification_waivers"`);
    await queryRunner.query(`DROP TABLE "customer_records"`);
  }
}
