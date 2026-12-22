import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBookingTables1793420000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "common_area" (
        "id" SERIAL NOT NULL,
        "name" VARCHAR(80) NOT NULL,
        "description" VARCHAR(300) NOT NULL DEFAULT '',
        "capacity" INTEGER NOT NULL,
        "openTime" TIME NOT NULL,
        "closeTime" TIME NOT NULL,
        "requiresApproval" BOOLEAN NOT NULL DEFAULT true,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_common_area_name" ON "common_area" (lower("name")) WHERE "deletedAt" IS NULL`
    );
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "reservation" (
        "id" SERIAL NOT NULL,
        "commonAreaId" INTEGER NOT NULL,
        "apartmentId" INTEGER NOT NULL,
        "createdById" INTEGER NOT NULL,
        "date" DATE NOT NULL,
        "startTime" TIME NOT NULL,
        "endTime" TIME NOT NULL,
        "status" VARCHAR(10) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "CK_reservation_status" CHECK ("status" IN ('pending', 'approved', 'rejected', 'cancelled')),
        CONSTRAINT "CK_reservation_hours" CHECK ("endTime" > "startTime"),
        CONSTRAINT "FK_reservation_area" FOREIGN KEY ("commonAreaId") REFERENCES "common_area" ("id"),
        CONSTRAINT "FK_reservation_apartment" FOREIGN KEY ("apartmentId") REFERENCES "apartment" ("id"),
        CONSTRAINT "FK_reservation_creator" FOREIGN KEY ("createdById") REFERENCES "users" ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reservation_slot" ON "reservation" ("commonAreaId", "date")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "reservation"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "common_area"`);
  }
}
