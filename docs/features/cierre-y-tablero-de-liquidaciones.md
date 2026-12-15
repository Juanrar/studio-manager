# Cierre y tablero de liquidaciones

**Estado:** pendiente  
**Depende de:** verificacion-de-agentes  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; el cierre no se pisa con cambios de asistencias y congela el monto que el admin confirmó; cada mes lista solo a los profesores dados de alta hasta ese mes; "Por horario" muestra lo que tuvieron las clases; el CSV neutraliza las fórmulas.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice). Cada tarea arregla un error que un test de reproducción confirmó. El código entre paréntesis (C15, L7, L6, C17, L8) es el de esa revisión.

## Para qué

El cierre de una liquidación congela un sueldo. Hoy ese sueldo puede no ser el que el admin vio, ni el que suman las asistencias del mes. Los otros errores muestran profesores que no existían en el mes, rótulos de meses pasados con datos de hoy, y un CSV que una planilla puede interpretar como fórmulas.

## Qué se decidió

- Cada mes lista solo a los profesores que ya existían (estudio, 2026-12-15). Un profesor aparece en el resumen, el tablero y Liquidar de un mes si su día de alta es anterior o igual al último día de ese mes. El día de alta es el `vigente_desde` de su primer porcentaje, que `crearProfesorEn` escribe con el día del alta. Tampoco se puede cerrar la liquidación de un mes anterior al alta.
- El cierre confirma un monto. El admin cierra por el sueldo que vio. Si la API calcula otro, responde 422 con el monto nuevo y no cierra.
- "Por horario" agrupa por lo que tuvieron las clases: una fila por cada estilo, día y hora de inicio que tuvieron las clases de ese horario en el mes. Si el horario cambió a mitad de mes, salen dos filas. Es una decisión por defecto y se puede cambiar.

## Qué no se hace

- El conteo de suplencias del tablero, que sigue con el titular actual del horario como decide `tablero-de-liquidaciones.md`.

## Tareas

### Tarea 1: el cierre no se coordina con las asistencias (C15)

Hoy `cerrarLiquidacion` (`apps/api/src/modules/liquidaciones/liquidaciones.service.ts:57-99`) no abre una transacción ni bloquea nada: lee las asistencias y después inserta la liquidación. Si en el medio se borra o se registra una asistencia de ese profesor y mes, o se registra una suplencia, el monto cerrado no coincide con las asistencias. Con la suplencia, la clase se paga dos veces: 650 a Erik y 780 a Iaru, por una asistencia de 1300.

Después del arreglo, el cierre corre en una transacción que bloquea la fila del profesor (`for update`), lee las asistencias y guarda la liquidación. `verificarMesAbierto`, que usan registrar y borrar una asistencia y cambiar el profesor de una clase, bloquea la fila del profesor con `for share` antes de mirar. Así el cierre y esas operaciones van una después de la otra, y la segunda ve lo que hizo la primera.

Los tests siguen el método de `docs/entorno/tests-api.md` ("Errores y concurrencia"): una transacción del test toma el bloqueo, y adentro la operación corre con `lock_timeout` y tiene que fallar con `55P03`.

- [ ] Test: con la fila del profesor bloqueada `for share` por una transacción del test, cerrar su liquidación falla con `55P03`.
- [ ] Test: con la fila del profesor bloqueada `for update` por una transacción del test, registrar una asistencia, borrarla y cambiar el profesor de una clase de ese mes fallan con `55P03`.

### Tarea 2: la confirmación del cierre muestra un sueldo viejo (L7)

Hoy el diálogo de cierre (`apps/web/src/features/liquidaciones/Liquidar.tsx:67`, `:73` y `:116`) muestra el sueldo del tablero cargado al entrar, y el `POST` lleva solo `{ profesorId, periodo }`. Si mientras tanto otra computadora anota una asistencia, el admin confirma "¿Cerrar la liquidación de Lucía Gómez por $2.000?" y la API congela $2.600. Después del cierre, "Sueldo" pasa a $2.600 sin ningún aviso.

Después del arreglo, el `POST` lleva el `monto` confirmado (en el esquema de `packages/shared`). La API lo compara con el que calcula dentro de la transacción de la tarea 1. Si difiere, responde 422 "El sueldo cambió: ahora es $2.600. Revisalo antes de cerrar" y no cierra. La web muestra el error en el diálogo y vuelve a pedir el tablero.

- [ ] Test: cerrar con un monto distinto del calculado responde 422 y no crea la liquidación. Con el monto calculado responde 201.
- [ ] Test: el `POST` de la web lleva el monto que muestra el diálogo. Con un 422, el diálogo muestra el error y el sueldo se actualiza.

### Tarea 3: un profesor dado de alta después del mes aparece en ese mes (L6)

Hoy `liquidaciones.service.ts:28` lista a todos los activos y a los inactivos con asistencias. Pedro, dado de alta el 3 de diciembre, aparece en noviembre con $0 y "sin cerrar" en `/api/liquidaciones`, en `/api/tablero` y en Liquidar, que muestra "1 de 2 profesores pagados". También aparece en junio de 2025. La API deja cerrar su noviembre por $0.

- [ ] Test: con Pedro dado de alta el 3 de diciembre, la liquidación de noviembre no lo lista y la de diciembre sí.
- [ ] Test: el tablero de noviembre no lo lista.
- [ ] Test: cerrar su noviembre responde 422.
- [ ] `liquidaciones.md:19` ("El resumen muestra a todos los profesores activos, aunque no tengan asistencias") dice la regla nueva.

### Tarea 4: "Por horario" muestra el horario de hoy en meses pasados (C17)

Hoy la ficha del profesor en el tablero arma "Por horario" con el estilo, el día y la hora actuales del horario (`apps/api/src/modules/tablero/tablero.repository.ts:44-47`), y ordena las filas por ellos (`tablero.service.ts:145-152`). Si en abril el horario pasó de "Hip-Hop" los martes a "Hip-Hop Avanzado" los jueves, marzo muestra "Hip-Hop Avanzado · Jueves · 19:00" para clases que fueron "Hip-Hop" los martes. Un cambio a mitad de mes junta las cuatro clases en una sola fila. Los montos y las cantidades están bien.

- [ ] Test: después del cambio de abril, marzo muestra una fila "Hip-Hop", martes, 19:00, con 2 clases, 2 asistencias y 1300.
- [ ] Test: con el cambio el 15 de marzo, marzo muestra dos filas: martes "Hip-Hop" con 2 clases, y jueves "Hip-Hop Avanzado" con 2 clases, ordenadas por día y hora.
- [ ] Test: un cambio de la hora de inicio en abril no cambia la hora que muestra marzo.

### Tarea 5: el CSV no neutraliza las fórmulas (L8)

Hoy `apps/web/src/features/liquidaciones/csv.ts:6-9` escribe los textos tal cual. Un alumno llamado "=1+1 García", un pack "+54 9 11", "-Pack especial" o "@SUMA(A1)", o un estilo `=HIPERVINCULO(...)`, se abren como fórmulas en una planilla. Las comillas no alcanzan para neutralizarlas.

Después del arreglo, una celda de texto que empieza con `=`, `+`, `-`, `@`, tabulación o retorno de carro lleva un apóstrofo delante. Los montos son números y no cambian.

- [ ] Test: "=1+1 García" sale como `'=1+1 García`, y lo mismo con `+`, `-` y `@`.
- [ ] Test: un estilo con fórmula y punto y coma sale entre comillas, con el apóstrofo adentro.
- [ ] Test: un monto de -500 sale como número, sin apóstrofo.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `modules/liquidaciones/test/liquidaciones.test.ts`, cierre con el profesor bloqueado | Sacar la transacción o el bloqueo del cierre |
| `modules/liquidaciones/test/liquidaciones.test.ts`, operaciones con el profesor bloqueado | Sacar el bloqueo de `verificarMesAbierto` |
| `modules/liquidaciones/test/liquidaciones.test.ts`, monto distinto | Volver a congelar el monto calculado sin compararlo |
| `features/liquidaciones/test/liquidar.test.tsx`, monto en el `POST` y 422 | Dejar de mandar el monto, o no mostrar el error |
| `modules/liquidaciones/test/liquidaciones.test.ts`, profesor dado de alta después | Volver a listar a todos los activos |
| `modules/tablero/test/tablero.test.ts`, tablero sin el profesor nuevo | Filtrar en liquidaciones y no en el tablero |
| `modules/liquidaciones/test/liquidaciones.test.ts`, cierre antes del alta | Dejar cerrar un mes anterior al alta |
| `modules/tablero/test/tablero.test.ts`, rótulo de un mes pasado | Volver a leer el estilo y el día del horario |
| `modules/tablero/test/tablero.test.ts`, cambio a mitad de mes | Agrupar solo por horario |
| `modules/tablero/test/tablero.test.ts`, hora de un mes pasado | Volver a leer la hora del horario |
| `features/liquidaciones/test/csv.test.ts`, celdas con fórmulas | Sacar el apóstrofo |
| `features/liquidaciones/test/csv.test.ts`, monto negativo | Ponerle el apóstrofo también a los números |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar "/liquidaciones?periodo=:periodo" "/liquidaciones/:profesor" --rol admin`.
