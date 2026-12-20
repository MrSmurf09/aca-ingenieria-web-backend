import { MigrationInterface, QueryRunner } from 'typeorm';

// Tables whose entity extends BaseEntity, which now carries `deletedAt` (@DeleteDateColumn): TypeORM's find* then
// skips rows with a date there, and BaseRepository.softDelete()/restore() set and clear it. Nullable and without a
// default, so existing rows stay visible.
const TABLES = [
  'users',
  'refresh_token',
  'user_permission_override',
  'role',
  'log',
  'role_permission',
  'log_error',
  'code_sms',
  'action',
  'permission',
  'workspace',
];

export class AddDeletedAtToAllTables1793133556170 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [...TABLES].reverse()) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "deletedAt"`);
    }
  }
}
