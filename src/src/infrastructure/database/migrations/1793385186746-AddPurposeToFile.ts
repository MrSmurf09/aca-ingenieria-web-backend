import { MigrationInterface, QueryRunner } from 'typeorm';

// The purpose words are written out on purpose: a migration is a frozen snapshot and must not change if the constants
// in common/constants/global/file-purposes.json do.
export class AddPurposeToFile1793385186746 implements MigrationInterface {
  name = 'AddPurposeToFile1793385186746';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "file" ADD COLUMN IF NOT EXISTS "purpose" VARCHAR(32) NOT NULL DEFAULT 'general'`
    );
    await queryRunner.query(
      `UPDATE "file" SET "purpose" = 'avatar' WHERE "id" IN (SELECT "avatarFileId" FROM "users" WHERE "avatarFileId" IS NOT NULL)`
    );
    // No default afterwards: a caller that forgets the purpose fails loudly instead of becoming `general`.
    await queryRunner.query(`ALTER TABLE "file" ALTER COLUMN "purpose" DROP DEFAULT`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_file_purpose_ownerId" ON "file" ("purpose", "ownerId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_file_purpose_ownerId"`);
    await queryRunner.query(`ALTER TABLE "file" DROP COLUMN IF EXISTS "purpose"`);
  }
}
