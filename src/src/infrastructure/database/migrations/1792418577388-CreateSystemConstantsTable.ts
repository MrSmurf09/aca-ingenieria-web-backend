import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSystemConstantsTable1792418577388 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "system_constants" (
        "id" SERIAL NOT NULL,
        "key" VARCHAR(255) NOT NULL UNIQUE,
        "name" VARCHAR(255) NULL,
        "description" VARCHAR(255) NULL,
        "value" VARCHAR(255) NULL,
        "status" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id")
    )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "system_constants"`);
  }
}
