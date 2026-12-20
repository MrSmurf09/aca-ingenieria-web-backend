import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateActionTable1792701010136 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "action" (
        "id" SERIAL NOT NULL,
        "key" VARCHAR(40) NOT NULL,
        "label" VARCHAR(80) NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_action_key" UNIQUE ("key")
    )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "action"`);
  }
}
