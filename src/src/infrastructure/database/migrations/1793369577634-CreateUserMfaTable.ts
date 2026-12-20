import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserMfaTable1793369577634 implements MigrationInterface {
  name = 'CreateUserMfaTable1793369577634';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "user_mfa" (
        "id" SERIAL NOT NULL,
        "userId" INTEGER NOT NULL,
        "secretEncrypted" TEXT NOT NULL,
        "confirmedAt" TIMESTAMP NULL,
        "lastUsedStep" BIGINT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_user_mfa_userId" UNIQUE ("userId"),
        CONSTRAINT "FK_user_mfa_userId" FOREIGN KEY ("userId") REFERENCES "users" ("id")
    )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_mfa"`);
  }
}
