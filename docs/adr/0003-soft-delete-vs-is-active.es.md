# ADR 0003: Borrado lógico para lo eliminado, isActive para lo deshabilitado

> [🇬🇧 English](./0003-soft-delete-vs-is-active.md) · 🇪🇸 **Español**

<!-- synced-with: docs/adr/0003-soft-delete-vs-is-active.md @ b3193fa85d69baf836826b71236278245dc15134 -->

Estado: aceptada · Fecha: 2026-10-29

## Contexto

Dos ideas parecidas se confundían: un registro eliminado y uno solo apagado. Mezclarlas volvía ambiguos los listados, los inicios de sesión y las restauraciones.

## Decisión

`BaseEntity.deletedAt` (borrado lógico, con `BaseRepository.softDelete()`/`restore()`) significa eliminado para todos: `find*` lo omite y un usuario eliminado no puede iniciar sesión ni refrescar. `isActive`/`isState` significa deshabilitado pero aún listado para administradores. El `delete()` real es solo para datos que expiran o se reconstruyen (códigos, tokens, tablas de unión).

## Consecuencias

Los datos de negocio son recuperables y auditables. Las columnas únicas siguen siendo únicas incluso con filas eliminadas; un proyecto que necesite reutilizar un correo agrega un índice único parcial. El SQL crudo no filtra `deletedAt`, así que debe agregar la condición a mano.

## Alternativas consideradas

Solo `isActive`: descartado porque los registros deshabilitados seguirían apareciendo en todas partes. Borrado real en todo: descartado porque no se podrían recuperar los datos.

## Dónde mirar

- `common/entities/base.entity.ts`, `common/repositories/base.repository.ts`
- `docs/architecture.md`, "Soft delete"
