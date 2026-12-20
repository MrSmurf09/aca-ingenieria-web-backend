import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserPermissionOverrideTable1792704130568 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "user_permission_override" (
        "id" SERIAL NOT NULL,
        "userId" INTEGER NOT NULL,
        "permissionId" INTEGER NOT NULL,
        "effect" VARCHAR(10) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_user_permission_override_userId_permissionId" UNIQUE ("userId", "permissionId"),
        CONSTRAINT "FK_user_permission_override_userId" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_user_permission_override_permissionId" FOREIGN KEY ("permissionId") REFERENCES "permission" ("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_permission_override_userId" ON "user_permission_override" ("userId")`
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_permission_override_permissionId" ON "user_permission_override" ("permissionId")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_permission_override"`);
  }
}
