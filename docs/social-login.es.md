# Receta: login social (Google, Apple)

> [🇬🇧 English](./social-login.md) · 🇪🇸 **Español**

<!-- synced-with: docs/social-login.md @ bd1384e894ea709d21c46f7ecc70277266d96d85 -->

La plantilla entrega solo los puntos de extensión: la tabla `user_identity` y la compuerta de dos pasos. No hay ningún proveedor OAuth conectado ni se instaló dependencia OAuth. Así agrega uno un proyecto sin rehacer la base.

## Lo que la plantilla ya te da

- `user_identity` (`repositories/user-identity/`): `provider`, `providerUserId`, `userId`, `lastLoginAt`, única por `(provider, providerUserId)` y por `(userId, provider)`. Agrega la clave del proveedor (`GOOGLE`, `APPLE`) a `common/constants/global/identity-providers.json`.
- `AuthenticationService.challengeIfEnrolled` / `buildSession`: la única compuerta por la que pasa todo primer factor (ver [ADR 0007](./adr/0007-mfa-challenge-opaque-and-stored.es.md)).

## Pasos

1. **Contrato.** Define una interfaz `IdentityProvider { key; authenticate(input): Promise<{ providerUserId; email? }> }` en `core/authentication/providers/` y registra las implementaciones bajo un token de inyección `IDENTITY_PROVIDERS` (un arreglo vacío hasta que un proyecto agregue una).
2. **Ruta.** Un `POST /authentication/<provider>` que reciba el ID token (o el código de autorización con su verificador PKCE) desde el frontend. Dale `@Throttle(THROTTLE.AUTH)` y una etiqueta `@Audit`. No aceptes un `redirect_uri` del cliente; guarda los permitidos en configuración.
3. **Verifica tú el token**, con las llaves publicadas del proveedor (JWKS, en caché): firma, `iss` (valor exacto), `aud` (tu client id), `exp` y `nonce` si enviaste uno. Rechaza todo lo demás con la misma respuesta genérica de una contraseña incorrecta.
4. **Enlaza por `(provider, sub)`, nunca solo por correo.** Busca la identidad por `(provider, providerUserId = sub)`. Una identidad desconocida solo puede enlazarse a una cuenta existente después de que el usuario pruebe esa cuenta (por ejemplo, con la sesión iniciada o con el código por correo); enlazar solo por un correo coincidente permite que quien controle una dirección en el proveedor tome la cuenta. Para un usuario totalmente nuevo, crea la cuenta y su identidad en una sola transacción.
5. **Continúa por la compuerta.** No llames `buildSession` directamente: llama al mismo método que usa `login`, para que una cuenta con verificación en dos pasos reciba el desafío `mfaRequired`. Una sesión creada solo con el proveedor se saltaría el segundo factor.
6. **Cierre.** Actualiza `lastLoginAt`, agrega pruebas de integración (un token falsificado, un `aud` incorrecto, un token vencido, las reglas de enlace, la compuerta MFA) y una migración solo si necesitas más columnas.

## Lo que queda fuera de la plantilla

Los secretos del cliente y la configuración en la consola del proveedor son de cada proyecto y viven en variables de entorno, nunca en el repositorio.
