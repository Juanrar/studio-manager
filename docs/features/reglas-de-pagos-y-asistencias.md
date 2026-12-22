# Reglas de pagos y asistencias

**Estado:** en curso  
**Depende de:** verificacion-de-agentes  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; ninguna asistencia queda en un pago que vence antes de su clase; anotar dos veces responde "ya tiene la asistencia registrada"; anular el pago que reactivó a un alumno lo deja inactivo.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice). Cada tarea arregla un error que un test de reproducción confirmó. El código entre paréntesis (C1, C3, C4, C7) es el de esa revisión.

## Para qué

Un pago y sus asistencias siguen reglas que hoy se pueden saltear por algunos caminos. Un cobro en el acto puede dejar una clase en un pack vencido, y anular un pago deja de baja a medias.

## Qué se decidió

- Anular el pago que reactivó a un alumno deshace la reactivación (estudio, 2026-12-15). El alumno vuelve a inactivo, con un cambio de estado a nombre de quien anuló. Si después de la reactivación compró otro pago que no está anulado, sigue activo.
- Una asistencia cae dentro de la vigencia de su pago. La regla ya existe: un pago vence un mes después de la compra, y mover una clase a una fecha posterior al vencimiento de sus packs se rechaza. Cobrar en el acto para una clase posterior al vencimiento del pack nuevo, o extender un vencimiento a una fecha anterior a una clase ya anotada, también se rechazan con 422.

## Tareas

### Tarea 1: el cobro en el acto crea un pago que vence antes de la clase (C1)

Hoy, con el reloj el 10 de marzo, cobrar en el acto para la clase del 14 de abril crea un Pack x4 que vence el 10 de abril (`apps/api/src/modules/pagos/pagos.service.ts:40`, `venceEl: sumarUnMes(hoy)`), y anota a Martina en él (`apps/api/src/modules/asistencias/asistencias.service.ts:35-58`). La ficha muestra el pack vencido mientras la actividad la muestra anotada. Esa asistencia además traba mover la clase hacia adelante y cambiar el día de todo el horario. Recepción llega desde la agenda, que avanza hasta el fin del mes siguiente.

Después del arreglo, si la clase es posterior al vencimiento que tendría el pack, el cobro en el acto responde 422 "La clase es el 2026-04-14 y el pack vencería el 2026-04-10", y no crea ni el pago ni la asistencia. El vencimiento que tendría el pack sale de `vencimientoDeUnaCompra` de `pagos.service.ts`, la misma función que usa `registrarPagoEn`. El control va después de elegir el pago y antes de crearlo, así que no cambia el orden de los bloqueos.

La web ya mostraba este error sin cambios: `MostradorDeAsistencia` muestra todo error que no sea `SIN_CLASES_DISPONIBLES` en un aviso del panel "Anotar en {estilo}", arriba de la ficha, y el formulario de cobro queda abierto. Elegir otro pack no sirve: el vencimiento de una compra depende solo de hoy, así que cualquier pack recibe el mismo 422 para esa clase (revisión de la tarea 1). El aviso no está dentro del `<form>` "Cobrar y anotar". El test de la web lo afirma así y no cambia la pantalla. Se comprobó que falla si se quita el aviso del mostrador.

- [x] Test: el cobro para la clase del 14 de abril responde 422 y no deja pago ni asistencia.
- [x] Test: el cobro para la clase del 10 de abril, el día del vencimiento, responde 201.
- [x] Test: el 422 se ve en el formulario de cobro de la clase.

### Tarea 2: extender el vencimiento acepta una fecha anterior a una clase anotada (C3)

Hoy `PATCH /api/pagos/:id/vencimiento` (`pagos.service.ts:60-69`) acepta cualquier fecha posterior a la compra, también una anterior a una clase ya anotada con ese pago. La web no usa esta ruta. Solo llega un admin que llama a la API.

- [x] Test: con Martina anotada el 31 de marzo con ese pago, pasar el vencimiento al 20 de marzo responde 422 y no lo cambia.
- [x] Test: pasarlo al 31 de marzo responde 200.
- [x] Test: acortarlo al 20 de marzo mientras se anota a Martina el 31 deja el vencimiento y rechaza la asistencia.

Después del arreglo, `extenderVencimiento` abre una transacción, bloquea el pago con `for update` y recién ahí busca la última clase anotada con ese pago (`ultimaClaseAnotada` de `pagos.repository.ts`). Si el vencimiento nuevo es anterior, responde 422 "El pago tiene una clase anotada el 2026-03-31: el vencimiento no puede ser anterior". El día de la clase se acepta, igual que en el cobro en el acto. Solo bloquea el pago, así que no toca el orden de los bloqueos.

El tercer test no estaba en el plan. Sin el bloqueo, un alta de asistencia que llega entre la lectura y el `update` toma el pago, se anota el 31 y el vencimiento queda en el 20. Con el bloqueo, el alta espera, vuelve a evaluar `vence_el >= fecha` y responde `SIN_CLASES_DISPONIBLES`. Se comprobó que falla (201 en lugar de 422) si se lee el pago sin bloquearlo.

La revisión de la tarea 2 pidió un test más: si `extenderVencimiento` lee `ultimaClaseAnotada` antes de bloquear el pago, los tests anteriores pasaban igual. En el test nuevo, la transacción del test toma el pago `for update`, el `PATCH` lo espera, el test inserta una asistencia del 31 con ese pago y confirma. Con la lectura después del bloqueo responde 422. Se comprobó que con la lectura antes del bloqueo responde 200.

Mover una clase hacia adelante mientras se acorta el vencimiento (cerrado en la revisión de la tarea 2). Antes, `actualizarClase` y `seguirAlHorario` leían el vencimiento sin bloquear el pago, y `extenderVencimiento` bloquea el pago y lee la fecha de la clase sin bloquearla. Las dos podían pasar su control y dejar la clase después del vencimiento. Ahora el control de los packs de los anotados (`verificarPacksDeLosAnotados` de `clases.service.ts`) toma `for share` sobre los pagos de los anotados de la clase, después del bloqueo del profesor (`porcentajeVigente`) y antes de actualizar las asistencias. El orden sigue siendo horario, clases, profesor y después pagos o asistencias. Mover la fecha siempre pasa por `porcentajeVigente`, porque la condición de ese bloque es "cambia el profesor o cambia la fecha". Si el vencimiento tomó el pago primero, el cambio de la clase lo espera y lee el vencimiento nuevo. Si el cambio de la clase lo tomó primero, `extenderVencimiento` espera y, con la fila ya suya, lee la fecha nueva de la clase. Los dos casos responden 422 al que llegó segundo.

Desvío del pedido de la revisión: pedía `for share` con `vence_el < fecha` en el `where`, para que Postgres reevaluara la condición al soltarse el bloqueo. No sirve, porque Postgres bloquea solo las filas que cumplen el `where` con la foto de la consulta. Un pago que todavía vence el 10 de abril no cumple `< 2026-03-21`, así que no se bloquea ni se espera. Se comprobó: con esa consulta fallan los cuatro tests de carrera nuevos (200 en lugar de 422). La consulta bloquea todos los pagos de los anotados y compara en el service.

Deadlock entre el cambio de día de un horario y un alta de asistencia (cerrado en la revisión de 9114a80). `seguirAlHorario` tomaba los pagos clase por clase, en el orden de las fechas, y `registrarAsistencia` los toma por vencimiento, compra e id. Si una alumna tenía dos pagos anotados en dos clases del horario en el orden contrario, y se la anotaba en una clase de otro horario mientras se cambiaba el día, Postgres abortaba una de las dos con `40P01` y la API respondía 500. Antes se escribió acá que hacía falta un vencimiento extendido a mano. Es falso: dos packs comprados el mismo día vencen el mismo día, y la alumna puede gastar el primero en una clase posterior a la del segundo. La revisión lo reprodujo así: Martina compra un Pack x1 y un Pack x4 el mismo día, se la anota el 24 (usa el Pack x1) y después el 17 (usa el Pack x4).

Ahora las dos operaciones bloquean los pagos en una sola consulta ordenada por `pago.id`. `bloquearValidos` de `pagos.repository.ts` bloquea por id, y `elegirPagoParaAsistencia` los ordena después por vencimiento, compra e id. `seguirAlHorario` bloquea primero los profesores de todas las clases y después, en una consulta, los pagos de los anotados de todas las clases que van hacia adelante (`bloquearVencimientosDeAnotados` recibe varias clases). Compara clase por clase en el orden de las fechas, así el 422 nombra la primera clase, igual que antes. `actualizarClase` usa la misma consulta con su única clase.

En el test, la transacción del test toma la asistencia del 17, el cambio del horario la espera con los pagos ya tomados, y el alta en Salsa del 19 espera los pagos. Se comprobó que falla antes del arreglo: el alta responde 500 y `pg_stat_database.deadlocks` pasa a 1. En este caso alcanza con el cambio de `seguirAlHorario`, porque los dos packs vencen el mismo día y el orden de `bloquearValidos` ya coincidía con el id. El orden por id en `bloquearValidos` cubre el caso con un vencimiento extendido a mano, que no tiene test propio.

- [x] Test (revisión de 9114a80): pasar el horario al sábado mientras se anota a Martina en Salsa el 19, con el Pack x4 anotado el 17 y el Pack x1 el 24, responde 200 al cambio y 201 al alta.

### Tarea 3: anotar otra vez a quien gastó su última clase en esa misma clase (C4)

Hoy `registrarAsistencia` (`asistencias.service.ts:35-43`) busca un pago con clases antes de mirar si el alumno ya está en la clase. Si Martina gastó su última clase justo en esa clase, anotarla de nuevo responde 422 con `codigo: 'SIN_CLASES_DISPONIBLES'`, y la web abre el cobro. Al cobrar, la API responde que ya está anotada y revierte todo. Pasa con la lista desactualizada, por ejemplo con dos recepcionistas.

- [x] Test: anotarla de nuevo responde 422 "Martina García ya tiene la asistencia registrada en esta clase", sin `codigo`.

Después del arreglo, `registrarAsistencia` mira si el alumno ya está anotado (`estaAnotado` de `asistencias.repository.ts`) después de bloquear la clase y antes de buscar el pago. Como la clase ya está bloqueada, dos altas del mismo alumno en la misma clase se esperan, y la segunda ve la primera. No agrega bloqueos, así que no cambia el orden. El `catch` de `asistencia_clase_alumno_uq` queda para cualquier otro camino que inserte sin bloquear la clase, con el mismo mensaje. El test usa una clase suelta: con un Pack x4 la segunda alta encontraba clases y el `catch` ya respondía bien.

### Tarea 4: anular el pago que reactivó al alumno (C7)

Hoy `reactivarPorCompra` (`apps/api/src/modules/alumnos/alumnos.service.ts:51-56`) activa al alumno y registra el cambio de estado, pero nada une ese cambio con el pago. Si se anula el pago, el alumno sigue activo, y la baja automática recién lo vuelve a dar de baja a los 2 meses de la reactivación.

Después del arreglo, el pago guarda si reactivó al alumno (columna nueva, con su migración). Anular ese pago pasa al alumno a inactivo y registra el cambio de estado a nombre de quien anuló, salvo que el alumno tenga otro pago sin anular posterior a la reactivación.

- [x] Test: Lucía, dada de baja el 1 de marzo, compra el 10 y queda activa. Anular ese pago la deja inactiva, con el cambio de estado registrado.
- [x] Test: si después compró otro pack, anular el primero la deja activa.
- [x] Test: anular un pago que no reactivó a nadie no cambia el estado.

Cómo quedó. La columna es `pago.reactivo_al_alumno` (`boolean not null default false`), de la migración `0006_pago_reactivo_al_alumno`. La migración marca también los pagos viejos que reactivaron: los que tienen un cambio de estado a activo del mismo alumno, en el mismo instante y del mismo usuario, porque `reactivarPorCompra` registra el cambio con el `ahora` y el usuario del pago. Se comprobó en una base descartable con un pago que coincide, uno de otro día, uno sin cambio y uno con el cambio de otro usuario: solo el primero quedó en `true`.

`registrarPagoEn` llama a `reactivarPorCompra` antes de insertar el pago, para guardar en la misma fila si reactivó. Ahora bloquea al alumno antes de insertar el pago y no después. El `insert` no bloquea pagos existentes, así que el orden de los bloqueos no cambia.

`anularPago` recibe ahora el usuario que anula. Con el pago bloqueado y anulado, si el pago reactivó al alumno, bloquea al alumno (`bloquearAlumno` de `alumnos.service.ts`). Si sigue activo y no tiene otro pago sin anular con `fecha` igual o posterior a la del pago anulado, lo pasa a inactivo y registra el cambio a nombre de quien anuló (`desactivarAlumnoBloqueado`). Si ya estaba inactivo, por una baja manual o automática, no registra nada.

La búsqueda del otro pago va después de bloquear al alumno. Así, si otra compra tiene al alumno bloqueado, la anulación la espera y, al seguir, ve el pago nuevo. El cuarto test no estaba en el plan y fija ese orden: la compra se frena en la clave foránea del pack después de bloquear al alumno, y la anulación espera al alumno. Se comprobó que falla (Lucía queda inactiva) si se busca el otro pago antes de bloquear al alumno. El tercer test se comprobó contra la mutación que deshace la reactivación al anular cualquier pago.

- [x] Test: anular el primero mientras compra otro pack la deja activa.

La revisión de 59c10e9 pidió dos tests más, para dos líneas que ningún test fijaba. Se comprobó que cada uno falla con su línea quitada.

- [x] Test (revisión de 59c10e9): si la baja automática ya dio de baja a Lucía, anular el pago que la reactivó no agrega otra baja. Falla sin `if (!alumno.activo) return;` en `deshacerLaReactivacion`.
- [x] Test (revisión de 59c10e9): anular el segundo pack y después el que la reactivó la deja inactiva. Falla sin `isNull(pago.anuladoEn)` en `hayOtroSinAnularDesde`.

### Revisión del arreglo del deadlock

- [x] Test: con dos pagos cuyo orden de compra es el contrario al de su vencimiento, el alta usa el que vence primero. Desde que `bloquearValidos` bloquea por id, el orden por vencimiento lo hace solo `elegirPagoParaAsistencia` en memoria, y el test viejo compraba los packs en el mismo orden de id que de vencimiento. Se comprobó que falla sin `.sort(primeroElQueVenceAntes)`.

Quedan sin test, porque no hay forma determinista de verlos: que `bloquearVencimientosDeAnotados` ordene por `pago.id` dentro de su consulta (el test del deadlock cuida que sea una sola consulta, no su orden) y que `bloquearValidos` ordene por id. Queda también un orden previo a esta feature: un `PATCH /api/horarios/:id` con cambio de día y `activo: false` juntos bloquea los pagos en `seguirAlHorario` y después todas las clases del horario en `quitarClasesDesde`. Con un alta en una de esas clases al mismo tiempo, una de las dos operaciones recibe un 500. La web nunca manda los dos campos juntos.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `modules/asistencias/test/asistencias.test.ts`, usa el que vence primero aunque se haya comprado después | Sacar el orden por vencimiento de `elegirPagoParaAsistencia`: con el bloqueo por id, el alta usaría el pack comprado antes |
| `modules/asistencias/test/asistencias.test.ts`, cobro para una clase después del vencimiento | Sacar el control del vencimiento en el cobro en el acto |
| `modules/asistencias/test/asistencias.test.ts`, cobro para el día del vencimiento | Comparar con `<=` en lugar de `<` |
| `features/agenda/test/clase.test.tsx`, el pack vencería antes de la clase | No mostrar el 422 en el panel, o cerrar el formulario de cobro |
| `modules/pagos/test/pagos.test.ts`, vencimiento antes de una clase anotada | Sacar el control de las clases anotadas |
| `modules/pagos/test/pagos.test.ts`, vencimiento el día de la clase | Rechazar también el día de la clase |
| `modules/pagos/test/pagos.test.ts`, acortar mientras se anota | Leer el pago sin `for update` en `extenderVencimiento` |
| `modules/pagos/test/pagos.test.ts`, acortar mientras se confirma una asistencia del 31 | Leer `ultimaClaseAnotada` antes de bloquear el pago |
| `modules/clases/test/clases.test.ts`, el vencimiento ya tomó el pago y se mueve la clase | Leer los pagos de los anotados sin `for share`, o con `vence_el < fecha` en el `where` |
| `modules/clases/test/clases.test.ts`, el cambio de la clase ya tomó el pago y se acorta el vencimiento | Leer los pagos de los anotados sin `for share` en `actualizarClase` |
| `modules/horarios/test/propagacion.test.ts`, el vencimiento ya tomó el pago y se cambia el día del horario | Leer los pagos de los anotados sin `for share` en `seguirAlHorario` |
| `modules/horarios/test/propagacion.test.ts`, el cambio del horario ya tomó el pago y se acorta el vencimiento | Leer los pagos de los anotados sin `for share` en `seguirAlHorario` |
| `modules/horarios/test/propagacion.test.ts`, pasar el horario al sábado mientras se anota en Salsa el 19 a Martina | Bloquear los pagos de los anotados clase por clase en `seguirAlHorario`, en lugar de en una consulta ordenada por id |
| `modules/asistencias/test/asistencias.test.ts`, anotar otra vez a quien gastó su última clase en esa misma clase | Volver a buscar el pago antes de mirar si ya está anotada |
| `modules/pagos/test/pagos.test.ts`, anular el pago que reactivó | No deshacer la reactivación |
| `modules/pagos/test/pagos.test.ts`, otra compra después | Deshacerla aunque haya otra compra |
| `modules/pagos/test/pagos.test.ts`, pago que no reactivó | Dar de baja al anular cualquier pago |
| `modules/pagos/test/pagos.test.ts`, anular el primero mientras compra otro pack | Buscar el otro pago antes de bloquear al alumno |
| `modules/pagos/test/pagos.test.ts`, la baja automática ya la dio de baja | Sacar `if (!alumno.activo) return;` de `deshacerLaReactivacion` |
| `modules/pagos/test/pagos.test.ts`, anular el segundo pack y después el que la reactivó | Contar como otra compra un pago anulado en `hayOtroSinAnularDesde` |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar "/clases/:clase" "/alumnos/:alumno"`.
