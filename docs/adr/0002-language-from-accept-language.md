# ADR 0002: The language travels in Accept-Language

> 🇬🇧 **English** · [🇪🇸 Español](./0002-language-from-accept-language.es.md)

Status: accepted · Date: 2026-10-29

## Context

The API returns error messages that people read. The browser's own `Accept-Language` follows the operating system, not the language the user picked in the app, so a Spanish UI on an English OS got English errors.

## Decision

The server reads `Accept-Language` on every request (`resolveLocale`, in the request context) and translates error messages from an en/es catalog. The first supported locale (`en`) is the fallback and the language of `log_error`. Clients send the header explicitly from their own language setting.

## Consequences

Error texts live in the catalog, never in the handlers. A new language is an entry in `SUPPORTED_LOCALES` plus its catalog. Logs stay in one language so they can be searched. Clients must send the header; a missing or unknown value falls back to `en`.

## Alternatives considered

A language stored on the user profile: rejected because public routes (login, recovery) have no user yet. A `?lang=` query parameter: rejected because it pollutes URLs and caches.

## Where to look

- `common/constants/global/locale.constants.ts`
- `common/utils/resolve-locale.ts`
- `common/middleware/request-context.middleware.ts`
