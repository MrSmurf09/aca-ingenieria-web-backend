import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserIdentityTable1793369570544 implements MigrationInterface {
  name = 'CreateUserIdentityTable1793369570544';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "user_identity" (
        "id" SERIAL NOT NULL,
        "userId" INTEGER NOT NULL,
        "provider" VARCHAR(32) NOT NULL,
        "providerUserId" VARCHAR(255) NOT NULL,
        "lastLoginAt" TIMESTAMP NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_user_identity_provider_providerUserId" UNIQUE ("provider", "providerUserId"),
        CONSTRAINT "UQ_user_identity_userId_provider" UNIQUE ("userId", "provider"),
        CONSTRAINT "FK_user_identity_userId" FOREIGN KEY ("userId") REFERENCES "users" ("id")
    )`);
    // One `password` identity per existing account, soft-deleted ones included so a restore keeps its identity.
    await queryRunner.query(`INSERT INTO "user_identity" ("userId", "provider", "providerUserId")
        SELECT "id", 'password', "id"::text FROM "users" ON CONFLICT DO NOTHING`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_identity"`);
  }
}
