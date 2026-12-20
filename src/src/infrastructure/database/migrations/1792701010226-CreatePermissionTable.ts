import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePermissionTable1792701010226 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "permission" (
        "id" SERIAL NOT NULL,
        "workspaceId" INTEGER NOT NULL,
        "actionId" INTEGER NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_permission_workspaceId_actionId" UNIQUE ("workspaceId", "actionId"),
        CONSTRAINT "FK_permission_workspaceId" FOREIGN KEY ("workspaceId") REFERENCES "workspace" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_permission_actionId" FOREIGN KEY ("actionId") REFERENCES "action" ("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_permission_workspaceId" ON "permission" ("workspaceId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_permission_actionId" ON "permission" ("actionId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "permission"`);
  }
}
