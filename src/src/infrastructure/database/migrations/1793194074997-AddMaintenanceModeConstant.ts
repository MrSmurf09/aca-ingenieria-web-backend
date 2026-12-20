import { MigrationInterface, QueryRunner } from 'typeorm';

// The maintenance switch (core/maintenance) is the MAINTENANCE_MODE row of system_constants. It is born OFF so the
// operator only has to flip it (`status = true`), in every environment, without remembering the INSERT. An existing row
// is left as it is: re-running never turns the maintenance off or on by itself.
export class AddMaintenanceModeConstant1793194074997 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO "system_constants" ("key", "name", "description", "value", "status")
       VALUES ($1, $1, $2, $3, false)
       ON CONFLICT ("key") DO NOTHING`,
      [
        'MAINTENANCE_MODE',
        'Maintenance mode: status = true closes the API with 503. value = Retry-After in seconds.',
        '300',
      ]
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "system_constants" WHERE "key" = $1`, ['MAINTENANCE_MODE']);
  }
}
