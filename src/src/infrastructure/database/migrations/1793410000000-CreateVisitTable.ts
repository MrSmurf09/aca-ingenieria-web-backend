import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateVisitTable1793410000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "visit" (
        "id" SERIAL NOT NULL,
        "apartmentId" INTEGER NOT NULL,
        "createdById" INTEGER NOT NULL,
        "visitorName" VARCHAR(120) NOT NULL,
        "visitorDocument" VARCHAR(30) NOT NULL,
        "vehiclePlate" VARCHAR(10),
        "visitDate" DATE NOT NULL,
        "status" VARCHAR(10) NOT NULL DEFAULT 'expected',
        "checkedInAt" TIMESTAMPTZ,
        "checkedOutAt" TIMESTAMPTZ,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "CK_visit_status" CHECK ("status" IN ('expected', 'inside', 'left', 'cancelled')),
        CONSTRAINT "FK_visit_apartment" FOREIGN KEY ("apartmentId") REFERENCES "apartment" ("id"),
        CONSTRAINT "FK_visit_creator" FOREIGN KEY ("createdById") REFERENCES "users" ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_visit_apartment_date" ON "visit" ("apartmentId", "visitDate")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "visit"`);
  }
}
