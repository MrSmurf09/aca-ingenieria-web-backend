import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWorkspaceTable1792701010037 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "workspace" (
        "id" SERIAL NOT NULL,
        "key" VARCHAR(80) NOT NULL,
        "label" VARCHAR(120) NOT NULL,
        "route" VARCHAR(160) NULL,
        "icon" VARCHAR(80) NULL,
        "group" INTEGER NOT NULL DEFAULT 0,
        "sortOrder" INTEGER NOT NULL DEFAULT 0,
        "parentId" INTEGER NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_workspace_key" UNIQUE ("key"),
        CONSTRAINT "FK_workspace_parentId" FOREIGN KEY ("parentId") REFERENCES "workspace" ("id") ON DELETE SET NULL
    )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_workspace_parentId" ON "workspace" ("parentId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "workspace"`);
  }
}
