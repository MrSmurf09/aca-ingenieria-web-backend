import { MigrationInterface, QueryRunner } from 'typeorm';

// PERMISSIONS_ADMINISTRATION was a pure permission gate with an empty route, kept out of the menu (Flow 10). It now
// leads to the catalog administration screen (user-roles-permissions spec, Flow 24). catalog.data.ts carries the new
// route, but the catalog seeder only runs while its flag is on, so environments that already ran it need this update.
export class SetPermissionsAdministrationRoute1793110087034 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE "workspace" SET "route" = $1 WHERE "key" = $2`, [
      '/admin/catalog',
      'PERMISSIONS_ADMINISTRATION',
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE "workspace" SET "route" = $1 WHERE "key" = $2`, ['', 'PERMISSIONS_ADMINISTRATION']);
  }
}
