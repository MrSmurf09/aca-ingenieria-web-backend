# ADR 0002: El idioma viaja en Accept-Language

> [🇬🇧 English](./0002-language-from-accept-language.md) · 🇪🇸 **Español**

<!-- synced-with: docs/adr/0002-language-from-accept-language.md @ b3193fa85d69baf836826b71236278245dc15134 -->

Estado: aceptada · Fecha: 2026-10-29

## Contexto

La API devuelve mensajes de error que las personas leen. El `Accept-Language` propio del navegador sigue al sistema operativo, no al idioma elegido en la app, así que una UI en español sobre un SO en inglés recibía errores en inglés.

## Decisión

El servidor lee `Accept-Language` en cada petición (`resolveLocale`, en el contexto de la petición) y traduce los mensajes de error desde un catálogo en/es. El primer idioma soportado (`en`) es el de respaldo y el de `log_error`. Los clientes envían la cabecera de forma explícita según su propio ajuste de idioma.

## Consecuencias

Los textos de error viven en el catálogo, nunca en los handlers. Un idioma nuevo es una entrada en `SUPPORTED_LOCALES` más su catálogo. Los logs quedan en un solo idioma para poder buscarlos. Los clientes deben enviar la cabecera; un valor ausente o desconocido cae a `en`.

## Alternativas consideradas

Idioma guardado en el perfil del usuario: descartado porque las rutas públicas (login, recuperación) aún no tienen usuario. Un parámetro `?lang=`: descartado porque ensucia las URLs y las cachés.

## Dónde mirar

- `common/constants/global/locale.constants.ts`
- `common/utils/resolve-locale.ts`
- `common/middleware/request-context.middleware.ts`
