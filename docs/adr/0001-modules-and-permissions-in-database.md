# ADR 0001: Modules and permissions are created in the database

> 🇬🇧 **English** · [🇪🇸 Español](./0001-modules-and-permissions-in-database.es.md)

Status: accepted · Date: 2026-10-29

## Context

The permission model has modules (workspaces), actions and permissions (a module + an action). Guards and `@RequirePermission` reference them by key. Letting the UI create them would let a screen mint a key that no code checks, or rename one that code depends on.

## Decision

Modules and permissions are created only in the database (migrations and seeders). The API and the admin screens may edit a module's label, icon and group and assign existing permissions to roles, but never create or rename a key.

## Consequences

A new module or permission is a code change plus a migration or seeder, reviewed like any other. Keys stay stable, so `WORKSPACE_KEY` and `ACTION_KEY` in `common/constants/global/` can be trusted. A client cannot self-serve a new module from the UI.

## Alternatives considered

Creating modules from the UI: rejected because the key would have no code behind it. Keys in code only, no table: rejected because roles need to be edited at runtime.

## Where to look

- `common/constants/global/workspace-keys.json`, `action-keys.json`
- `core/permissions-resolver/require-permission.decorator.ts`
- `.claude/specs/` user-roles-permissions spec, decision D13
