import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPhoneVerifiedAtToUsers1796247371863 implements MigrationInterface {
    name = 'AddPhoneVerifiedAtToUsers1796247371863'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "phone_verified_at" TIMESTAMP WITH TIME ZONE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "phone_verified_at"`);
    }

}
