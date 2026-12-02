import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserNickname1796247400000 implements MigrationInterface {
  name = 'AddUserNickname1796247400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD "nickname" character varying(80)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "nickname"`);
  }
}
