export interface ActionSeedItem {
  key: string;
  label: string;
}

export interface WorkspaceSeedItem {
  key: string;
  label: string;
  route: string;
  // A react-icons/fi export name (e.g. "FiHome") — the frontend's nav-icon map
  // (features/authentication/lib/authentication.util.ts) resolves this string against
  // an explicit, curated set of imported icon components, never a dynamic import by name.
  icon: string;
  group: number;
  sortOrder: number;
  parentKey: string | null;
}

export interface PermissionSeedItem {
  workspaceKey: string;
  actionKey: string;
}

export interface RoleSeedItem {
  key: string;
  label: string;
  permissions: PermissionSeedItem[];
}
