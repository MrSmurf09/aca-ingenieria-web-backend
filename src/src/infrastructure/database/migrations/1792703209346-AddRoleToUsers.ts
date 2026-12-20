import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRoleToUsers1792703209346 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "roleId" INTEGER NULL`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_users_roleId" FOREIGN KEY ("roleId") REFERENCES "role" ("id") ON DELETE SET NULL`
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_users_roleId" ON "users" ("roleId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_users_roleId"`);
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "FK_users_roleId"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "roleId"`);
  }
}
