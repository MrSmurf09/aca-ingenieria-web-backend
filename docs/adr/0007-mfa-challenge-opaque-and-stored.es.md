# ADR 0007: El desafío de MFA es opaco y guardado, los secretos van cifrados y no se derivan de SECRET_KEY

> [🇬🇧 English](./0007-mfa-challenge-opaque-and-stored.md) · 🇪🇸 **Español**

<!-- synced-with: docs/adr/0007-mfa-challenge-opaque-and-stored.md @ bd1384e894ea709d21c46f7ecc70277266d96d85 -->

Estado: aceptada · Fecha: 2026-10-30

## Contexto

La verificación en dos pasos (TOTP) agrega un paso entre el primer factor (contraseña o código por correo) y la sesión. Tres elecciones no se ven en el código y cada una tenía una alternativa más obvia: qué es el "desafío" entre los dos pasos, dónde vive el secreto TOTP y con qué clave, y qué rutas deben pasar por la compuerta.

`JwtStrategyService` acepta cualquier token firmado con `SECRET_KEY` que lleve un `id`, así que algo firmado igual podría presentarse como access token. TOTP, a diferencia de una contraseña, necesita recuperar el secreto, por lo que no se puede guardar como hash. `verification-code` ya termina en una sesión completa, así que controlar solo `login` dejaría una vía para saltarse el segundo factor.

## Decisión

El desafío es un token aleatorio opaco (256 bits) guardado en Redis bajo su SHA-256 durante 300 segundos, con 5 intentos y un solo uso; nunca es un JWT. El secreto TOTP se cifra con AES-256-GCM usando su propia clave, `MFA_ENCRYPTION_KEY` (32 bytes, base64), guardado como `v1:<iv>:<tag>:<data>`; la clave jamás se deriva de `SECRET_KEY`. `login` y `verification-code` pasan por la misma compuerta, y el desafío recuerda el primer factor para que la sesión final conserve su `amr`. Los códigos de recuperación se guardan con hash Argon2, como las contraseñas, y cada fila lleva además un valor de búsqueda (HMAC-SHA-256 hexadecimal del código normalizado, clave derivada por HKDF de `MFA_ENCRYPTION_KEY`, sin variable nueva) para que la comprobación halle una sola fila y cueste como máximo una verificación Argon2 en vez de hasta diez; se descartó un hash rápido como verificador porque 50 bits se pueden forzar tras una filtración, por eso Argon2 se mantiene.

## Consecuencias

El login falla cerrado si Redis cae (no se puede emitir un desafío). Rotar `SECRET_KEY` cierra las sesiones de todos pero no deja a nadie fuera del segundo factor; perder `MFA_ENCRYPTION_KEY` deja ilegibles todos los secretos inscritos, así que se respalda como cualquier otra clave, y el prefijo `v1:` permite que una clave nueva conviva con filas viejas. La misma clave (vía HKDF) alimenta la columna de búsqueda de los códigos de recuperación, así que rotarla también invalida esos valores; no hay respaldo porque nada se publicó con la forma anterior. Un proyecto que agregue una vía de login (login social) debe pasarla por la misma compuerta. Apagar `MFA_ENABLED` degrada a las cuentas inscritas a solo contraseña. No hay reinicio por un administrador: quien pierde el dispositivo y los códigos de recuperación queda fuera hasta que un proyecto lo agregue.

## Alternativas consideradas

Un JWT firmado como desafío: sin estado, pero la guardia JWT lo aceptaría como access token. Una clave derivada de `SECRET_KEY` (HKDF): sin variable extra, pero rotar el secreto del JWT dejaría fuera a todos los usuarios inscritos. Guardar el secreto TOTP como hash: imposible, el servidor debe calcular el código. Controlar solo `login`: deja el código por correo como entrada de un solo factor.

## Dónde mirar

- `core/mfa/` (desafío, flujo, controlador) y `core/authentication/authentication.service.ts` (`challengeIfEnrolled`, `verifyMfa`)
- `common/service/secret-cipher.service.ts`, `common/service/totp.service.ts`
- `repositories/user-mfa/`, `repositories/user-identity/`
- `docs/architecture.md`, "Identities and two-step verification"
