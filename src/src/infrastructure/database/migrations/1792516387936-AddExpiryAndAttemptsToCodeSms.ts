import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddExpiryAndAttemptsToCodeSms1792516387936 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Codes that already exist get a fresh 10-minute window; new ones receive their expiry from the service.
    await queryRunner.query(`ALTER TABLE "code_sms"
        ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP NOT NULL DEFAULT (now() + interval '10 minutes'),
        ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "code_sms"
        DROP COLUMN IF EXISTS "attempts",
        DROP COLUMN IF EXISTS "expiresAt"`);
  }
}
