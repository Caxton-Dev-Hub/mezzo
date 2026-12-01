import { MigrationInterface, QueryRunner } from "typeorm";

export class AddLedgerEntriesCreatedAtIndex1787900000000 implements MigrationInterface {
    name = 'AddLedgerEntriesCreatedAtIndex1787900000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX "IDX_ledger_entries_created_at" ON "ledger_entries" ("created_at" DESC)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_ledger_entries_created_at"`);
    }
}
