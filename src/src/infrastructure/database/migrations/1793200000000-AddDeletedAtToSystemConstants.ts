import { MigrationInterface, QueryRunner } from 'typeorm';

// AddDeletedAtToAllTables left out system_constants, but its entity extends BaseEntity (which carries `deletedAt`), so
// every read of the table failed with "column SystemConstantEntity.deletedAt does not exist". The maintenance guard
// then could not read its switch and let every request through: the maintenance mode never closed the API.
// Nullable and without a default, like the other tables: existing rows stay visible.
export class AddDeletedAtToSystemConstants1793200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "system_constants" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "system_constants" DROP COLUMN IF EXISTS "deletedAt"`);
  }
}
