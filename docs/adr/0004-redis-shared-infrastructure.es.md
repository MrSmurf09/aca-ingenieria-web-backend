# ADR 0004: Redis es infraestructura compartida

> [🇬🇧 English](./0004-redis-shared-infrastructure.md) · 🇪🇸 **Español**

<!-- synced-with: docs/adr/0004-redis-shared-infrastructure.md @ b3193fa85d69baf836826b71236278245dc15134 -->

Estado: aceptada · Fecha: 2026-10-29

## Contexto

El envío de correos, la caché de permisos y, opcionalmente, la idempotencia necesitan estado compartido entre peticiones y, más adelante, entre instancias de la app. Hacer el trabajo dentro de la petición convertía un SMTP lento en una API lenta.

## Decisión

Redis es un servicio obligatorio (`REDIS_URL`). Respalda la cola de correos (BullMQ, worker en el mismo proceso), la caché de permisos (`permissions:user:<id>`, TTL de 300 s) y el almacén opcional de idempotencia. Las entradas de caché se invalidan tras el commit de la base de datos; un Redis inalcanzable es un fallo de caché, nunca una petición fallida (salvo el almacén de idempotencia en Redis, que responde 503). `/ready` reporta Redis.

## Consecuencias

La app no arranca sin Redis. Nada durable vive allí salvo los trabajos de correo en cola, y el Redis local no persiste nada. Un cambio en roles, permisos, workspaces o acciones debe llamar la invalidación de `PermissionsCacheService`. Los tests usan solo el índice 15 de Redis.

## Alternativas consideradas

Cola y caché en proceso: descartado porque se rompe con más de una instancia. Un proceso worker aparte: aplazado, la cola y el procesador ya están aislados en `common/queue/`.

## Dónde mirar

- `common/redis/`, `common/queue/`, `common/service/permissions-cache.service.ts`
- `docs/architecture.md`, "Redis, queues and cache"
