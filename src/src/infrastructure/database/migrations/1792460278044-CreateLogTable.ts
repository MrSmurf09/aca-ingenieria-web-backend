import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateLogTable1792460278044 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "log" (
        "id" SERIAL NOT NULL,
        "action" VARCHAR(255) NOT NULL,
        "method" VARCHAR(10) NOT NULL,
        "url" VARCHAR(500) NULL,
        "params" TEXT NULL,
        "query" TEXT NULL,
        "body" TEXT NULL,
        "description" TEXT NULL,
        "status" VARCHAR(10) NOT NULL,
        "statusCode" INTEGER NULL,
        "userId" INTEGER NULL,
        "actor" VARCHAR(255) NULL,
        "module" VARCHAR(150) NULL,
        "requestId" VARCHAR(100) NULL,
        "durationMs" INTEGER NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id")
    )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_log_requestId" ON "log" ("requestId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_log_createdAt" ON "log" ("createdAt")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "log"`);
  }
}
