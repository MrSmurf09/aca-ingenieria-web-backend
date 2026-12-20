# ADR 0003: Soft delete for deleted data, isActive for disabled

> 🇬🇧 **English** · [🇪🇸 Español](./0003-soft-delete-vs-is-active.es.md)

Status: accepted · Date: 2026-10-29

## Context

Two different ideas looked alike: a record that was deleted and one that is only switched off. Mixing them made lists, logins and restores ambiguous.

## Decision

`BaseEntity.deletedAt` (soft delete, via `BaseRepository.softDelete()`/`restore()`) means deleted for everyone: `find*` skip it and a soft-deleted user cannot log in or refresh. `isActive`/`isState` means disabled but still listed for admins. Hard `delete()` is only for data that expires or is rebuilt (codes, tokens, join rows).

## Consequences

Business data is recoverable and auditable. Unique columns stay unique including deleted rows; a project that needs to reuse an email adds a partial unique index. Raw SQL does not filter `deletedAt`, so it must add the condition by hand.

## Alternatives considered

Only `isActive`: rejected because disabled records would still appear everywhere. Hard delete everywhere: rejected because data could not be recovered.

## Where to look

- `common/entities/base.entity.ts`, `common/repositories/base.repository.ts`
- `docs/architecture.md`, "Soft delete"
