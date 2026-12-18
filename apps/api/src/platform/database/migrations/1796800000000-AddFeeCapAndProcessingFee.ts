import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFeeCapAndProcessingFee1796800000000 implements MigrationInterface {
  name = 'AddFeeCapAndProcessingFee1796800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "escrow_terms" ADD "fee_cap_amount" bigint`);
    await queryRunner.query(
      `ALTER TABLE "payment_intents" ADD "processing_fee_amount" bigint NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "payment_intents" DROP COLUMN "processing_fee_amount"`);
    await queryRunner.query(`ALTER TABLE "escrow_terms" DROP COLUMN "fee_cap_amount"`);
  }
}
