import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateApartmentTables1793400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "apartment" (
        "id" SERIAL NOT NULL,
        "tower" VARCHAR(20) NOT NULL,
        "number" VARCHAR(10) NOT NULL,
        "floor" INTEGER NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id")
    )`);
    // A deleted apartment must not block creating the same tower and number again.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_apartment_tower_number" ON "apartment" ("tower", "number") WHERE "deletedAt" IS NULL`
    );
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "apartment_resident" (
        "id" SERIAL NOT NULL,
        "apartmentId" INTEGER NOT NULL,
        "userId" INTEGER NOT NULL,
        "relation" VARCHAR(10) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_apartment_resident_user" UNIQUE ("userId"),
        CONSTRAINT "FK_apartment_resident_apartment" FOREIGN KEY ("apartmentId") REFERENCES "apartment" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_apartment_resident_user" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE
    )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "apartment_resident"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "apartment"`);
  }
}
