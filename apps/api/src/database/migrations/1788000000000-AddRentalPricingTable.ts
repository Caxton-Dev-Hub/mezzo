import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRentalPricingTable1788000000000 implements MigrationInterface {
  name = 'AddRentalPricingTable1788000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "rental_pricing" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "base_rate_amount" bigint NOT NULL,
        "base_rate_currency" character varying(3) NOT NULL DEFAULT 'NGN',
        "hourly_overage_amount" bigint NOT NULL,
        "max_overage_amount" bigint NOT NULL,
        "rental_duration_ms" bigint NOT NULL,
        "effective_from" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_by" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_rental_pricing" PRIMARY KEY ("id")
      )`,
    );

    await queryRunner.query(
      `CREATE INDEX "IDX_rental_pricing_effective_from" ON "rental_pricing" ("effective_from" DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_rental_pricing_effective_from"`);
    await queryRunner.query(`DROP TABLE "rental_pricing"`);
  }
}
