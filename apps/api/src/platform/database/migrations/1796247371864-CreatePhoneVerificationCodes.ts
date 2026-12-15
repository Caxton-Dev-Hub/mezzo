import { MigrationInterface, QueryRunner } from "typeorm";

export class CreatePhoneVerificationCodes1796247371864 implements MigrationInterface {
    name = 'CreatePhoneVerificationCodes1796247371864'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "phone_verification_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "code_hash" text NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_phone_verification_codes_id" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_phone_verification_codes_user_id" ON "phone_verification_codes" ("user_id") `);
        await queryRunner.query(`ALTER TABLE "phone_verification_codes" ADD CONSTRAINT "FK_phone_verification_codes_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "phone_verification_codes" DROP CONSTRAINT "FK_phone_verification_codes_user_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_phone_verification_codes_user_id"`);
        await queryRunner.query(`DROP TABLE "phone_verification_codes"`);
    }

}
