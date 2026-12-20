import { MigrationInterface, QueryRunner } from 'typeorm';

// Keys of the requests that went through an @Idempotent() route (common/idempotency): a repeated request with the same
// key and body gets the stored answer instead of running again. Scoped per user: the key is unique together with it.
export class CreateIdempotencyKeyTable1793133939616 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "idempotency_key" (
        "id" SERIAL NOT NULL,
        "key" UUID NOT NULL,
        "userId" INTEGER NOT NULL,
        "method" VARCHAR(10) NOT NULL,
        "path" VARCHAR(255) NOT NULL,
        "requestHash" VARCHAR(64) NOT NULL,
        "status" VARCHAR(12) NOT NULL,
        "responseStatus" INTEGER,
        "responseBody" JSONB,
        "expiresAt" TIMESTAMP NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "UQ_idempotency_key_userId_key" UNIQUE ("userId", "key"),
        CONSTRAINT "FK_idempotency_key_userId" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_idempotency_key_expiresAt" ON "idempotency_key" ("expiresAt")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "idempotency_key"`);
  }
}
