import { MigrationInterface, QueryRunner } from 'typeorm';

// Removes the PRODUCTS demo group (PRODUCTS, PRODUCTS_SPORTS, PRODUCTS_GAMES) inherited from the old frontend mock
// (user-roles-permissions spec, Flow 14). The catalog seeder only upserts, so dropping the rows from catalog.data.ts
// alone would leave them in every environment that already ran it.
const DEMO_KEYS = ['PRODUCTS_SPORTS', 'PRODUCTS_GAMES', 'PRODUCTS'];

export class RemoveProductsDemoWorkspaces1793022486276 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Explicit order instead of relying on ON DELETE CASCADE: overrides and role grants, then permissions,
    // then children before their parent.
    const permissionIds = `SELECT "p"."id" FROM "permission" "p"
      JOIN "workspace" "w" ON "w"."id" = "p"."workspaceId" WHERE "w"."key" = ANY($1)`;
    await queryRunner.query(`DELETE FROM "user_permission_override" WHERE "permissionId" IN (${permissionIds})`, [
      DEMO_KEYS,
    ]);
    await queryRunner.query(`DELETE FROM "role_permission" WHERE "permissionId" IN (${permissionIds})`, [DEMO_KEYS]);
    await queryRunner.query(`DELETE FROM "permission" WHERE "id" IN (${permissionIds})`, [DEMO_KEYS]);
    await queryRunner.query(`DELETE FROM "workspace" WHERE "key" = ANY($1) AND "parentId" IS NOT NULL`, [DEMO_KEYS]);
    await queryRunner.query(`DELETE FROM "workspace" WHERE "key" = ANY($1)`, [DEMO_KEYS]);
  }

  // Restores the rows as the catalog seeder created them (VIEW on both leaves, granted to the admin role when it
  // exists). Per-user overrides that pointed at them cannot be recovered.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`INSERT INTO "workspace" ("key", "label", "route", "icon", "group", "sortOrder", "parentId")
      VALUES ('PRODUCTS', 'Productos', '/products', 'FiShoppingBag', 0, 2, NULL)
      ON CONFLICT ("key") DO NOTHING`);
    await queryRunner.query(`INSERT INTO "workspace" ("key", "label", "route", "icon", "group", "sortOrder", "parentId")
      SELECT "child"."key", "child"."label", '/products', "child"."icon", 0, "child"."sortOrder", "parent"."id"
      FROM (VALUES ('PRODUCTS_SPORTS', 'Deportes', 'FiActivity', 0), ('PRODUCTS_GAMES', 'Juegos', 'FiPlayCircle', 1))
        AS "child" ("key", "label", "icon", "sortOrder")
      CROSS JOIN "workspace" "parent" WHERE "parent"."key" = 'PRODUCTS'
      ON CONFLICT ("key") DO NOTHING`);
    await queryRunner.query(`INSERT INTO "permission" ("workspaceId", "actionId")
      SELECT "w"."id", "a"."id" FROM "workspace" "w" CROSS JOIN "action" "a"
      WHERE "w"."key" IN ('PRODUCTS_SPORTS', 'PRODUCTS_GAMES') AND "a"."key" = 'VIEW'
      ON CONFLICT ("workspaceId", "actionId") DO NOTHING`);
    await queryRunner.query(`INSERT INTO "role_permission" ("roleId", "permissionId")
      SELECT "r"."id", "p"."id" FROM "role" "r"
      CROSS JOIN "permission" "p" JOIN "workspace" "w" ON "w"."id" = "p"."workspaceId"
      WHERE "r"."key" = 'admin' AND "w"."key" IN ('PRODUCTS_SPORTS', 'PRODUCTS_GAMES')
      ON CONFLICT ("roleId", "permissionId") DO NOTHING`);
  }
}
