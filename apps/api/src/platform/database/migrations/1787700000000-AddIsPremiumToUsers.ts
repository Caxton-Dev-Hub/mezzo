import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIsPremiumToUsers1787700000000 implements MigrationInterface {
  name = 'AddIsPremiumToUsers1787700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "is_premium" BOOLEAN NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "is_premium"`);
  }
}
