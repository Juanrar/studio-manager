# Porcentaje según la fecha de la clase

**Estado:** pendiente  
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
- Si alguna asistencia que tendría que cambiar está en un mes ya liquidado para ese profesor, la API rechaza el porcentaje con 422, igual que `verificarMesAbierto` al cambiar el profesor de una clase. Solo puede pasar el último día de un mes, que es cuando ese mes ya se puede cerrar.

## Qué no se hace

- Recalcular asistencias de clases anteriores a hoy.
- Cambiar el porcentaje inicial del alta, que ya rige desde el día del alta.

## Tareas

### Tarea 1: un porcentaje nuevo llega a las asistencias ya anotadas

Hoy `agregarPorcentaje` (`apps/api/src/modules/profesores/profesores.service.ts:73-86`) solo inserta el porcentaje y acepta cualquier `vigenteDesde`. Las asistencias de clases futuras quedan con el porcentaje que regía cuando se anotaron (`apps/api/src/modules/asistencias/asistencias.service.ts:48`).

Después del arreglo, en la misma transacción, `agregarPorcentaje` pasa al porcentaje nuevo las asistencias de las clases del profesor desde `vigenteDesde`. Si hay un porcentaje posterior ya cargado, llega hasta el día anterior a ese.

- [ ] Test: con Martina anotada el 10 en la clase del 17 con 5000 bp, el admin carga 6000 desde el 15. Martina queda con 6000. Con Sofía anotada después, la liquidación de marzo de Erik da 1560, con el detalle `{ fecha: '2026-03-17', asistentes: 2, monto: 1560 }`.
- [ ] Test: una asistencia en la clase del 12, anterior al 15, conserva 5000.
- [ ] Test: con un porcentaje ya cargado desde el 1 de abril, cargar uno desde el 15 de marzo no cambia las asistencias de abril.
- [ ] Test: un `vigenteDesde` anterior a hoy responde 422 y no cambia nada.
- [ ] Test: el 31 de marzo, con marzo liquidado para Erik y una asistencia suya ese día, cargar un porcentaje desde el 31 responde 422 y no cambia nada.
- [ ] Test: el formulario de porcentaje nuevo de la ficha del profesor no acepta una fecha anterior a hoy.

### Tarea 2: mover una clase de fecha recalcula el porcentaje

Hoy `actualizarClase` (`apps/api/src/modules/clases/clases.service.ts:48-54`) recalcula el porcentaje de las asistencias solo si cambia el profesor.

Después del arreglo, si cambia la fecha, las asistencias toman el porcentaje que rige para su profesor en la fecha nueva.

- [ ] Test: con 5000 hasta el 18 y 6000 desde el 19, mover la clase del 17 al 19 deja la asistencia de Martina con 6000 y el detalle del 19 con 780.

### Tarea 3: cambiar el día del horario recalcula el porcentaje

Hoy `seguirAlHorario` (`clases.service.ts:127-129`) recalcula el porcentaje solo si cambia el profesor.

Después del arreglo, también lo recalcula si cambia la fecha de la clase.

- [ ] Test: con 6000 desde el jueves 19, pasar el horario de los martes al jueves deja con 6000 la asistencia de la clase que pasa del 17 al 19.

### Tarea 4: las reglas escritas

- [ ] `CLAUDE.md` ("Lo que ya pasó no cambia"), `docs/estructura de base de datos.md` y `docs/features/profesores.md` dicen que `asistencia.porcentaje_bp` es el porcentaje que rige en la fecha de la clase, y que se recalcula si el porcentaje o la fecha cambian antes de que la clase pase.
- [ ] En "Decisiones tomadas" del índice, "Las sesiones se crean cuando recepción abre la clase del día, no por adelantado" pasa a decir que las clases se generan por adelantado (feature 25).

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `modules/profesores/test/profesores.test.ts`, porcentaje nuevo con alumnas ya anotadas | No actualizar las asistencias al cargar el porcentaje |
| `modules/profesores/test/profesores.test.ts`, clase anterior al porcentaje nuevo | Actualizar también las asistencias de antes de `vigenteDesde` |
| `modules/profesores/test/profesores.test.ts`, porcentaje posterior ya cargado | Actualizar sin tope, pisando lo que rige desde el porcentaje siguiente |
| `modules/profesores/test/profesores.test.ts`, fecha pasada | Volver a aceptar porcentajes retroactivos |
| `modules/profesores/test/profesores.test.ts`, mes liquidado | Cambiar asistencias de un mes cerrado |
| `features/profesores/test/ficha-profesor.test.tsx`, fecha mínima | Sacar el mínimo del campo de fecha |
| `modules/clases/test/clases.test.ts`, mover la clase cruzando el cambio | Recalcular solo cuando cambia el profesor |
| `modules/horarios/test/propagacion.test.ts`, cambio de día cruzando el cambio | Lo mismo, en `seguirAlHorario` |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar "/liquidaciones?periodo=:periodo" "/profesores/:profesor" --rol admin`.
