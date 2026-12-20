# ADR 0001: Los módulos y permisos se crean en la base de datos

> [🇬🇧 English](./0001-modules-and-permissions-in-database.md) · 🇪🇸 **Español**

<!-- synced-with: docs/adr/0001-modules-and-permissions-in-database.md @ b3193fa85d69baf836826b71236278245dc15134 -->

Estado: aceptada · Fecha: 2026-10-29

## Contexto

El modelo de permisos tiene módulos (workspaces), acciones y permisos (un módulo + una acción). Los guards y `@RequirePermission` los referencian por clave. Si la UI pudiera crearlos, una pantalla podría inventar una clave que ningún código verifica, o renombrar una de la que depende el código.

## Decisión

Los módulos y permisos se crean solo en la base de datos (migraciones y seeders). La API y las pantallas de administración pueden editar la etiqueta, el icono y el grupo de un módulo y asignar permisos existentes a roles, pero nunca crear ni renombrar una clave.

## Consecuencias

Un módulo o permiso nuevo es un cambio de código más una migración o seeder, revisado como cualquier otro. Las claves son estables, así que se puede confiar en `WORKSPACE_KEY` y `ACTION_KEY`. Un cliente no puede crear un módulo desde la UI por su cuenta.

## Alternativas consideradas

Crear módulos desde la UI: descartado porque la clave no tendría código detrás. Claves solo en código, sin tabla: descartado porque los roles deben poder editarse en ejecución.

## Dónde mirar

- `common/constants/global/workspace-keys.json`, `action-keys.json`
- `core/permissions-resolver/require-permission.decorator.ts`
- `.claude/specs/` user-roles-permissions spec, decision D13
