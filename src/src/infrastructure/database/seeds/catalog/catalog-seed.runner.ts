// libraries
import { DataSource } from 'typeorm';

// data
import { actionCatalog, permissionCatalog, roleCatalog, workspaceCatalog } from './catalog.data';

// Idempotent upsert by `key` for every catalog table. Runs in every environment (see
// seeders-flag.ts's CATALOG_SEEDERS_ACTIVE_KEY — independent from the `users` seed's flag).
export async function runCatalogSeed(dataSource: DataSource): Promise<void> {
  const actionIdByKey = await upsertActions(dataSource);
  const workspaceIdByKey = await upsertWorkspaces(dataSource);
  const permissionIdByKey = await upsertPermissions(dataSource, workspaceIdByKey, actionIdByKey);
  await upsertRoles(dataSource, permissionIdByKey);
}

async function upsertActions(dataSource: DataSource): Promise<Map<string, number>> {
  const idByKey = new Map<string, number>();
  for (const action of actionCatalog) {
    const [row] = await dataSource.query<{ id: number }[]>(
      'INSERT INTO "action" ("key", "label") VALUES ($1, $2) ' +
        'ON CONFLICT ("key") DO UPDATE SET "label" = EXCLUDED."label" RETURNING "id"',
      [action.key, action.label]
    );
    idByKey.set(action.key, row.id);
  }
  console.log(`[seed][catalog] ${actionCatalog.length} actions upserted.`);
  return idByKey;
}

async function upsertWorkspaces(dataSource: DataSource): Promise<Map<string, number>> {
  const idByKey = new Map<string, number>();
  for (const workspace of workspaceCatalog) {
    // workspaceCatalog lists parents before children, so parentKey is already in idByKey here.
    const parentId = workspace.parentKey ? (idByKey.get(workspace.parentKey) ?? null) : null;
    const [row] = await dataSource.query<{ id: number }[]>(
      'INSERT INTO "workspace" ("key", "label", "route", "icon", "group", "sortOrder", "parentId") VALUES ($1, $2, $3, $4, $5, $6, $7) ' +
        'ON CONFLICT ("key") DO UPDATE SET ' +
        '"label" = EXCLUDED."label", "route" = EXCLUDED."route", "icon" = EXCLUDED."icon", "group" = EXCLUDED."group", ' +
        '"sortOrder" = EXCLUDED."sortOrder", "parentId" = EXCLUDED."parentId" RETURNING "id"',
      [workspace.key, workspace.label, workspace.route, workspace.icon, workspace.group, workspace.sortOrder, parentId]
    );
    idByKey.set(workspace.key, row.id);
  }
  console.log(`[seed][catalog] ${workspaceCatalog.length} workspaces upserted.`);
  return idByKey;
}

async function upsertPermissions(
  dataSource: DataSource,
  workspaceIdByKey: Map<string, number>,
  actionIdByKey: Map<string, number>
): Promise<Map<string, number>> {
  const idByKey = new Map<string, number>();
  for (const permission of permissionCatalog) {
    const workspaceId = workspaceIdByKey.get(permission.workspaceKey);
    const actionId = actionIdByKey.get(permission.actionKey);
    if (!workspaceId || !actionId) {
      throw new Error(
        `[seed][catalog] unknown workspaceKey/actionKey: ${permission.workspaceKey}/${permission.actionKey}`
      );
    }
    const [row] = await dataSource.query<{ id: number }[]>(
      'INSERT INTO "permission" ("workspaceId", "actionId") VALUES ($1, $2) ' +
        'ON CONFLICT ("workspaceId", "actionId") DO UPDATE SET "isActive" = true RETURNING "id"',
      [workspaceId, actionId]
    );
    idByKey.set(`${permission.workspaceKey}.${permission.actionKey}`, row.id);
  }
  console.log(`[seed][catalog] ${permissionCatalog.length} permissions upserted.`);
  return idByKey;
}

async function upsertRoles(dataSource: DataSource, permissionIdByKey: Map<string, number>): Promise<void> {
  for (const role of roleCatalog) {
    const [row] = await dataSource.query<{ id: number }[]>(
      'INSERT INTO "role" ("key", "label") VALUES ($1, $2) ' +
        'ON CONFLICT ("key") DO UPDATE SET "label" = EXCLUDED."label" RETURNING "id"',
      [role.key, role.label]
    );
    const roleId = row.id;

    const permissionIds = role.permissions.map(({ workspaceKey, actionKey }) => {
      const permissionId = permissionIdByKey.get(`${workspaceKey}.${actionKey}`);
      if (!permissionId)
        throw new Error(`[seed][catalog] unknown permission for role "${role.key}": ${workspaceKey}.${actionKey}`);
      return permissionId;
    });

    // Full replace, same reasoning as RoleService.assignPermissions: the catalog always declares
    // the complete desired set for this role, not an incremental add/remove.
    await dataSource.query('DELETE FROM "role_permission" WHERE "roleId" = $1', [roleId]);
    for (const permissionId of permissionIds) {
      await dataSource.query('INSERT INTO "role_permission" ("roleId", "permissionId") VALUES ($1, $2)', [
        roleId,
        permissionId,
      ]);
    }
    console.log(`[seed][catalog] role "${role.key}" upserted with ${permissionIds.length} permissions.`);
  }
}
