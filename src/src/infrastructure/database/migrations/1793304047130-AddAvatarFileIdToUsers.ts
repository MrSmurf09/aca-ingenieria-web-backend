import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAvatarFileIdToUsers1793304047130 implements MigrationInterface {
  name = 'AddAvatarFileIdToUsers1793304047130';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatarFileId" INTEGER`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_users_avatarFileId" FOREIGN KEY ("avatarFileId") REFERENCES "file" ("id") ON DELETE SET NULL`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "FK_users_avatarFileId"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "avatarFileId"`);
  }
}
