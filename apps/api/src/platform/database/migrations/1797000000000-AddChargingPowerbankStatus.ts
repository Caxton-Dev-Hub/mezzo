import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddChargingPowerbankStatus1797000000000 implements MigrationInterface {
  name = 'AddChargingPowerbankStatus1797000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."powerbanks_status_enum" RENAME TO "powerbanks_status_enum_old"`);
    await queryRunner.query(
      `CREATE TYPE "public"."powerbanks_status_enum" AS ENUM('AVAILABLE', 'RENTED', 'OVERDUE', 'UNRETURNED', 'LOST', 'MAINTENANCE', 'CHARGING')`,
    );
    await queryRunner.query(
      `ALTER TABLE "powerbanks" ALTER COLUMN "status" TYPE "public"."powerbanks_status_enum" USING "status"::"text"::"public"."powerbanks_status_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."powerbanks_status_enum_old"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE "powerbanks" SET "status" = 'AVAILABLE' WHERE "status" = 'CHARGING'`);
    await queryRunner.query(`ALTER TYPE "public"."powerbanks_status_enum" RENAME TO "powerbanks_status_enum_old"`);
    await queryRunner.query(
      `CREATE TYPE "public"."powerbanks_status_enum" AS ENUM('AVAILABLE', 'RENTED', 'OVERDUE', 'UNRETURNED', 'LOST', 'MAINTENANCE')`,
    );
    await queryRunner.query(
      `ALTER TABLE "powerbanks" ALTER COLUMN "status" TYPE "public"."powerbanks_status_enum" USING "status"::"text"::"public"."powerbanks_status_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."powerbanks_status_enum_old"`);
  }
}
