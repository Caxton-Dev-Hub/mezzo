import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRentalChargeReversedAt1796500000000 implements MigrationInterface {
  name = 'AddRentalChargeReversedAt1796500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "rental_charges" ADD "reversed_at" TIMESTAMP WITH TIME ZONE`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "rental_charges" DROP COLUMN "reversed_at"`);
  }
}
