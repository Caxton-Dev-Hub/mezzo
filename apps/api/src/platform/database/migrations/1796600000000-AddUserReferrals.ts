import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserReferrals1796600000000 implements MigrationInterface {
  name = 'AddUserReferrals1796600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD "referral_code" character varying(8)`);
    await queryRunner.query(
      `UPDATE "users" SET "referral_code" = upper(substr(md5(random()::text || "id"::text), 1, 8))`,
    );
    await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "referral_code" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "users" ADD "referred_by_id" uuid`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_ba10055f9ef9690e77cf6445cb" ON "users" ("referral_code") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_a78a00605c95ca6737389f6360" ON "users" ("referred_by_id") `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_a78a00605c95ca6737389f6360"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ba10055f9ef9690e77cf6445cb"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "referred_by_id"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "referral_code"`);
  }
}
