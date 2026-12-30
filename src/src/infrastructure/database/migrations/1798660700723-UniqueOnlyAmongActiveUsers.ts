import { MigrationInterface, QueryRunner } from 'typeorm';

// A deleted user (soft delete) used to keep its email and nickname reserved forever, so an administrator who deleted an
// account by mistake, or a person who comes back, could never reuse them. Uniqueness now counts only the accounts that are
// not deleted. The names keep the words "email" and "nickName": the 409 mapping in UserService reads them.
export class UniqueOnlyAmongActiveUsers1798660700723 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // The old rule may be a constraint or a plain unique index depending on how the table was first created.
    for (const name of ['users_email_key', 'users_nickName_key']) {
      await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "${name}"`);
      await queryRunner.query(`DROP INDEX IF EXISTS "${name}"`);
    }
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "users_email_active_key" ON "users" ("email") WHERE "deletedAt" IS NULL`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "users_nickName_active_key" ON "users" ("nickName") WHERE "deletedAt" IS NULL`
    );
  }

  // Fails when a deleted and an active account now share an email or nickname: that is the data the old rule forbade.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "users_nickName_active_key"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "users_email_active_key"`);
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "users_email_key" UNIQUE ("email")`);
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "users_nickName_key" UNIQUE ("nickName")`);
  }
}
