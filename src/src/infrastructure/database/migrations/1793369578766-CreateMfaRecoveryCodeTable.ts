import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMfaRecoveryCodeTable1793369578766 implements MigrationInterface {
  name = 'CreateMfaRecoveryCodeTable1793369578766';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "mfa_recovery_code" (
        "id" SERIAL NOT NULL,
        "userId" INTEGER NOT NULL,
        "codeHash" TEXT NOT NULL,
        "lookupHash" CHAR(64) NOT NULL,
        "usedAt" TIMESTAMP NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        PRIMARY KEY ("id"),
        CONSTRAINT "FK_mfa_recovery_code_userId" FOREIGN KEY ("userId") REFERENCES "users" ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_mfa_recovery_code_userId" ON "mfa_recovery_code" ("userId")`
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_mfa_recovery_code_lookup" ON "mfa_recovery_code" ("userId", "lookupHash")`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "mfa_recovery_code"`);
  }
}
