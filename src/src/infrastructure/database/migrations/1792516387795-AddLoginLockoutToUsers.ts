import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLoginLockoutToUsers1792516387795 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "lockoutCount" INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "lockedUntil" TIMESTAMP NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users"
        DROP COLUMN IF EXISTS "lockedUntil",
        DROP COLUMN IF EXISTS "lockoutCount",
        DROP COLUMN IF EXISTS "failedLoginAttempts"`);
  }
}
