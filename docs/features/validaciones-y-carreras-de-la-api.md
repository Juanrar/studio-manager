# Validaciones y carreras de la API

**Estado:** en curso  
**Depende de:** verificacion-de-agentes  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; ningún valor fuera de tope ni un DNI repetido da 500; la búsqueda encuentra `%` y `_`; dos compras del mismo alumno no terminan en deadlock; la baja automática no da de baja a quien está comprando.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice). Cada tarea arregla un error que un test de reproducción confirmó. El código entre paréntesis (C5, C6, C8, C14, C16) es el de esa revisión.

## Para qué

Son errores de severidad baja. Algunos valores dan 500 en lugar de un error claro, una búsqueda no encuentra lo que debería, y dos carreras poco probables terminan en un 500 o en una baja equivocada.

## Qué se decidió

Los topes son decisiones por defecto y se pueden cambiar:

- Los ids van de 1 a `Number.MAX_SAFE_INTEGER`.
- `pagina` va de 1 a 100.000.
- `cantidadClases` de un pack va de 1 a 1000.
- `precio` va hasta 1.000.000.000 pesos. Con ese tope, el valor de una clase por 10.000 puntos básicos sigue siendo un entero seguro, y `aplicarPorcentaje` no falla.

## Tareas

### Tarea 1: `patronContiene` no escapa `%` ni `_` (C5)

Hoy `patronContiene` (`apps/api/src/lib/postgres.ts:14-16`) cambia cada `%` y cada `_` por el texto literal `${caracter}`, porque la barra del template escapa el `$`. Cualquier búsqueda con `%` o `_` no encuentra nada.

- [x] Test: `patronContiene('50%_')` da `%50\%\_%`.
- [x] Test: `q=Ana_Paula` encuentra a "Ana_Paula Gómez" y no a "AnaXPaula Gómez", y `q=50%` encuentra a "Promo 50% Becada".

El arreglo escapa también la barra invertida, que es el carácter de escape por defecto de `like` en Postgres. Sin eso, `a\_` armaba `%a\\_%`, y la primera barra escapaba a la segunda y dejaba el `_` como comodín. El test unitario lo cubre. El test de la API agrega a "Promo 500 Becada", que un `%` sin escapar encontraría. `patronContiene` es el único lugar de la API que arma un `like` con texto del usuario: lo usa solo la búsqueda de `alumnos.repository.ts`.

La revisión de la tarea 1 encontró que `unaccent` convierte `％`, `＿` y `＼` (ancho completo) en `%`, `_` y `\` después del escape, y una búsqueda con `％` listaba a todos. `patronContiene` normaliza el texto con NFKC antes de escapar, así esos caracteres llegan al escape ya convertidos.

- [x] Test (`lib/test/postgres.test.ts`): `50％＿` se escapa como `50%_`. Salió de la revisión.

### Tarea 2: editar un profesor con un DNI repetido responde 500 (C6)

Hoy `actualizarProfesor` (`apps/api/src/modules/profesores/profesores.service.ts:53-61`) no traduce la violación del índice único del DNI. La web manda el DNI en cada edición (`ProfesorForm.tsx:79-94`), así que el formulario muestra "Error interno del servidor" sin marcar el campo. El alta sí responde 422 "Ya existe un profesor con ese DNI".

- [x] Test: un `PATCH` con el DNI de otro profesor responde 422 "Ya existe un profesor con ese DNI" y no cambia nada.

El arreglo usa el patrón de `alumnos.service.ts`: una función `traducirDniRepetido` que llaman el alta y la edición. La web no cambia. `mostrarErrorDeApi` pone el 422 en el aviso del formulario, igual que en el alta del profesor y en el alumno. Ninguno de los tres marca el campo DNI, porque la API no manda `detalles` en un 422.

Las otras restricciones únicas no tienen este hueco en una edición:

- `usuario_email_unique`: `actualizarUsuarioSchema` no acepta `email`, así que un `PATCH` no puede repetirlo. El alta ya lo traduce.
- `alumno_dni_unique`: `actualizarAlumno` ya lo traduce.
- `pack` no tiene restricciones únicas.
- `porcentaje_profesor_vigencia_uq` y `asistencia_clase_alumno_uq` solo se tocan en altas, que ya los traducen.
- `clase_horario_semana_uq`: `generarClases` usa `onConflictDoNothing`, y `adoptarClaseUnica` asigna una clase única a un horario recién creado, que todavía no tiene clases.
- `liquidacion_profesor_periodo_uq`: `cerrarLiquidacion` bloquea al profesor (`for update`) y después mira si el mes ya está cerrado, así que dos cierres del mismo profesor van uno después del otro y el segundo responde 422.

### Tarea 3: valores sin tope dan 500 (C8)

Hoy no hay topes, y estos casos responden 500:

- Un pack con 3.000.000.000 clases.
- `GET /api/alumnos/99999999999999999999`, por el error `22003` de Postgres. `idParamSchema` lo usan todas las rutas con `:id`.
- Un pack con precio 1e19.

Un pack con precio 1e16 se guarda (201), y después cada asistencia de un pago de ese pack responde 500. `pagina` tampoco tiene máximo. El formulario de packs usa el mismo esquema, así que esos valores llegan también desde la pantalla.

- [x] Test: un pack con 1001 clases, con precio 1.000.000.001 o con precio 1e19 responde 400 con el campo. Con 1000 clases y precio 1.000.000.000 responde 201.
- [x] Test: el id 99999999999999999999 y `pagina=100001` responden 400.
- [x] Test: el formulario de packs marca el precio y la cantidad fuera de tope.

Los topes viven en `packages/shared`. `idSchema` e `idEnTextoSchema` (en `comun.ts`) reemplazan a los `idSchema` locales de `asistencias.ts`, `clases.ts`, `horarios.ts` y `pagos.ts`, a los ids de consulta de `horarios.ts`, `pagos.ts` y `liquidaciones.ts`, y al id de `idParamSchema`. Un id del cuerpo también daba 500: `POST /api/pagos` con `alumnoId: 99999999999999999999` llegaba a Postgres y fallaba con `22003`. Por eso se agregó un test en `pagos.test.ts` que no estaba en el plan. Los mensajes de id y de página ahora están en español, también el del mínimo; ningún test ni formulario usaba el mensaje viejo en inglés. El formulario de packs pone `max` en los campos con las mismas constantes del esquema.

- [x] Test (`modules/pagos/test/pagos.test.ts`): un `alumnoId` fuera de tope en el cuerpo de `POST /api/pagos` y en la consulta de `GET /api/pagos` responde 400. Se agregó fuera del plan.

La revisión de la tarea 3 encontró que solo `pagos.test.ts` y `alumnos.test.ts` cuidan el tope de id. Si alguien vuelve a poner un `idSchema` local en `horarios.ts`, `asistencias.ts`, `clases.ts` o `liquidaciones.ts`, ningún test lo marca. El test nuevo recorre cada esquema con id de esos cuatro archivos y pasa el id en número y, en los dos esquemas de consulta con `coerce`, también en texto. Con `horarios.ts` vuelto a `z.number().int().positive()` fallan los 5 casos de horarios.

- [x] Test (`packages/shared/src/test/ids.test.ts`): cada esquema con id de horarios, asistencias, clases y liquidaciones acepta `Number.MAX_SAFE_INTEGER` y rechaza el siguiente con "El id va de 1 a 9007199254740991". Salió de la revisión.

### Tarea 4: dos compras simultáneas del mismo alumno terminan en deadlock (C14)

Hoy `registrarPagoEn` (`apps/api/src/modules/pagos/pagos.service.ts:33` y `:43`) inserta el pago, y la clave foránea toma `FOR KEY SHARE` sobre el alumno. Después `reactivarPorCompra` pide `FOR UPDATE` sobre el alumno (`alumnos.repository.ts:39`). Dos compras del mismo alumno a la vez, o un cobro en el acto y una compra, se esperan en ciclo. Postgres mata a una con `40P01` y la API responde 500 un segundo después.

Después del arreglo, las dos compras van una después de la otra. Por ejemplo, bloqueando al alumno antes de insertar el pago, o pidiendo `for no key update`, que no choca con `FOR KEY SHARE`.

El test no usa esperas fijas. El de la revisión frenaba las dos compras después de su `INSERT` con una tercera transacción que tomaba `FOR KEY SHARE` sobre el alumno.

Corrección del plan (2026-12-22): el arreglo ya estaba hecho. La feature [reglas de pagos y asistencias](reglas-de-pagos-y-asistencias.md) (commit `59c10e9`, "anular el pago que reactivó a un alumno lo deja inactivo") movió `reactivarPorCompra` antes del `INSERT` para guardar `reactivo_al_alumno`. Desde ahí la compra pide `FOR UPDATE` sobre el alumno antes de que la clave foránea tome `FOR KEY SHARE`, y dos compras van una después de la otra. Esta tarea agrega solo el test que lo protege. Con el orden viejo (`reactivarPorCompra` después del `INSERT`) el test falla con `[500, 201]`. No hacía falta un bloqueo nuevo, así que la tabla "Orden de bloqueos" no cambia. El cobro en el acto y una compra tampoco se cruzan: el cobro tiene los pagos y espera al alumno, y la compra tiene al alumno y no espera pagos.

El test está en `pagos.test.ts` y no en `pagos.service.test.ts`, porque el paso pide ver las dos respuestas 201.

- [x] Test: dos compras del mismo alumno que se cruzan terminan las dos bien (201 y 201).

La revisión de la tarea 4 encontró otra carrera. El cobro en el acto de `registrarAsistencia` decidía cobrar con la foto de `bloquearValidos`, tomada antes de esperar al alumno. Si una compra del mismo alumno confirmaba mientras tanto, el cobro obtenía al alumno y cobraba igual una clase suelta, y el alumno pagaba dos veces.

El arreglo no agrega bloqueos ni cambia el orden. Antes de `registrarPagoEn`, el cobro bloquea al alumno con `bloquearAlumno`, el mismo `for update` que `reactivarPorCompra` pedía un paso después. Con el alumno bloqueado, `tienePagoConClasesPara` de `pagos.service.ts` vuelve a mirar, sin bloquear, si hay un pago válido con clases libres para la fecha de la clase. Si lo hay, responde 422 "Martina García ya tiene clases disponibles para el 2026-03-10. Anotá la asistencia sin cobrar", con `codigo: 'YA_TIENE_CLASES_DISPONIBLES'`, y la transacción se revierte. El mensaje no habla de una compra porque el mismo control salta si en el medio se borró una asistencia o se extendió un vencimiento.

Por qué rechazar y no usar el pago nuevo: para anotar con ese pago habría que bloquearlo después del alumno, y `anularPago` bloquea el pago y después el alumno, así que las dos se esperarían en ciclo. Bloquear al alumno antes que los pagos tiene el mismo problema con `anularPago`. Usarlo sin bloquearlo deja que otra asistencia tome su última clase o que `anularPago` lo anule a la vez. Al reintentar, `bloquearValidos` encuentra el pago nuevo y lo bloquea en el orden de siempre.

Sin el bloqueo previo, el control mira antes de esperar al alumno, no ve la compra y el test falla igual con 201.

- [x] Test (`modules/asistencias/test/asistencias.test.ts`): si Martina compra un pack mientras se le cobra la clase, el cobro responde 422, Martina queda con un solo pago nuevo y la clase sin asistencias. Salió de la revisión.

La revisión de ese arreglo encontró dos huecos.

El primero estaba en la pantalla. Al principio el 422 no llevaba `codigo`, y la web lo mostraba en rojo sobre el cobro. `MostradorDeAsistencia` guarda una copia fija del alumno elegido, y `useRegistrarAsistencia` invalidaba `['alumnos']` solo si el pedido salía bien. La ficha seguía sin clases y su único botón era "Cobrar $X y anotar". Ahora el 422 lleva `codigo: 'YA_TIENE_CLASES_DISPONIBLES'`, definido en `packages/shared/src/asistencias.ts` al lado de `SIN_CLASES_DISPONIBLES`. Con ese código, `useRegistrarAsistencia` invalida `['alumnos']` en su `onError` y TanStack Query espera esa recarga antes de dar el error. Después el mostrador pone la ficha en el estado de "Anotar", sin aviso rojo, y la ficha toma al alumno de la búsqueda recargada, con el pago que ahora tiene. Arriba muestra "Ya tiene clases disponibles para el martes, 10 de marzo. No hace falta cobrar.". La web no anota sola: recepción toca "Anotar". El mensaje de la API dice "Anotá la asistencia sin cobrar" porque eso es lo que ofrece la pantalla. Ningún e2e buscaba el texto viejo.

- [x] Test (`features/agenda/test/clase.test.tsx`): si Martina pasó a tener clases mientras se le cobraba, la ficha cambia el cobro por su Pack x4 con el aviso, sin aviso rojo, y "Anotar" manda el pedido sin `cobrar`. Falla si `useRegistrarAsistencia` no invalida `['alumnos']` y también si la ficha usa la copia fija del alumno. Salió de la revisión.
- [x] Test (`modules/asistencias/test/asistencias.test.ts`): el test de la compra durante el cobro espera ahora el mensaje nuevo y `codigo: 'YA_TIENE_CLASES_DISPONIBLES'`. Salió de la revisión.

El segundo hueco eran los filtros de `hayValidoConClasesLibres` (`pagos.repository.ts`). Sacar `cantidadClases > clasesUsadas`, `gte(venceEl, fecha)` o `isNull(anuladoEn)` no rompía ningún test, y cualquiera de esos cambios hace que el cobro en el acto rechace a quien tiene un pago viejo que no sirve. El test nuevo cobra a Martina con cada uno de esos pagos viejos. Sin cada filtro, su caso responde 422 en lugar de 201.

- [x] Test (`modules/asistencias/test/asistencias.test.ts`): con una clase suelta ya usada, un pack vencido o un pack anulado, el cobro en el acto responde 201 con una clase suelta nueva, y Martina queda con el pago nuevo usado y el viejo como estaba. Salió de la revisión.

### Tarea 5: la baja automática da de baja a quien está comprando (C16)

Hoy `apps/api/src/modules/alumnos/baja-automatica.service.ts:8-35` lee los candidatos y sus compras, y después hace el `UPDATE`. Si en el medio recepción le cobra un pack a uno de ellos, el `UPDATE` espera el bloqueo de la compra, vuelve a mirar solo `activo = true` y lo da de baja igual. El alumno desaparece del listado por defecto y cuenta como baja hasta su próxima compra.

Después del arreglo, la baja bloquea a cada candidato (`for update`) y vuelve a mirar sus compras después del bloqueo, en la misma transacción.

El test no usa esperas fijas. Una transacción del test deja la compra sin confirmar, y confirma recién cuando `pg_stat_activity` muestra a la baja esperando un `Lock`.

El arreglo elige los candidatos sin bloquear, como antes, y abre la transacción. Ahí `bloquearVarios` de `alumnos.repository.ts` toma a los candidatos `for update` en una sola consulta ordenada por id, y la baja vuelve a leer su última reactivación y sus compras. Para leer las compras dentro de la transacción, `comprasDeAlumnos` recibe ahora el ejecutor. La fila nueva de la tabla "Orden de bloqueos" está en [cierre y tablero de liquidaciones](cierre-y-tablero-de-liquidaciones.md). El test de la compra en el medio agrega a Lucía, que no compra, para ver que la baja sigue con los demás candidatos. Falla con `[Lucía, Juan]` si la baja no bloquea, y también si bloquea pero no vuelve a leer las compras.

- [x] Test: la tarea elige a Juan, recepción le cobra un pack antes de que la tarea lo dé de baja, y Juan queda activo.
- [x] Test: sin una compra en el medio, Juan sigue saliendo de baja.

La revisión del último arreglo encontró que la ficha tomaba al alumno de la búsqueda recargada en cualquier estado: después de anotar bien, o cuando "Quitar" otra fila recargaba la búsqueda, la ficha pasaba sola de "Anotar" al cobro. Ahora la ficha usa al alumno recargado solo después del aviso de clases nuevas, como antes en los demás casos. Si después de ese aviso la búsqueda no trae el pack nuevo (la recarga falló o el alumno no aparece), la ficha ofrece "Anotar" sin mostrar el pack viejo, que contradecía el aviso; decide la API.

- [x] Test (`features/agenda/test/clase.test.tsx`): después del aviso de clases nuevas, con la búsqueda sin el pack nuevo, la ficha ofrece "Anotar" sin el pack viejo. Salió de la revisión.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `apps/web/src/features/agenda/test/clase.test.tsx`, aviso de clases nuevas sin el pack nuevo en la búsqueda | Sacar `fechaConClasesNuevas !== null` de `puedeAnotar`, o mostrar el `pagoActual` viejo debajo del aviso |
| `apps/api/src/lib/test/postgres.test.ts`, escape de `%` y `_` | Volver a escribir `\${caracter}` |
| `apps/api/src/lib/test/postgres.test.ts`, comodines de ancho completo | Sacar `normalize('NFKC')`: `unaccent` vuelve comodín al `％` escrito |
| `apps/api/src/lib/test/postgres.test.ts`, escape de `\` | Sacar la barra invertida de los caracteres que se escapan |
| `modules/alumnos/test/alumnos.test.ts`, búsqueda con `_` y `%` | Dejar de escapar, o escapar mal |
| `modules/profesores/test/profesores.test.ts`, DNI repetido al editar | Dejar de traducir la violación única en el `PATCH` |
| `modules/packs/test/packs.test.ts`, topes del pack | Sacar el máximo de `cantidadClases` o de `precioSchema` |
| `modules/alumnos/test/alumnos.test.ts`, id y página fuera de tope | Sacar el máximo de `idEnTextoSchema` o de `pagina` |
| `modules/pagos/test/pagos.test.ts`, id fuera de tope en el cuerpo y en la consulta | Sacar el máximo de `idSchema` o de `idEnTextoSchema` |
| `packages/shared/src/test/ids.test.ts`, tope de id en horarios, asistencias, clases y liquidaciones | Volver a poner un `idSchema` local sin máximo en uno de esos esquemas |
| `features/packs/test/packs.test.tsx`, topes en el formulario | Usar en la web un esquema distinto del de la API |
| `modules/pagos/test/pagos.test.ts`, dos compras cruzadas | Volver a pedir `FOR UPDATE` sobre el alumno después del `INSERT` |
| `modules/asistencias/test/asistencias.test.ts`, compra durante el cobro en el acto | Sacar `bloquearAlumno` antes de `registrarPagoEn`, dejar de volver a mirar los pagos con clases libres, o sacar `codigo: 'YA_TIENE_CLASES_DISPONIBLES'` del 422 |
| `modules/asistencias/test/asistencias.test.ts`, cobro en el acto con un pago viejo que no sirve | Sacar de `hayValidoConClasesLibres` el filtro de clases libres, el de vencimiento o el de anulados |
| `features/agenda/test/clase.test.tsx`, clases nuevas durante el cobro | Que `useRegistrarAsistencia` deje de invalidar `['alumnos']` con `YA_TIENE_CLASES_DISPONIBLES`, o que la ficha use la copia fija del alumno elegido |
| `modules/alumnos/test/baja-automatica.service.test.ts`, compra durante la baja | Hacer el `UPDATE` sin bloquear y volver a mirar las compras |
| `modules/alumnos/test/baja-automatica.service.test.ts`, sin compra | Que el bloqueo deje de dar de baja a quien corresponde |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar /alumnos /packs --rol admin`.
