# ADR 0008: El propósito de un archivo es una columna; el prefijo de la clave es informativo

> [🇬🇧 English](./0008-file-purpose-is-a-column.md) · 🇪🇸 **Español**

Estado: aceptada · Fecha: 2026-10-30

## Contexto

Un archivo guardado decía quién es su dueño, qué es (`mime`) y cuánto pesa, pero no para qué sirve: una foto de perfil lo era solo porque `users.avatarFileId` apuntaba a ella. Nada podía listar "todas las fotos" sin un join, el bucket era un árbol plano `aaaa/mm/` y el `DELETE /file/:id` genérico podía borrar lógicamente el archivo al que un usuario aún apuntaba. Las dos soluciones obvias tiran en sentidos distintos: un prefijo de clave ayuda al bucket (ciclo de vida, IAM, la consola) pero no se puede consultar ni aplicar a objetos viejos, y una columna se consulta pero el bucket no la ve.

## Decisión

`file.purpose` (texto de 32 caracteres, constantes en `file-purposes.json`) es la única fuente de verdad. Los objetos nuevos además se guardan bajo `<propósito>/<aaaa>/<mm>/...`, derivado del propósito validado, solo por el bucket. Los objetos existentes nunca se mueven y ningún código interpreta el prefijo: todo usa el `storageKey` de la fila. El propósito es obligatorio en `StoreFileInput`, lo fija el código que llama y nunca el cliente.

## Consecuencias

Filtrar, la guarda de borrado (`FILE-005`, `409`) y una futura retención por propósito son simples `WHERE`. El bucket queda mezclado hasta que las fotos viejas expiren, así que una regla de ciclo de vida de `avatar/` no cubre las anteriores. El prefijo es inmutable: cambiar un propósito requeriría copiar. Un propósito nuevo es una línea en el archivo de constantes, no una migración. Los llamadores propios de `store` en un fork no compilan hasta que pasen un propósito.

## Alternativas consideradas

Un `ENUM` o `CHECK` de PostgreSQL: más pesado de cambiar en una migración que un archivo de constantes, y el servicio ya valida. Solo prefijo: no se puede consultar y los objetos viejos no lo tienen. Copiar los objetos existentes de S3 a claves con prefijo: una ventana con dos copias y un modo de fallo por objeto, sin ganancia de comportamiento. Dejar que el cliente envíe el propósito: decidiría dónde vive su archivo y qué reglas aplican.

## Dónde mirar

- `common/constants/global/file-purposes.json` y `file-purposes.constants.ts`, `common/storage/storage-key.ts`, `repositories/file/file.service.ts`
- `core/file/file.controller.ts` (`remove`), migración `AddPurposeToFile`, `docs/architecture.md` "Files and the profile photo"
