# ADR 0006: La observabilidad está apagada salvo que se configure

> [🇬🇧 English](./0006-observability-off-unless-configured.md) · 🇪🇸 **Español**

<!-- synced-with: docs/adr/0006-observability-off-unless-configured.md @ bd1384e894ea709d21c46f7ecc70277266d96d85 -->

Estado: aceptada · Fecha: 2026-10-30

## Contexto

Todo proyecto clonado de esta plantilla necesita trazas y agrupación de errores, pero no todo entorno tiene un colector o un proyecto de Sentry. Las instrumentaciones deben parchear `express` y `pg` antes de que la aplicación los cargue, y Sentry y OpenTelemetry pueden instalar cada uno su propia instrumentación de `http`. Además, los reportes de error son la forma más fácil de filtrar un cuerpo, una cabecera o un token a un tercero.

## Decisión

Ambas herramientas están apagadas salvo que se defina su variable: `OTEL_EXPORTER_OTLP_ENDPOINT` arranca el trazado y `SENTRY_DSN` arranca Sentry; sin ellas no se crea nada, no se envía nada y nada falla. `src/instrumentation.ts` es el primer import de `main.ts`, así que el comando de arranque sigue siendo `node dist/main`. OpenTelemetry es dueño del trazado (solo las instrumentaciones `http`, `express` y `pg`); Sentry es solo de errores, sin integraciones por defecto ni proveedor de trazas propio. `GlobalExceptionFilter` entrega a Sentry los fallos con status 500 o más, y `beforeSend` elimina todo salvo método, ruta, id de usuario y la etiqueta `requestId`.

## Consecuencias

Un proyecto base corre y se prueba sin ninguno de los dos servicios. Encenderlos es una decisión de despliegue (variables), no un cambio de código. Sentry nunca ve un 4xx. La única excepción a "todo 5xx va a Sentry" es el 503 que `/ready` responde mientras la app drena en un apagado ordenado: es esperado y no se reporta (un 503 porque la base de datos o Redis están caídos sí se reporta). Las trazas llevan el span HTTP del servidor y las consultas `pg`; los spans por middleware de `instrumentation-express` no aparecen con Express 5 (comprobado en la app compilada), y se acepta. Solo se exportan trazas: métricas y logs quedan apagados aunque la variable estándar del endpoint esté puesta. El costo es que el camino con los servicios encendidos solo lo ejercitan pruebas que inyectan un exportador en memoria y un transporte de prueba de Sentry, no un colector real.

## Alternativas consideradas

El paquete `auto-instrumentations-node`: mucho más grande que las tres instrumentaciones necesarias. `--require` en el comando de Docker: cambia el comando de arranque y la imagen sin ganar nada sobre un primer import. El trazado propio de Sentry o su `SentryGlobalFilter`: una segunda instrumentación junto a OpenTelemetry, y un filtro que compite con el nuestro.

## Dónde mirar

- `src/instrumentation.ts`, `common/observability/tracing.ts`, `common/observability/sentry.ts`
- `common/filters/global-exception.filter.ts`, `infrastructure/winston/logger.winston.ts`
- `docs/architecture.md`, "Observability"
