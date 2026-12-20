import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRefreshTokenTable1792516387657 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "refresh_token" (
        "id" SERIAL NOT NULL,
        "userId" INTEGER NOT NULL,
        "tokenHash" VARCHAR(64) NOT NULL,
        "familyId" UUID NOT NULL,
        "expiresAt" TIMESTAMP NOT NULL,
        "revokedAt" TIMESTAMP NULL,
        "replacedBy" INTEGER NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_refresh_token_tokenHash" UNIQUE ("tokenHash"),
        CONSTRAINT "FK_refresh_token_userId" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_refresh_token_userId" ON "refresh_token" ("userId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_refresh_token_familyId" ON "refresh_token" ("familyId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "refresh_token"`);
  }
}
