import { MigrationInterface, QueryRunner } from 'typeorm';

export class OneAccountPerVerifiedPhone1797700000000 implements MigrationInterface {
  name = 'OneAccountPerVerifiedPhone1797700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ADD verified_phone character varying(40)`);
    await queryRunner.query(
      `WITH verified AS (
         SELECT id,
                phone_verified_at,
                '234' || regexp_replace(regexp_replace(phone, '\\D', '', 'g'), '^(234)?0?', '') AS number
         FROM users
         WHERE phone IS NOT NULL AND phone_verified_at IS NOT NULL
       ),
       first_holder AS (
         SELECT DISTINCT ON (number) id, number
         FROM verified
         ORDER BY number, phone_verified_at, id
       )
       UPDATE users u
       SET verified_phone = first_holder.number
       FROM first_holder
       WHERE first_holder.id = u.id`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_cca0e7a0937b4fe23f6ab953e1" ON users (verified_phone)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_cca0e7a0937b4fe23f6ab953e1"`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN verified_phone`);
  }
}
