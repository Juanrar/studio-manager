# Cambios de horario y clases ya dadas

**Estado:** lista  
**Depende de:** verificacion-de-agentes  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; cambiar o dar de baja un horario no toca una clase que ya empezó; cada clase recuerda a su titular; un titular dado de baja no traba su clase ni su horario; la baja de un horario no compite con la tarea de cada hora ni con una asistencia; un horario nuevo no crea clases en días que ya pasaron.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice). Cada tarea arregla un error que un test de reproducción confirmó. El código entre paréntesis (C10, C22, C12, C13, C9) es el de esa revisión.

## Para qué

Un cambio de horario reescribe clases que ya se dieron. Si a la noche se cambia el titular de un horario que tuvo clase ese día, la clase y sus asistencias pasan al titular nuevo. Erik pierde $650 de marzo y Lucía cobra $520 por una clase que no dio. Los otros cuatro errores salen del mismo código, el que pasa los cambios de un horario a sus clases.

## Qué se decidió

- Una clase que ya empezó no cambia (estudio, 2026-12-15). Las clases que ya se dieron se le pagan al profesor que las dio. Un cambio de día, hora, estilo, nivel o titular, o la baja del horario, rige desde la primera clase que todavía no empezó. Una clase empezó si su fecha es anterior a hoy, o si es hoy y su `horaInicio` ya pasó en la zona del estudio.
- La baja de un horario conserva las clases que ya empezaron y borra las demás (estudio, 2026-12-15). Si una clase que todavía no empezó tiene alumnos anotados, la baja se sigue rechazando con el mensaje que nombra la fecha.
- Un horario nuevo no crea clases antes de hoy. Sale de la respuesta del estudio sobre porcentajes (2026-12-15): el porcentaje inicial de un profesor rige desde el día de su alta, así que no puede tener clases antes. Vale al crear un horario, al reactivarlo y en el alta de profesor desde el asistente. El `vigente_desde` del horario sigue siendo el lunes de la semana. Cambia la regla de `clases-por-adelantado.md` que genera la semana actual "incluidos los días que ya pasaron".
- Cada clase guarda su titular en `clase.profesor_titular_id`. Se copia del horario al generar la clase. Cuando el horario cambia de titular, pasa al titular nuevo en todas las clases del horario desde el corte que todavía no empezaron, sigan o no al horario. El profesor de la clase cambia solo en las que siguen al horario: un suplente puesto a mano conserva su clase. En una clase única queda en `null`, como hoy. Una clase es una suplencia si su profesor es distinto de su titular.
- Para las clases que ya existen, la migración copia el titular actual de su horario, que es lo que se muestra hoy. No hay de dónde sacar el titular que tenía una clase antes de un cambio.

## Qué no se hace

- El conteo de suplencias del tablero sigue con el titular actual del horario, como decide `tablero-de-liquidaciones.md`. Pasarlo a `clase.profesor_titular_id` es otra decisión.
- El punto ámbar ("Cambio solo de esta semana") de una clase anterior a un cambio de estilo, hora o día con `desde` futuro sigue comparando con el horario actual. Esta feature arregla solo la comparación del profesor. Pasa lo mismo con la clase de hoy que ya empezó cuando el cambio se hace sin `desde`: la clase queda igual y, como es de la semana actual, sale con el punto ámbar aunque nadie la cambió a mano. Lo encontró la revisión de la tarea 1 con un test de reproducción; no toca datos ni liquidaciones.
- Borrar las clases de días pasados que un horario nuevo creó antes de este arreglo.

## Tareas

### Tarea 1: un cambio de horario sin `desde` cambia la clase de hoy ya dada (C10)

Hoy `actualizarHorario` (`apps/api/src/modules/horarios/horarios.service.ts:24-47`) usa hoy como corte sin mirar la hora (`:28`). `seguirAlHorario` (`apps/api/src/modules/clases/clases.service.ts:108-131`) y `quitarClasesDesde` (`:133-145`) toman las clases desde ese día. La pantalla Horarios y la ficha del profesor mandan el `PATCH` sin `desde`. El martes 10 a las 22, con Martina anotada en la clase de las 19 que dio Erik, pasa esto:

- Pasar el horario al jueves mueve la clase del 10 al 12, con la asistencia de Martina adentro.
- Cambiar el titular a Lucía le pasa la clase del 10 y la asistencia, con el porcentaje de Lucía. El detalle de marzo de Erik queda vacío.
- Dar de baja el horario responde 422 "El horario de Hip-Hop tiene alumnos anotados el 2026-03-10. Quitalos antes de darlo de baja". Si recepción hace caso y quita a Martina, ella recupera la clase en su pack y Erik la pierde.

Después del arreglo, `actualizarHorario` recibe el momento actual (`app.reloj()`), y la propagación y la baja dejan afuera las clases que ya empezaron. Una clase que con el cambio quedaría en un momento que ya pasó no se mueve, como hoy pasa con un día anterior a hoy (`clases.service.ts:120`).

- [x] Test: el martes 10 a las 22, pasar el horario al jueves deja la clase del 10 en el 10 con la asistencia de Martina, y pasa al jueves las clases desde el 17.
- [x] Test: el martes 10 a las 22, cambiar el titular a Lucía deja la clase del 10 con Erik y la asistencia con 5000 bp. El detalle de marzo de Erik trae `{ fecha: '2026-03-10', asistentes: 1, monto: 650 }` y el de Lucía no trae esa clase.
- [x] Test: el martes 10 a las 22, dar de baja el horario responde 200, conserva la clase del 10 con la asistencia y borra las clases desde el 17.
- [x] Test: el martes 10 a las 12, pasar el horario al jueves sigue moviendo la clase de las 19 al 12 con su asistencia, como pide `clases-por-adelantado.md`.
- [x] Test: el martes 10 a las 22, cambiar la hora de inicio del horario no cambia la de la clase del 10.
- [x] La regla 3 de `docs/estructura de base de datos.md`, que dice "desde hoy", dice desde la primera clase que no empezó.

#### Notas de la tarea 1

- Una clase empezó si su `horaInicio` es igual o anterior a la hora actual del estudio, en minutos: a las 19:00 la clase de las 19:00 ya empezó. La cuenta es `yaEmpezo` de `packages/shared/src/fechas.ts`, con `momentoEnEstudio`, que junta `hoyEnEstudio` y `horaEnEstudio`.
- `actualizarHorario` recibe el instante (`app.reloj()`) y arma el momento con `config.tzEstudio`. `seguirAlHorario` y `quitarClasesDesde` reciben ese momento además del día de corte, y dejan afuera las clases que ya empezaron.
- `quitarClasesDesde` ahora lee las clases desde el corte, filtra las que empezaron y cuenta las asistencias y borra solo esas clases, por id. La tarea 4 bloquea esa lectura.
- Se sumó un test que el plan no tenía: el martes 10 a las 12, adelantar el horario a las 11 deja la clase del 10 a las 19. Es la regla de "una clase que con el cambio quedaría en un momento que ya pasó no se mueve".
- La regla 4 de `docs/estructura de base de datos.md` (la baja) también decía "desde hoy" y se cambió igual que la 3.
- El test de la baja a la noche quedó en `propagacion.test.ts`, junto a los otros de la baja por `PATCH`, y no en `horarios.test.ts`.

### Tarea 2: cada clase recuerda a su titular (C22)

Hoy `profesorTitular` sale del titular actual del horario (`apps/api/src/modules/clases/clases.repository.ts:57`). Si el horario pasa de Erik a Lucía desde el 24, las clases del 3 y del 17, que Erik dio como titular, salen como "suplente de Lucía", y la del 17 además con el punto ámbar. "Volver a Lucía" en la del 17 responde 200 y le liquida ese día a Lucía. `editar-clase.md` arma "suplente de" y "Volver a" con ese dato.

Después del arreglo, `profesorTitular` sale de `clase.profesor_titular_id` (columna nueva, con su migración), y la comparación del profesor en `difiereDeSuHorario` usa ese titular.

- [x] Test: una clase generada guarda el titular de su horario, y una clase única guarda `null`.
- [x] Test: con el horario pasado de Erik a Lucía desde el 24, las clases del 3 y del 17 vuelven con `profesorTitular` Erik y sin cambios propios, y las del 24 en adelante con Lucía.
- [x] Test: con Iaru de suplente en la clase del 17, volver al titular manda la clase a Erik, y el detalle de marzo de Lucía no trae el 17.

#### Notas de la tarea 2

- La migración es `0005_clase_profesor_titular`. `db:generate` escribió la columna y la clave foránea; el `update` que copia el titular del horario se sumó a mano, y un segundo `db:generate` dijo que no hay cambios.
- `copiadasDe` (al generar), `copiarDelHorario` (al seguir al horario) y `asignarHorario` (al adoptar una clase única) copian `horario.profesor_id` a `clase.profesor_titular_id`.
- Una clase única que pasa a ser la primera de un horario nuevo ("Agregar a todas") toma el titular del horario. Antes de esta feature el titular salía del horario por el `join`, así que la respuesta no cambia. Se sumó un test que el plan no tenía.
- La revisión de `b5dbf4c` encontró que, con el titular copiado solo en las clases que siguen al horario, una clase posterior al corte con un cambio propio conservaba al titular viejo. Con el horario pasado de Erik a Lucía desde el 23, un suplente del 31 salía "suplente de Erik" y "Volver a" se la daba a Erik. Lucía puesta a mano el 31 quedaba como suplente en su propio horario y no seguía los cambios siguientes. Una hora propia el 31 dejaba la clase con cambios propios para siempre. La sesión principal decidió, por la decisión del estudio del 2026-12-15, que el titular nuevo rige en todas las clases desde el corte que no empezaron. `seguirAlHorario` recibe el titular anterior del horario y, si cambia, `cambiarTitular` lo pone en esas clases. El profesor y el porcentaje de las asistencias cambian solo en las que siguen al horario.
- `difiereDeSuHorario` compara el profesor de la clase con su titular. Para seguir al horario, `sinCambiosPropiosDesde` pide además que el profesor de la clase sea el del horario. Sin esa condición, con el horario pasado a Lucía desde el 24, un cambio de hora posterior sin `desde` les pasaba a Lucía las clases del 10 y del 17, porque `copiarDelHorario` copia todo el horario. Con la condición, esas clases no siguen los cambios siguientes, igual que una clase anterior a un cambio de hora con `desde` futuro. Se sumó un test que el plan no tenía.
- Quedan con el titular actual del horario, sin cambios: `listarClasesDelProfesor` y `contarSuplenciasRecibidas` de `tablero.repository.ts`, por "Qué no se hace". El asistente lee las clases con `listarClases` (`asistente/consultas.ts`), así que ya recibe el titular de la clase.
- La forma de `Clase` en `packages/shared` no cambió. Cambia el valor de `profesorTitular` en las clases que siguen con el titular viejo.
- La revisión de `934d2c6` dejó dos casos en los que el profesor y el titular de una clase quedan distintos sin que nadie haya puesto un suplente. Los dos se confirmaron con un test temporal, no tocan clases dadas, la clase sale como suplencia y "Volver a" la corrige. Quedan para que el estudio decida si se arreglan:
  - Un `PATCH` sin `desde` que cambia titular y día, hecho antes de la clase de hoy, con el día nuevo ya pasado en la semana. La clase de hoy no se mueve (tarea 1) y conserva al profesor viejo, pero toma al titular nuevo. El mismo `PATCH` sin el cambio de día sí le pasa la clase al titular nuevo.
  - Una clase cancelada después del corte toma el titular nuevo y conserva al profesor viejo, porque una clase cancelada no sigue al horario. La agenda la muestra con "suplente" y "cancelada", y si se vuelve a programar las asistencias se le pagan al profesor viejo. Antes de esta tarea quedaba con el profesor viejo como titular y tampoco seguía al horario.
- `pnpm mirar /agenda "/clases/:clase" /grilla` pasó sin errores: la agenda, la clase de hoy y la grilla muestran a Lucía Fernández, sin "suplente de" ni punto ámbar.

### Tarea 3: con el titular dado de baja no se puede volver a él ni editar el horario (C12)

Hoy Erik está dado de baja y sigue de titular de su horario. Con eso pasa lo siguiente:

- Recepción pone a Iaru por error, y "Volver a Erik" responde 422 "El profesor Erik Zapata está dado de baja", porque `actualizarClase` verifica que el profesor nuevo esté activo (`clases.service.ts:51`).
- "Aplicar a todas" de la grilla y "Editar" de Horarios responden el mismo 422. `actualizarFila` (`horarios.service.ts:80`) verifica el profesor aunque no cambie, y Horarios manda `profesorId` siempre.

`editar-clase.md` pide que el titular dado de baja siga en la lista, así que la web lo ofrece y la API lo rechaza. Hoy se destraba reactivando a Erik, volviendo a él y dándolo de baja otra vez.

Después del arreglo, volver una clase a su titular (el de la tarea 2) no pide que esté activo, y `actualizarFila` verifica el profesor solo si cambia.

- [x] Test: con Erik dado de baja, poner a Iaru y después volver a Erik responde 200, con `profesor` y `profesorTitular` Erik y sin cambios propios.
- [x] Test: con Erik dado de baja, un `PATCH` del horario con el `profesorId` de Erik y otra hora de fin responde 200.
- [x] Test: asignarle a una clase un profesor dado de baja que no es su titular sigue respondiendo 422.

#### Notas de la tarea 3

- `bloquear` de `clases.repository.ts` devuelve también `profesorTitularId`. `actualizarClase` saltea `verificarProfesorActivo` cuando el profesor nuevo es ese titular.
- `verificarMesAbierto` y `porcentajeVigente` no cambiaron. La baja de un profesor no toca sus porcentajes ni sus liquidaciones, así que volver a Erik deja la asistencia con el porcentaje de Erik en la fecha de la clase. El test pone a Iaru con 4000 bp: si el porcentaje no volviera, el detalle de Erik traería $520 en lugar de $650.
- `actualizarFila` recibe el horario viejo y verifica el profesor solo si `profesorId` es distinto de su titular actual.
- El test del 422 con un profesor dado de baja que no es el titular pasaba antes del arreglo, porque cuida que la verificación siga. Se lo vio en rojo desactivando a mano la verificación en `actualizarClase`.
- La web no necesitó cambios para destrabar los tres casos. "Volver a" de `EditarClase.tsx` manda el id del titular, que ahora se acepta. La grilla manda el borrador entero con `profesorId`: la clase no verifica un profesor que no cambia, y "Aplicar a todas" manda el titular al horario, que ahora tampoco se verifica. Queda un detalle en Horarios: el selector "Profesor titular" lista solo los profesores activos, así que con Erik dado de baja muestra "Elegí un profesor". El formulario manda igual el id de Erik, porque react-hook-form envía el valor inicial si nadie toca el campo; se dedujo leyendo el código, sin probarlo en el navegador. Arreglarlo es sumar el titular del horario a las opciones, como hace `EditarClase.tsx`.
- La revisión de `e5f0e2d` confirmó lo de Horarios con un test web temporal con MSW: editar solo la hora de fin manda `profesorId` de Erik. Encontró además que ningún test cuidaba la verificación del `PATCH` de un horario: sin `verificarProfesorActivo` en `actualizarFila` pasaban los 50 tests de horarios, profesores y grilla. Se sumó el test "pasar el horario a otro profesor dado de baja responde 422 y no lo cambia", que se vio en rojo sacando la verificación.
- No se corrió `pnpm mirar`: los datos de ejemplo no tienen un profesor dado de baja, así que ninguna captura muestra estos casos. Los cubren los tests de la API.

### Tarea 4: la baja de un horario compite con la tarea de cada hora y con una asistencia (C13)

Hoy pasan dos cosas:

- `generarClases` (`horarios.service.ts:49-58`) lee los horarios activos y después inserta sus clases. Si en el medio se da de baja un horario, sus clases vuelven y la agenda las muestra. Una segunda baja responde 200 y no las borra, porque `actualizarHorario` solo borra si el horario estaba activo (`horarios.service.ts:36`).
- `quitarClasesDesde` (`clases.service.ts:133-145`) cuenta las asistencias sin bloquear las clases y después borra. Si en el medio se registra una asistencia, el borrado falla por la clave foránea (`23503`) y la API responde 500. `registrarAsistencia` sí bloquea la clase.

Después del arreglo:

- `generarClases` bloquea cada horario (`for share`) y vuelve a mirar que siga activo antes de insertar sus clases. La baja lo bloquea con `for update`.
- Dar de baja un horario que ya está inactivo borra igual sus clases que no empezaron y no tienen asistencias.
- `quitarClasesDesde` bloquea las clases antes de contar sus asistencias.

Los tests de carreras no usan esperas fijas. Una transacción del test toma el bloqueo, como explica `docs/entorno/tests-api.md` en "Errores y concurrencia", y el test espera a que `pg_stat_activity` muestre la consulta de la app esperando un `Lock` antes de seguir.

- [x] Test: un horario dado de baja mientras `generarClases` esperaba su bloqueo no vuelve a tener clases.
- [x] Test: dar de baja un horario inactivo que tiene clases futuras sin asistencias responde 200 y las borra.
- [x] Test: una asistencia registrada mientras la baja esperaba hace que la baja responda 422 con el mensaje de anotados, no 500, y no borra nada.

#### Notas de la tarea 4

- `generarClases` lista los ids de los horarios activos y abre una transacción por horario. Adentro, `bloquearParaGenerar` lee el horario con `for share` y `activo = true`, y recién ahí inserta sus clases. La transacción hace falta porque la tarea de cada hora llama con `db`: sin ella, el `for share` se suelta al terminar la consulta. Dentro de un `POST` o de una reactivación, la transacción es un `savepoint` de la del service.
- `actualizarHorario` bloquea el horario con `for update` al empezar, en todo `PATCH` y no solo en la baja. Así un cambio de día o de hora tampoco lee las clases mientras la tarea inserta una semana nueva con los datos viejos.
- `quitarClasesDesde` lee las clases con `bloquearDelHorarioDesde` (`for update`, por fecha e id) antes de contar asistencias.
- Orden de los bloqueos: el horario va antes que sus clases. La baja y todo `PATCH` toman el horario y después las clases. `generarClases` toma el horario y después inserta las clases, de a un horario por transacción. `registrarAsistencia` toma la clase y después el pago, y nunca el horario. La baja y la asistencia solo comparten la clase: la baja no toma pagos y la asistencia no toma el horario. La que llega segunda a la clase espera, y la primera no espera nada que tenga la segunda. Las únicas transacciones que toman varias clases de un horario son la baja y el cambio de horario, y las dos esperan primero el bloqueo del horario. No se encontró un ciclo.
- Si la baja toma la clase antes que la asistencia, la asistencia espera, la baja borra la clase y `registrarAsistencia` responde 404 "No existe la clase". No hay test de ese orden.
- El test de la baja durante la generación simula la baja dentro de la transacción del test (`for update` y `activo = false`), porque la baja de la app abre su propia transacción y no se la puede dejar abierta. Antes del arreglo la generación esperaba igual, en la clave foránea de `clase.horario_id`, y al soltarse creaba las 8 clases.
- El test de la asistencia durante la baja usa el código real de los dos lados: el test bloquea el pago con `elegirPagoParaAsistencia`, `registrarAsistencia` queda esperando con la clase del 24 tomada, y la baja queda esperando esa clase. Antes del arreglo la baja respondía 500.
- `esperarConsultasBloqueadas` de `apps/api/test/bloqueos.ts` está documentado en `docs/entorno/tests-api.md`. Los tres tests pasaron cinco veces seguidas.
- La revisión de `6d1b878` no encontró deadlocks y corrió los tests de carrera 10 de 10. Dejó cuatro hallazgos, arreglados en el commit siguiente:
  - Ningún test cuidaba el `for update` del horario en `actualizarHorario`. Se sumó "una baja que espera a la generación borra también la clase que la generación insertó": el test tiene el horario `for share`, lanza la baja por la API, espera el `Lock`, inserta la clase del 2026-05-05 y confirma. Sin el bloqueo la baja borraba antes y esa clase sobrevivía.
  - Ningún test cuidaba la transacción por horario de `generarClases`. Con un `insert` autocommit, la verificación de la clave foránea `clase.horario_id` toma `for key share` sobre el horario y la baja espera igual, así que bloquear la fila del profesor no alcanza. El test "una baja que llega mientras generarClases inserta espera a que la generación confirme" toma `lock table clase in share mode`: el `insert` espera antes de tocar el horario, y la baja de un horario sin clases no choca con ese bloqueo. Sin la transacción, la baja terminaba primero y quedaban las 8 clases. El test espera con `Promise.race` entre la baja y `esperarConsultasBloqueadas(2)`, para que sin el arreglo falle por las clases y no por el tope de 5 s.
  - El test de la asistencia durante la baja compara filas y respuestas completas.
  - Previo a esta tarea: `seguirAlHorario` leía sin bloquear las clases que siguen al horario. Un suplente puesto entre esa lectura y `copiarDelHorario` quedaba pisado por el profesor y la hora del horario. Ahora `bloquearSinCambiosPropiosDesde` (antes `sinCambiosPropiosDesde`) bloquea esas clases con `for update of clase`, por fecha e id, en la misma lectura que decide cuáles siguen al horario. Así READ COMMITTED vuelve a evaluar la condición sobre la versión nueva de la clase. El orden sigue siendo el horario antes que las clases. Test en `propagacion.test.ts`.
  - Los cinco tests de carrera pasaron cinco veces seguidas.

### Tarea 5: un horario nuevo crea clases en días que ya pasaron (C9)

Hoy un horario nuevo rige desde el lunes de la semana (`horarios.service.ts:72`), y `generarClases` crea su clase de cada semana desde ese lunes. Un profesor dado de alta el miércoles 11 con un horario de los martes queda con una clase el martes 10, pero su porcentaje rige desde el 11. Anotar a alguien o registrar una suplencia en esa clase responde 422 "El profesor no tiene un porcentaje vigente el 2026-03-10", y el tablero la cuenta como dictada. Pasa igual con el alta desde el asistente (`apps/api/src/modules/asistente/alta-de-profesor.service.ts:16-18`) y al reactivar un horario (`horarios.service.ts:41`).

Después del arreglo, `generarClases` no crea clases con fecha anterior a hoy.

- [x] Test: el miércoles 11, crear un horario de los martes no crea la clase del 10. La primera es la del 17.
- [x] Test: el miércoles 11, crear un horario de los miércoles crea la clase del 11.
- [x] Test: el miércoles 11, reactivar un horario de los martes no crea la clase del 10.
- [x] Test: el miércoles 11, el alta desde el asistente de un profesor con un horario de los martes no crea la clase del 10.
- [x] `clases-por-adelantado.md` dice que la semana actual se genera desde hoy, no "incluidos los días que ya pasaron".

#### Notas de la tarea 5

- `generarClases` deja afuera las semanas en las que la fecha del horario (`lunes + diaSemana - 1`) es anterior a `hoy`. El filtro está en `generarClases` y no en `crearClasesQueFaltan`, porque `crearClaseDeTest` usa esa función para armar clases pasadas en los tests. Vale para los cuatro caminos, porque los cuatro llaman a `generarClases`: `POST /api/horarios`, la reactivación por `PATCH`, la tarea de cada hora y el alta desde el asistente (`crearHorarioEn`).
- El corte es el día y no la hora: el miércoles 11 a las 12, un horario de los miércoles a las 9 crea la clase del 11. El test lo fija con esa hora. Duda para el estudio: con el corte en la hora, esa clase no existiría y no se podría cargar una asistencia de la mañana registrada a la tarde. Se dejó el día, como pide el plan.
- El test de crear un horario de los miércoles pasaba antes del arreglo: cuida que el corte no sea mañana. Los otros tres fallaron por la clase del 10.
- El test del alta desde el asistente va por `POST /api/asistente/altas-de-profesor`, la ruta de "Crear profesor" de la tarjeta, sin el modelo falso: el alta no pasa por Gemini, solo la propuesta.
- Ningún test existente se rompió: con el arreglo pasaron los 294 tests de la API sin tocar ninguno. Las clases de fechas pasadas que usan los tests ya salían de `crearClaseDeTest`. `e2e/datos-de-ejemplo.ts` y `e2e/recepcion.spec.ts` crean horarios de hoy y de mañana, que el corte no toca.
- También se cambió la regla 1 de *Clases por adelantado* en `docs/estructura de base de datos.md` y la nota de "Datos de prueba" de `docs/entorno/tests-api.md`.
- La revisión de `f806f1e` confirmó con un test temporal un caso previo a esta feature: `adoptarClaseUnica` (`clases.service.ts`) no mira si la clase única ya pasó. El miércoles 11, un `POST /api/horarios` con el `claseId` de una clase única de Erik del martes 10 y Lucía de titular responde 201: la clase del 10 pasa al horario con Lucía de titular y Erik de profesor, y sale como suplencia. No crea una clase pasada ni cambia a quién se le paga, pero cambia una clase que ya empezó. Desde la web casi no se llega: "Agregar a todas" aparece al crear la clase única, que no puede ser de un día pasado. Queda para que el estudio decida si la API rechaza adoptar una clase única de un día anterior a hoy.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `modules/horarios/test/propagacion.test.ts`, cambio de día a la noche | Volver a usar hoy como corte sin mirar la hora |
| `modules/horarios/test/propagacion.test.ts`, cambio de titular a la noche | Lo mismo, en el titular y el porcentaje de la asistencia |
| `modules/horarios/test/propagacion.test.ts`, baja a la noche | Volver a contar como anotados a los de una clase que ya empezó |
| `modules/horarios/test/propagacion.test.ts`, cambio de día antes de la clase | Cortar en el día siguiente en lugar de en la primera clase que no empezó |
| `modules/horarios/test/propagacion.test.ts`, cambio de hora a la noche | Dejar afuera del corte solo el día y el titular |
| `modules/horarios/test/propagacion.test.ts`, adelantar la hora a las 11 al mediodía | Mirar solo el día al decidir si la clase queda en un momento que ya pasó |
| `packages/shared/src/test/fechas.test.ts`, `momentoEnEstudio` | Tomar la hora en UTC en lugar de en la zona del estudio |
| `packages/shared/src/test/fechas.test.ts`, `yaEmpezo` | Comparar solo el día, o la hora sin el día |
| `modules/clases/test/clases.test.ts`, titular guardado al generar | No copiar el titular a la clase, o copiarlo en una clase única |
| `modules/clases/test/clases.test.ts`, titular después del cambio | Volver a leer el titular del horario |
| `modules/clases/test/clases.test.ts`, volver al titular de la clase | Que "Volver a" use el titular del horario |
| `modules/clases/test/clases.test.ts`, cambio de hora después del cambio de titular | Que una clase siga al horario mirando solo su titular, sin comparar su profesor con el del horario |
| `modules/clases/test/clases.test.ts`, clase única que pasa a un horario | No copiar el titular del horario al adoptar la clase única |
| `modules/clases/test/clases.test.ts`, suplente del 31 antes del cambio de titular | Cambiar el titular solo en las clases que siguen al horario |
| `modules/clases/test/clases.test.ts`, Lucía puesta a mano el 31 antes del cambio | Lo mismo: la clase queda como suplencia del titular viejo y deja de seguir al horario |
| `modules/clases/test/clases.test.ts`, hora propia el 31 antes del cambio | Lo mismo: la clase queda con cambios propios aunque se la vuelva al horario |
| `modules/clases/test/clases.test.ts`, volver a un titular dado de baja | Volver a pedir que el titular esté activo |
| `modules/horarios/test/horarios.test.ts`, editar con el titular dado de baja | Volver a verificar el profesor aunque no cambie |
| `modules/horarios/test/horarios.test.ts`, pasar el horario a otro profesor dado de baja | Dejar de verificar el profesor nuevo en `actualizarFila` |
| `modules/clases/test/clases.test.ts`, profesor dado de baja que no es titular | Dejar de verificar el profesor nuevo |
| `modules/horarios/test/horarios.test.ts`, baja durante la generación | Sacar el bloqueo de `generarClases` o la segunda lectura de `activo` |
| `modules/horarios/test/horarios.test.ts`, segunda baja | Volver a borrar solo si el horario estaba activo |
| `modules/horarios/test/horarios.test.ts`, asistencia durante la baja | Contar las asistencias sin bloquear las clases |
| `modules/horarios/test/horarios.test.ts`, baja que llega mientras la generación inserta | Generar sin una transacción por horario: el `for share` se suelta antes del `insert` |
| `modules/horarios/test/horarios.test.ts`, baja que espera a la generación | Sacar el `for update` del horario al empezar `actualizarHorario` |
| `modules/horarios/test/propagacion.test.ts`, suplente puesto mientras el cambio de hora esperaba | Leer sin bloquear las clases que siguen al horario en `seguirAlHorario` |
| `modules/horarios/test/horarios.test.ts`, un horario de los martes creado el miércoles 11 | Volver a generar desde el lunes |
| `modules/horarios/test/horarios.test.ts`, un horario de los miércoles creado el miércoles 11 | Cortar en mañana en lugar de en hoy, o en la hora en lugar del día |
| `modules/horarios/test/horarios.test.ts`, reactivar un horario de los martes el miércoles 11 | Generar desde el lunes al reactivar |
| `modules/asistente/test/alta-de-profesor.test.ts`, un alta el miércoles 11 | Que el alta genere las clases por otro camino |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar /agenda "/clases/:clase" /grilla --rol admin`. Las clases muestran a su titular y ninguna aparece como suplencia sin serlo.
