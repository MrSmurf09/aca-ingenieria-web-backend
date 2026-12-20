import { MigrationInterface, QueryRunner } from 'typeorm';

export class BaselineMigration1762523973758 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // PostgreSQL folds unquoted identifiers to lowercase, so the camelCase columns are quoted.
    // There is no ON UPDATE: TypeORM sets "updatedAt" on every update made through the repositories.
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "users" (
        "id" SERIAL NOT NULL,
        "name" TEXT NOT NULL,
        "nickName" VARCHAR(255) NOT NULL UNIQUE,
        "email" VARCHAR(255) NOT NULL UNIQUE,
        "password" TEXT NOT NULL,
        "isState" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id")
    )`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "code_sms" (
        "id" SERIAL NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "code" TEXT NOT NULL,
        "userId" INT NOT NULL,
        PRIMARY KEY ("id"),
        FOREIGN KEY ("userId") REFERENCES "users" ("id")
      )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "code_sms"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
  }
}
