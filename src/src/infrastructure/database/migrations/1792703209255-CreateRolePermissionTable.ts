import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRolePermissionTable1792703209255 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "role_permission" (
        "id" SERIAL NOT NULL,
        "roleId" INTEGER NOT NULL,
        "permissionId" INTEGER NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_role_permission_roleId_permissionId" UNIQUE ("roleId", "permissionId"),
        CONSTRAINT "FK_role_permission_roleId" FOREIGN KEY ("roleId") REFERENCES "role" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_role_permission_permissionId" FOREIGN KEY ("permissionId") REFERENCES "permission" ("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_role_permission_roleId" ON "role_permission" ("roleId")`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_role_permission_permissionId" ON "role_permission" ("permissionId")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "role_permission"`);
  }
}
