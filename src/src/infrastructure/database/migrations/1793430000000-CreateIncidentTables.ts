import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateIncidentTables1793430000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "incident" (
        "id" SERIAL NOT NULL,
        "apartmentId" INTEGER,
        "reportedById" INTEGER NOT NULL,
        "title" VARCHAR(120) NOT NULL,
        "description" VARCHAR(2000) NOT NULL,
        "priority" VARCHAR(10) NOT NULL DEFAULT 'medium',
        "status" VARCHAR(12) NOT NULL DEFAULT 'open',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "CK_incident_priority" CHECK ("priority" IN ('low', 'medium', 'high')),
        CONSTRAINT "CK_incident_status" CHECK ("status" IN ('open', 'in_progress', 'resolved', 'closed')),
        CONSTRAINT "FK_incident_apartment" FOREIGN KEY ("apartmentId") REFERENCES "apartment" ("id"),
        CONSTRAINT "FK_incident_reporter" FOREIGN KEY ("reportedById") REFERENCES "users" ("id")
    )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_incident_status" ON "incident" ("status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_incident_reporter" ON "incident" ("reportedById")`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "incident_comment" (
        "id" SERIAL NOT NULL,
        "incidentId" INTEGER NOT NULL,
        "authorId" INTEGER NOT NULL,
        "body" VARCHAR(1000) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "FK_incident_comment_incident" FOREIGN KEY ("incidentId") REFERENCES "incident" ("id"),
        CONSTRAINT "FK_incident_comment_author" FOREIGN KEY ("authorId") REFERENCES "users" ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_incident_comment_incident" ON "incident_comment" ("incidentId")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "incident_comment"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "incident"`);
  }
}
