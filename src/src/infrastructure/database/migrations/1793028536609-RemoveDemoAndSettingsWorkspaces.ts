import { MigrationInterface, QueryRunner } from 'typeorm';

// Removes the remaining demo workspaces inherited from the old frontend mock (FORMS, CONTROL_PANEL with TERMS and
// CONDITIONS) and SETTINGS, whose only page (the user's own profile) is reached from the navbar's user menu and is
// open to every signed-in user (user-roles-permissions spec, Flow 25). The catalog seeder only upserts, so dropping
// the rows from catalog.data.ts alone would leave them in every environment that already ran it.
const REMOVED_KEYS = ['TERMS', 'CONDITIONS', 'CONTROL_PANEL', 'FORMS', 'SETTINGS'];

export class RemoveDemoAndSettingsWorkspaces1793028536609 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Explicit order instead of relying on ON DELETE CASCADE: overrides and role grants, then permissions,
    // then children before their parent.
    const permissionIds = `SELECT "p"."id" FROM "permission" "p"
      JOIN "workspace" "w" ON "w"."id" = "p"."workspaceId" WHERE "w"."key" = ANY($1)`;
    await queryRunner.query(`DELETE FROM "user_permission_override" WHERE "permissionId" IN (${permissionIds})`, [
      REMOVED_KEYS,
    ]);
    await queryRunner.query(`DELETE FROM "role_permission" WHERE "permissionId" IN (${permissionIds})`, [REMOVED_KEYS]);
    await queryRunner.query(`DELETE FROM "permission" WHERE "id" IN (${permissionIds})`, [REMOVED_KEYS]);
    await queryRunner.query(`DELETE FROM "workspace" WHERE "key" = ANY($1) AND "parentId" IS NOT NULL`, [REMOVED_KEYS]);
    await queryRunner.query(`DELETE FROM "workspace" WHERE "key" = ANY($1)`, [REMOVED_KEYS]);
  }

  // Restores the rows as the catalog seeder created them: VIEW on SETTINGS, FORMS, TERMS and CONDITIONS, all granted
  // to the admin role and SETTINGS also to the member role (when those roles exist). Per-user overrides that pointed
  // at them cannot be recovered.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`INSERT INTO "workspace" ("key", "label", "route", "icon", "group", "sortOrder", "parentId")
      VALUES
        ('SETTINGS', 'Ajustes', '/settings', 'FiSettings', 0, 1, NULL),
        ('FORMS', 'Formularios', '', 'FiFileText', 0, 2, NULL),
        ('CONTROL_PANEL', 'Panel de control', '', 'FiSliders', 1, 2, NULL)
      ON CONFLICT ("key") DO NOTHING`);
    await queryRunner.query(`INSERT INTO "workspace" ("key", "label", "route", "icon", "group", "sortOrder", "parentId")
      SELECT "child"."key", "child"."label", '', "child"."icon", 1, "child"."sortOrder", "parent"."id"
      FROM (VALUES ('TERMS', 'Términos', 'FiBookOpen', 0), ('CONDITIONS', 'Condiciones', 'FiCheckSquare', 1))
        AS "child" ("key", "label", "icon", "sortOrder")
      CROSS JOIN "workspace" "parent" WHERE "parent"."key" = 'CONTROL_PANEL'
      ON CONFLICT ("key") DO NOTHING`);
    await queryRunner.query(`INSERT INTO "permission" ("workspaceId", "actionId")
      SELECT "w"."id", "a"."id" FROM "workspace" "w" CROSS JOIN "action" "a"
      WHERE "w"."key" IN ('SETTINGS', 'FORMS', 'TERMS', 'CONDITIONS') AND "a"."key" = 'VIEW'
      ON CONFLICT ("workspaceId", "actionId") DO NOTHING`);
    await queryRunner.query(`INSERT INTO "role_permission" ("roleId", "permissionId")
      SELECT "r"."id", "p"."id" FROM "role" "r"
      CROSS JOIN "permission" "p" JOIN "workspace" "w" ON "w"."id" = "p"."workspaceId"
      WHERE ("r"."key" = 'admin' AND "w"."key" IN ('SETTINGS', 'FORMS', 'TERMS', 'CONDITIONS'))
        OR ("r"."key" = 'member' AND "w"."key" = 'SETTINGS')
      ON CONFLICT ("roleId", "permissionId") DO NOTHING`);
  }
}
