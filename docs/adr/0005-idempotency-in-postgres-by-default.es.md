# ADR 0005: Las claves de idempotencia quedan en PostgreSQL por defecto

> [🇬🇧 English](./0005-idempotency-in-postgres-by-default.md) · 🇪🇸 **Español**

<!-- synced-with: docs/adr/0005-idempotency-in-postgres-by-default.md @ b3193fa85d69baf836826b71236278245dc15134 -->

Estado: aceptada · Fecha: 2026-10-29

## Contexto

Un `POST` con efecto único no debe ejecutarse dos veces cuando el cliente reintenta. El almacén de claves debe sobrevivir a un reinicio y coincidir con la transacción que hizo el trabajo.

## Decisión

La interfaz `IDEMPOTENCY_STORE` tiene dos implementaciones. `postgres` (por defecto) es durable y comparte la disponibilidad de la base de datos. `redis` (`IDEMPOTENCY_STORE_DRIVER=redis`) es opcional: `SET NX EX`, y responde 503 cuando Redis falla en lugar de ejecutar la petición sin protección.

## Consecuencias

Un proyecto base funciona solo con la base de datos para este asunto. Los equipos que necesiten menor latencia cambian el driver con una variable. La purga nocturna limpia el almacén de PostgreSQL; el de Redis vence sus claves por TTL.

## Alternativas consideradas

Solo Redis: descartado porque perder Redis perdería la garantía en pagos y correos. Omitir la verificación si Redis falla: descartado porque permite duplicados en silencio.

## Dónde mirar

- `common/idempotency/`, `repositories/idempotency-key/idempotency-key.module.ts`
- `docs/architecture.md`, "Idempotency"
