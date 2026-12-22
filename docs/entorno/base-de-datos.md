# Base de datos y migraciones

## Migraciones

- `pnpm --filter @studio/api db:generate --name <nombre>` genera la migración desde `schema.ts`.
- `pnpm dev` no la aplica: en la base de desarrollo hay que correr `pnpm --filter @studio/api db:migrate`.
- Una tabla nueva también va en `TABLAS` de `apps/api/test/db.ts`.

## Renombrar una tabla o una columna

`db:generate` pregunta en la terminal si es un renombre, y un agente no puede contestar. Entonces:

1. Escribí la migración a mano: `db:generate --custom --name <nombre>`.
2. Regenerá el snapshot desde `schema.ts` en una carpeta temporal: `pnpm exec drizzle-kit generate --dialect postgresql --schema ./src/db/schema.ts --out <carpeta> --casing snake_case`. Copiá el `id` y el `prevId` del snapshot que creó `--custom`.
3. Renombrá también las claves foráneas, las secuencias y las claves primarias.
4. Corré `db:generate`: tiene que decir que no hay cambios.

Ejemplo: la migración `0003_renombrar_horario_y_clase`.

## Consultas con Drizzle

Drizzle escribe las columnas sin la tabla cuando la consulta es de una sola tabla. En una subconsulta con `sql`, `${profesor.id}` sale como `"id"` y puede apuntar a la tabla de adentro. Para ver el SQL sin ejecutarlo: `.toSQL()`.

Le pasa a `clasesUsadasSql` de `pagos.repository.ts`: en un `select` que sale solo de `pago`, su `pago.id` se lee como `asistencia.id` y cuenta mal sin dar error. Funciona en consultas con `join`. En una de una sola tabla, se cuentan las asistencias con `leftJoin(asistencia, ...)`, `count(asistencia.id)` y `groupBy(pago.id)`, como `listarVencidosEnElPeriodo`.

## Bloqueos

- `for update` y `for share` bloquean solo las filas que cumplen el `where` con la foto de la consulta. Una fila que otra transacción está cambiando para que cumpla la condición no se bloquea ni se espera. Para leer el dato nuevo de otra transacción, se bloquea sin esa condición y se compara después. Ejemplo: `bloquearVencimientosDeAnotados` de `clases.repository.ts`.
- El orden de bloqueos de todo el sistema es horario, clases, profesor y después pagos o asistencias. La tabla de cada operación está en [cierre y tablero de liquidaciones](../features/cierre-y-tablero-de-liquidaciones.md), sección "Orden de bloqueos".
- Una fila que la transacción va a pedir `for update` se bloquea antes de insertar algo que la referencia. El `insert` toma `for key share` sobre ella por la clave foránea, y dos transacciones con `for key share` que después piden `for update` se esperan en ciclo (`40P01`). Ejemplo: `registrarPagoEn` llama a `reactivarPorCompra` antes de insertar el pago; lo prueba "dos compras de Martina que se cruzan" en `modules/pagos/test/pagos.test.ts`.
- Los pagos se bloquean siempre en una sola consulta ordenada por `pago.id`, aunque después se elijan o se comparen en otro orden. Si una operación los toma por vencimiento o clase por clase y otra por id, dos pagos de la misma alumna pueden quedar pedidos en orden contrario, y Postgres aborta una con `40P01` (la API responde 500). Ejemplos: `bloquearValidos` de `pagos.repository.ts`, que `elegirPagoParaAsistencia` ordena después por vencimiento, y `seguirAlHorario` de `clases.service.ts`, que toma los pagos de todas las clases que se mueven en una consulta.
