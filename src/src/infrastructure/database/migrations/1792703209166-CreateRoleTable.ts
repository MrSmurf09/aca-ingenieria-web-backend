import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRoleTable1792703209166 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "role" (
        "id" SERIAL NOT NULL,
        "key" VARCHAR(40) NOT NULL,
        "label" VARCHAR(80) NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_role_key" UNIQUE ("key")
    )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "role"`);
  }
}
