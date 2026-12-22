# Porcentaje según la fecha de la clase

**Estado:** lista  
**Depende de:** cambios-de-horario-y-clases-dadas  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; cada asistencia tiene el porcentaje que rige para su profesor en la fecha de su clase, también si se anotó antes de cargar un porcentaje nuevo y si la clase cambió de fecha.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice), error C2, confirmado con un test de reproducción. Depende de la feature "Cambios de horario y clases ya dadas" porque las dos cambian `seguirAlHorario`.

## Para qué

Desde que las clases se generan por adelantado (feature 25), recepción anota alumnos con semanas de anticipación. La asistencia copia el porcentaje del profesor al registrarse, así que un porcentaje nuevo no llega a las asistencias ya anotadas de las fechas que cubre.

Un ejemplo. Martina se anota el 10 en la clase del 17 y queda con 5000 bp. El admin carga 6000 desde el 15. Sofía se anota después en la misma clase y queda con 6000. La clase paga dos porcentajes, y el sueldo de Erik da 1430 en lugar de 1560. Mover una clase de fecha cruzando el cambio tampoco recalcula: da 650 en lugar de 780.

La regla que lo causa es de la feature 7, cuando las asistencias se cargaban el día de la clase y la fecha de registro coincidía con la de la clase.

## Qué se decidió

- El porcentaje de una asistencia es el que rige para el profesor de la clase en la fecha de la clase (estudio, 2026-12-15).
- Un porcentaje nuevo rige desde el día en que se carga (estudio, 2026-12-15). Si hoy se carga uno nuevo y mañana hay clase, esa clase usa el nuevo. La API rechaza un `vigenteDesde` anterior a hoy, y el formulario de la ficha del profesor no ofrece fechas pasadas. Así lo que ya pasó no cambia.
- Un porcentaje nuevo nunca cambia una asistencia de un mes liquidado. El plan pedía rechazarlo con 422 usando `verificarMesAbierto`, con la idea de que el último día de un mes ese mes ya se puede cerrar. No es así: `rangoDelPeriodo` da como `hasta` el primer día del mes siguiente y `cerrarLiquidacion` rechaza mientras `hoy < hasta`, así que marzo se cierra recién desde el 1 de abril. Como `vigenteDesde` no puede ser anterior a hoy, las asistencias que cambian son siempre de un mes que no terminó y no puede estar liquidado. El chequeo no tendría un caso que lo alcance; en su lugar, la tarea 1 prueba que el 1 de abril, con marzo liquidado, un porcentaje desde el 31 de marzo responde 422 y uno desde el 1 de abril deja marzo como estaba (2026-12-17, tarea 1). El invariante depende de que `cerrarLiquidacion` no deje cerrar un mes antes de que termine; si eso cambia, `agregarPorcentaje` tiene que llamar a `verificarMesAbierto`.
- Un alta de asistencia y un porcentaje nuevo del mismo profesor no se cruzan. `porcentajeVigente` toma `for key share` sobre la fila del profesor antes de leer, y `agregarPorcentaje` toma `for update` sobre la misma fila antes de insertar y de actualizar asistencias. Si el alta leyó primero, el porcentaje espera a que el alta confirme y la actualiza; si el porcentaje tomó la fila primero, el alta espera y lee el nuevo. Sin el bloqueo, un alta que leyó 5000 y confirma después de la actualización queda con 5000 (2026-12-17, tarea 1).
- Cuando una clase cambia de profesor o de fecha, sus asistencias toman el porcentaje que rige para el profesor nuevo en la fecha nueva. `actualizarClase` y `seguirAlHorario` lo hacen en un solo `if` con la condición "cambia el profesor o cambia la fecha". Adentro, antes de leer el porcentaje y de actualizar las asistencias, toman `for key share` sobre el profesor que la clase tenía, con `bloquearProfesorCompartido` de `profesores.service.ts` (en `actualizarClase` lo toman `verificarMesAbierto` y `porcentajeVigente` desde la tarea 1 de [cierre y tablero de liquidaciones](cierre-y-tablero-de-liquidaciones.md)). El orden de bloqueo queda clase y después profesor. Sin ese bloqueo, un porcentaje del profesor anterior que espera la fila de la asistencia la pisa al seguir, porque su `update` vuelve a mirar la asistencia pero no la clase, que en su lectura sigue siendo del profesor anterior (2026-12-17, tarea 2). El bloqueo va antes de actualizar las asistencias. Tomado después, un porcentaje que ya tiene `for update` sobre el profesor espera esas asistencias mientras la operación espera al profesor: Postgres aborta una de las dos y el usuario ve un 500 (2026-12-17, tarea 3).
- Mover una clase no llama a `verificarMesAbierto`, y no hace falta por lo mismo que en la tarea 1: `actualizarClase` rechaza mover una clase cuya fecha ya pasó y rechaza una fecha nueva anterior a hoy, y un mes se cierra recién desde el primer día del mes siguiente. Las dos fechas son de un mes que no terminó. Si `cerrarLiquidacion` deja cerrar un mes antes de que termine, mover una clase también tiene que llamar a `verificarMesAbierto` con las dos fechas (2026-12-17, tarea 2).

## Para decidir

- Con `vigenteDesde` igual a hoy, un porcentaje cargado a las 21 h cambia también las asistencias de una clase de hoy a las 10 h, que ya se dio. Coincide con lo decidido ("un porcentaje nuevo rige desde el día en que se carga"; "Qué no se hace" excluye solo las clases anteriores a hoy), pero no con `seguirAlHorario`, que deja quietas las clases que ya empezaron. El código queda como está hasta que el estudio confirme. La tarea 4 escribió la regla según el código actual. Si el estudio decide otra cosa, cambian el código y la decisión 3 de `docs/estructura de base de datos.md` (revisión de la tarea 1, 2026-12-17).
- `actualizarClase` deja mover una clase de hoy que ya empezó o terminó: solo rechaza fechas anteriores a hoy. Con esta feature, sus asistencias toman el porcentaje de la fecha nueva. `seguirAlHorario`, en cambio, deja quietas las clases que ya empezaron (`yaEmpezo`). ¿Debería `actualizarClase` rechazar mover una clase que ya empezó? El comportamiento es anterior a esta feature y el código queda como está (revisión de la tarea 2, 2026-12-17).

## Qué no se hace

- Recalcular asistencias de clases anteriores a hoy.
- Cambiar el porcentaje inicial del alta, que ya rige desde el día del alta.

## Tareas

### Tarea 1: un porcentaje nuevo llega a las asistencias ya anotadas

Hoy `agregarPorcentaje` (`apps/api/src/modules/profesores/profesores.service.ts`) solo inserta el porcentaje y acepta cualquier `vigenteDesde`. Las asistencias de clases futuras quedan con el porcentaje que regía cuando se anotaron (`apps/api/src/modules/asistencias/asistencias.service.ts:48`).

Después del arreglo, en la misma transacción, `agregarPorcentaje` pasa al porcentaje nuevo las asistencias de las clases del profesor desde `vigenteDesde`. Si hay un porcentaje posterior ya cargado, llega hasta el día anterior a ese.

Los montos del ejemplo salen de un pack de 4 clases a 5200: cada asistencia vale 1300, que al 50% paga 650 y al 60% paga 780.

- [x] Test: con Martina anotada el 10 en la clase del 17 con 5000 bp, el admin carga 6000 desde el 15. Martina queda con 6000. Con Sofía anotada después, la liquidación de marzo de Erik da 1560, con el detalle `{ fecha: '2026-03-17', asistentes: 2, monto: 1560 }`.
- [x] Test: una asistencia en la clase del 12, anterior al 15, conserva 5000.
- [x] Test: con un porcentaje ya cargado desde el 1 de abril, cargar uno desde el 15 de marzo no cambia las asistencias de abril.
- [x] Test: un `vigenteDesde` anterior a hoy responde 422 y no cambia nada.
- [x] Test: el 1 de abril, con marzo liquidado para Erik y una asistencia suya el 31 de marzo, cargar un porcentaje desde el 31 responde 422, y cargar uno desde el 1 de abril no cambia las asistencias ni el detalle de marzo. Antes decía "el 31 de marzo, con marzo liquidado": ese día marzo todavía no se puede cerrar (ver "Qué se decidió").
- [x] Test: un alta de asistencia que leyó el porcentaje viejo y confirma mientras se carga el nuevo termina con el nuevo. Se agregó porque la actualización sola deja pasar esa carrera.
- [x] Test: una asistencia en una clase del mismo día de `vigenteDesde` pasa al porcentaje nuevo; una clase de otra profesora conserva su porcentaje y una que Erik suple pasa al nuevo; en el test del porcentaje posterior, una clase del 1 de abril queda en 7000. Se agregaron en la revisión porque tres mutantes de `clasesDelProfesorEntre` pasaban los tests: sin el filtro del profesor, con `gt` sobre `desde` y con `lte` sobre `hasta`. Con estos tests, cada mutante rompe uno.
- [x] Test: un POST a un profesor que no existe con una fecha pasada responde 404. Antes respondía 422 porque la fecha se validaba antes de bloquear al profesor.
- [x] Test: el formulario de porcentaje nuevo de la ficha del profesor no acepta una fecha anterior a hoy.

### Tarea 2: mover una clase de fecha recalcula el porcentaje

Hoy `actualizarClase` (`apps/api/src/modules/clases/clases.service.ts:48-54`) recalcula el porcentaje de las asistencias solo si cambia el profesor.

Después del arreglo, si cambia la fecha, las asistencias toman el porcentaje que rige para su profesor en la fecha nueva.

Queda una carrera de la tarea 1 que se resuelve acá. Cuando `actualizarClase` o `seguirAlHorario` pasan una clase del profesor P al Q, toman el bloqueo de lectura de Q (dentro de `porcentajeVigente`) pero no el de P. Si al mismo tiempo se carga un porcentaje de P, su `update` puede esperar la fila de la asistencia y, al seguir, pisarla con el porcentaje de P aunque la clase ya sea de Q.

El arreglo es que `actualizarClase` y `seguirAlHorario` tomen `for key share` sobre el profesor anterior antes de tocar las asistencias. Así se mantiene el orden de bloqueo de todo el sistema: primero la clase y después el profesor. La otra salida, bloquear las clases desde `agregarPorcentaje`, invierte ese orden: `agregarPorcentaje` tendría el profesor y esperaría la clase, mientras `registrarAsistencia` tiene la clase y espera el profesor, y eso es un deadlock (revisión de la tarea 1, 2026-12-17).

- [x] Test: con 5000 hasta el 18 y 6000 desde el 19, mover la clase del 17 al 19 deja la asistencia de Martina con 6000 y el detalle del 19 con 780.
- [x] Test: pasar una clase de Erik a Lucía mientras se carga un porcentaje nuevo de Erik deja la asistencia con el porcentaje de Lucía, en `actualizarClase` y en `seguirAlHorario`. El test frena la operación después de que actualiza las asistencias y lanza el porcentaje. Antes decía "después de que bloquea la clase": frenada ahí, la operación todavía no tocó las asistencias, el porcentaje termina primero y la operación lo pisa con el de Lucía, así que el test pasa también sin el arreglo. `actualizarClase` se frena con `lock table clase in share mode`, que la deja esperar en su último `update` de la clase. `seguirAlHorario` actualiza las clases antes que las asistencias, así que se frena con `for update` sobre la asistencia de Sofía en la clase del 24, y un porcentaje de Erik ya cargado desde el 24 deja esa clase afuera del porcentaje que se carga.
- [x] Test: pasar una clase de Erik a Lucía cuando un porcentaje nuevo de Erik ya tomó `for update` sobre Erik responde 200, el porcentaje 201, y la asistencia queda con el de Lucía, en `actualizarClase` y en `seguirAlHorario`. Se agregó en la revisión de la tarea 2 y se hizo en el commit de la tarea 3: ningún test fijaba que el bloqueo del profesor anterior fuera antes de actualizar las asistencias, y tomado después hay deadlock. El test frena el porcentaje con `lock table porcentaje_profesor in share mode`, que lo deja esperando en su `insert` con Erik bloqueado, y lanza el cambio. En `seguirAlHorario` la asistencia está en la clase del 10, la primera que recorre el bucle: con la asistencia del 17, la clase del 10, sin asistencias, ya se frena en Erik antes de tocar una asistencia y el test pasa también con el bloqueo después del `update`. Antes decía "antes de tocar nada": en esa vuelta `copiarDelHorario` ya actualizó la clase del 10.

### Tarea 3: cambiar el día del horario recalcula el porcentaje

Hoy `seguirAlHorario` (`clases.service.ts:136-139`) recalcula el porcentaje solo si cambia el profesor. Antes decía `127-129`: la tarea 2 agregó líneas arriba.

Después del arreglo, también lo recalcula si cambia la fecha de la clase. La condición es una sola, "cambia el profesor o cambia la fecha", con el bloqueo del profesor anterior adentro y antes de actualizar las asistencias, igual que en `actualizarClase`.

- [x] Test: con 6000 desde el jueves 19, pasar el horario de los martes al jueves deja con 6000 la asistencia de la clase que pasa del 17 al 19, y el detalle de marzo de Erik paga 780 por esa clase. Antes terminaba en "del 17 al 19": se sumó el detalle para que el test fije también lo que paga la liquidación, como el de la tarea 2.

### Tarea 4: las reglas escritas

- [x] `CLAUDE.md` ("Lo que ya pasó no cambia"), `docs/estructura de base de datos.md` y `docs/features/profesores.md` dicen que `asistencia.porcentaje_bp` es el porcentaje que rige para el profesor de la clase en la fecha de la clase, y que se recalcula si se carga un porcentaje nuevo que la alcanza o si cambian la fecha o el profesor de la clase. Antes decía "si el porcentaje o la fecha cambian antes de que la clase pase". El código no sigue ese límite: un porcentaje cargado hoy alcanza a las clases de hoy que ya se dieron (ver "Para decidir"), y una suplencia en una clase que ya pasó recalcula si el mes no está liquidado. Las reglas dicen lo que hace el código.
- [x] En "Decisiones tomadas" del índice, "Las sesiones se crean cuando recepción abre la clase del día, no por adelantado" pasa a decir que las clases se generan por adelantado (feature 25).
- [x] El control 6 de `REVIEW.md` sigue la regla nueva: el porcentaje se guarda al registrar y se recalcula en los tres casos de la decisión 3. Sin este cambio, el control marcaba como hallazgo los recálculos que agrega esta feature. El disparador suma los services de clases y profesores, porque perder un recálculo no agrega ninguna línea con `porcentajeBp`. Se agregó en el cierre de la tarea 4; como cambia un control, lo tiene que aprobar una persona.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `modules/profesores/test/profesores.test.ts`, porcentaje nuevo con alumnas ya anotadas | No actualizar las asistencias al cargar el porcentaje |
| `modules/profesores/test/profesores.test.ts`, clase del mismo día de `vigenteDesde` | Tomar el límite inferior exclusivo |
| `modules/profesores/test/profesores.test.ts`, otra profesora y suplencia de Erik | No filtrar por el profesor de la clase, o filtrar por el titular en vez del que la da |
| `modules/profesores/test/profesores.test.ts`, clase anterior al porcentaje nuevo | Actualizar también las asistencias de antes de `vigenteDesde` |
| `modules/profesores/test/profesores.test.ts`, porcentaje posterior ya cargado | Actualizar sin tope, pisando lo que rige desde el porcentaje siguiente, o tomar el límite superior inclusivo |
| `modules/profesores/test/profesores.test.ts`, fecha pasada | Volver a aceptar porcentajes retroactivos |
| `modules/profesores/test/profesores.test.ts`, profesor que no existe con fecha pasada | Validar la fecha antes de buscar al profesor |
| `modules/profesores/test/profesores.test.ts`, mes liquidado | Cambiar asistencias de un mes cerrado: aceptar un `vigenteDesde` pasado o actualizar antes de `vigenteDesde` |
| `modules/profesores/test/profesores.test.ts`, alta de asistencia mientras se carga el porcentaje | Sacar el `for key share` de `porcentajeVigente` o el `for update` de `agregarPorcentaje` |
| `features/profesores/test/ficha-profesor.test.tsx`, fecha mínima | Sacar el mínimo del campo de fecha o la validación del formulario |
| `modules/clases/test/clases.test.ts`, mover la clase cruzando el cambio | Recalcular solo cuando cambia el profesor |
| `modules/horarios/test/propagacion.test.ts`, cambio de día cruzando el cambio | Recalcular solo cuando cambia el profesor, en `seguirAlHorario` |
| `modules/clases/test/clases.test.ts` y `modules/horarios/test/propagacion.test.ts`, cambio de profesor mientras se carga un porcentaje | No tomar el bloqueo de lectura del profesor anterior, o tomar el del profesor nuevo en su lugar |
| `modules/clases/test/clases.test.ts` y `modules/horarios/test/propagacion.test.ts`, cambio de profesor cuando el porcentaje ya bloqueó al profesor | Tomar el bloqueo del profesor anterior después de actualizar las asistencias |

La fila de `propagacion.test.ts`, cambio de día cruzando el cambio, antes decía "Lo mismo, en `seguirAlHorario`". Estaba debajo de la fila del bloqueo de lectura, así que "Lo mismo" apuntaba a esa fila y no a la de mover la clase cruzando el cambio. La tarea 3 la pasó debajo de la de mover la clase y escribió el cambio que la rompe.

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar "/liquidaciones?periodo=:periodo" "/profesores/:profesor" --rol admin`.
