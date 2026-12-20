import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFileTable1793299619331 implements MigrationInterface {
  name = 'CreateFileTable1793299619331';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "file" (
        "id" SERIAL NOT NULL,
        "ownerId" INTEGER NOT NULL,
        "originalName" VARCHAR(255) NOT NULL,
        "mime" VARCHAR(100) NOT NULL,
        "size" INTEGER NOT NULL,
        "storageKey" VARCHAR(255) NOT NULL,
        "driver" VARCHAR(20) NOT NULL,
        "checksum" VARCHAR(64) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_file_storageKey" UNIQUE ("storageKey"),
        CONSTRAINT "FK_file_ownerId" FOREIGN KEY ("ownerId") REFERENCES "users" ("id")
    )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_file_ownerId" ON "file" ("ownerId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_file_deletedAt" ON "file" ("deletedAt")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "file"`);
  }
}
