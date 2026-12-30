// types
import { ActionSeedItem, PermissionSeedItem, RoleSeedItem, WorkspaceSeedItem } from './catalog.types';

// Structural reference data, identical in every environment (local/qa/production) — unlike the
// `users` seed. Started as the frontend's old mock menu plus the two administration workspaces; the
// demo groups were removed later (user-roles-permissions spec: PRODUCTS in Flow 14; FORMS, CONTROL_PANEL
// and SETTINGS in Flow 25), each with a migration that deletes the already-seeded rows, since this
// seeder only upserts. The user's own profile (/settings) is not a workspace: every signed-in user
// reaches it from the navbar's user menu.

export const actionCatalog: ActionSeedItem[] = [
  { key: 'VIEW', label: 'View' },
  { key: 'CREATE', label: 'Create' },
  { key: 'EDIT', label: 'Edit' },
  { key: 'DELETE', label: 'Delete' },
  { key: 'MANAGE', label: 'Manage' },
];

// Order matters: a parent must appear before its children (parentKey is resolved by a prior lookup).
export const workspaceCatalog: WorkspaceSeedItem[] = [
  { key: 'HOME', label: 'Inicio', route: '/home', icon: 'FiHome', group: 0, sortOrder: 0, parentKey: null },
  {
    key: 'APARTMENTS',
    label: 'Apartamentos',
    route: '/apartments',
    icon: 'FiLayers',
    group: 0,
    sortOrder: 1,
    parentKey: null,
  },
  { key: 'VISITS', label: 'Visitas', route: '/visits', icon: 'FiUserCheck', group: 0, sortOrder: 2, parentKey: null },
  {
    key: 'RESERVATIONS',
    label: 'Reservas',
    route: '/reservations',
    icon: 'FiCalendar',
    group: 0,
    sortOrder: 3,
    parentKey: null,
  },
  // No route: it only grants permissions; the screen is a tab of Reservas.
  { key: 'COMMON_AREAS', label: 'Zonas comunes', route: '', icon: 'FiGrid', group: 0, sortOrder: 4, parentKey: null },
  {
    key: 'INCIDENTS',
    label: 'Incidencias',
    route: '/incidents',
    icon: 'FiAlertTriangle',
    group: 0,
    sortOrder: 5,
    parentKey: null,
  },
  {
    key: 'USERS_ADMINISTRATION',
    label: 'Usuarios',
    route: '/admin/users',
    icon: 'FiUsers',
    group: 1,
    sortOrder: 0,
    parentKey: null,
  },
  {
    // Gates the permissions-administration and catalog endpoints, and leads to the catalog administration
    // screen (roles, permissions matrix, workspaces, actions — Flow 24). A user's own permissions are still
    // edited inside their /admin/users/:id screen (Flow 21).
    key: 'PERMISSIONS_ADMINISTRATION',
    label: 'Permisos',
    route: '/admin/catalog',
    icon: 'FiShield',
    group: 1,
    sortOrder: 1,
    parentKey: null,
  },
  {
    // Gates reading and deleting files the caller does not own. It has no page and no VIEW permission, so it
    // never shows up in the nav menu; an owner always reaches their own files without it.
    key: 'FILES_ADMINISTRATION',
    label: 'Archivos',
    route: '',
    icon: 'FiFile',
    group: 1,
    sortOrder: 2,
    parentKey: null,
  },
  // Read-only view of the audit trail and of the server errors. Only the admin role holds it.
  {
    key: 'LOGS_ADMINISTRATION',
    label: 'Registros',
    route: '/admin/logs',
    icon: 'FiActivity',
    group: 1,
    sortOrder: 6,
    parentKey: null,
  },
];

// VIEW on HOME; VIEW/CREATE/EDIT/DELETE on USERS_ADMINISTRATION; VIEW/MANAGE on PERMISSIONS_ADMINISTRATION; MANAGE on FILES_ADMINISTRATION.
export const permissionCatalog: PermissionSeedItem[] = [
  { workspaceKey: 'HOME', actionKey: 'VIEW' },
  { workspaceKey: 'USERS_ADMINISTRATION', actionKey: 'VIEW' },
  { workspaceKey: 'USERS_ADMINISTRATION', actionKey: 'CREATE' },
  { workspaceKey: 'USERS_ADMINISTRATION', actionKey: 'EDIT' },
  { workspaceKey: 'USERS_ADMINISTRATION', actionKey: 'DELETE' },
  { workspaceKey: 'PERMISSIONS_ADMINISTRATION', actionKey: 'VIEW' },
  { workspaceKey: 'PERMISSIONS_ADMINISTRATION', actionKey: 'MANAGE' },
  { workspaceKey: 'FILES_ADMINISTRATION', actionKey: 'MANAGE' },
  { workspaceKey: 'LOGS_ADMINISTRATION', actionKey: 'VIEW' },
  { workspaceKey: 'APARTMENTS', actionKey: 'VIEW' },
  { workspaceKey: 'APARTMENTS', actionKey: 'CREATE' },
  { workspaceKey: 'APARTMENTS', actionKey: 'EDIT' },
  { workspaceKey: 'APARTMENTS', actionKey: 'DELETE' },
  { workspaceKey: 'VISITS', actionKey: 'VIEW' },
  { workspaceKey: 'VISITS', actionKey: 'CREATE' },
  { workspaceKey: 'VISITS', actionKey: 'EDIT' },
  { workspaceKey: 'VISITS', actionKey: 'DELETE' },
  { workspaceKey: 'VISITS', actionKey: 'MANAGE' },
  { workspaceKey: 'COMMON_AREAS', actionKey: 'VIEW' },
  { workspaceKey: 'COMMON_AREAS', actionKey: 'CREATE' },
  { workspaceKey: 'COMMON_AREAS', actionKey: 'EDIT' },
  { workspaceKey: 'COMMON_AREAS', actionKey: 'DELETE' },
  { workspaceKey: 'RESERVATIONS', actionKey: 'VIEW' },
  { workspaceKey: 'RESERVATIONS', actionKey: 'CREATE' },
  { workspaceKey: 'RESERVATIONS', actionKey: 'EDIT' },
  { workspaceKey: 'RESERVATIONS', actionKey: 'DELETE' },
  { workspaceKey: 'RESERVATIONS', actionKey: 'MANAGE' },
  { workspaceKey: 'INCIDENTS', actionKey: 'VIEW' },
  { workspaceKey: 'INCIDENTS', actionKey: 'CREATE' },
  { workspaceKey: 'INCIDENTS', actionKey: 'EDIT' },
  { workspaceKey: 'INCIDENTS', actionKey: 'DELETE' },
  { workspaceKey: 'INCIDENTS', actionKey: 'MANAGE' },
];

export const roleCatalog: RoleSeedItem[] = [
  { key: 'admin', label: 'Administrador', permissions: permissionCatalog },
  {
    key: 'member',
    label: 'Miembro',
    permissions: [{ workspaceKey: 'HOME', actionKey: 'VIEW' }],
  },
  {
    key: 'porter',
    label: 'Portería',
    permissions: [
      { workspaceKey: 'HOME', actionKey: 'VIEW' },
      { workspaceKey: 'APARTMENTS', actionKey: 'VIEW' },
      { workspaceKey: 'VISITS', actionKey: 'VIEW' },
      { workspaceKey: 'VISITS', actionKey: 'CREATE' },
      { workspaceKey: 'VISITS', actionKey: 'EDIT' },
      { workspaceKey: 'VISITS', actionKey: 'MANAGE' },
      { workspaceKey: 'RESERVATIONS', actionKey: 'VIEW' },
      { workspaceKey: 'RESERVATIONS', actionKey: 'MANAGE' },
      { workspaceKey: 'INCIDENTS', actionKey: 'VIEW' },
      { workspaceKey: 'INCIDENTS', actionKey: 'CREATE' },
    ],
  },
  {
    key: 'resident',
    label: 'Residente',
    // No HOME: a resident goes straight to their own modules (the administrator removed the panel from this role).
    permissions: [
      { workspaceKey: 'VISITS', actionKey: 'VIEW' },
      { workspaceKey: 'VISITS', actionKey: 'CREATE' },
      { workspaceKey: 'VISITS', actionKey: 'EDIT' },
      { workspaceKey: 'VISITS', actionKey: 'DELETE' },
      { workspaceKey: 'COMMON_AREAS', actionKey: 'VIEW' },
      { workspaceKey: 'RESERVATIONS', actionKey: 'VIEW' },
      { workspaceKey: 'RESERVATIONS', actionKey: 'CREATE' },
      { workspaceKey: 'RESERVATIONS', actionKey: 'EDIT' },
      { workspaceKey: 'INCIDENTS', actionKey: 'VIEW' },
      { workspaceKey: 'INCIDENTS', actionKey: 'CREATE' },
      { workspaceKey: 'INCIDENTS', actionKey: 'EDIT' },
    ],
  },
];
