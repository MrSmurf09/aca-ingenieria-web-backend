import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateLogErrorTable1792460277931 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "log_error" (
        "id" SERIAL NOT NULL,
        "level" VARCHAR(20) NOT NULL,
        "message" TEXT NOT NULL,
        "stack" TEXT NULL,
        "context" VARCHAR(255) NULL,
        "requestId" VARCHAR(100) NULL,
        "userId" INTEGER NULL,
        "url" VARCHAR(500) NULL,
        "method" VARCHAR(10) NULL,
        "statusCode" INTEGER NULL,
        "errorCode" VARCHAR(100) NULL,
        "request" TEXT NULL,
        "additionalInfo" TEXT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id")
    )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_log_error_requestId" ON "log_error" ("requestId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_log_error_createdAt" ON "log_error" ("createdAt")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "log_error"`);
  }
}
