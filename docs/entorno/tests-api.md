# Tests de la API

Trampas de los tests de integración y de service. El modelo a seguir está en la sección "Tests" de `CLAUDE.md`.

## Base y ejecución

- **Un solo Postgres por corrida**, archivos en serie. Cada archivo llama a `base.limpiar()` en `beforeEach`.
- **Si la sesión se reinició, Docker Desktop puede estar apagado.** Los tests fallan con `Could not find a working container runtime strategy`. Abrí Docker Desktop y esperá a que `docker info` responda.
- **Una tabla nueva va en `TABLAS`** de `apps/api/test/db.ts`.

## Errores y concurrencia

- **Drizzle envuelve los errores del driver** en `cause`. Para detectar violaciones de `unique` usá `esViolacionUnica()` de `lib/postgres.ts`.
- **Para probar que una consulta toma un bloqueo `for update`** sin depender de la suerte: abrí una transacción que tome el bloqueo y, adentro, otra con `set local lock_timeout = '50ms'` que tiene que fallar con código `55P03`. Ver `apps/api/src/modules/pagos/test/pagos.service.test.ts`.
- **Para probar una carrera entre dos operaciones**: una transacción del test toma el bloqueo, lanza la operación de la app sin `await` y llama a `esperarConsultasBloqueadas(n)` de `apps/api/test/bloqueos.ts`. Ese ayudante consulta `pg_stat_activity` en un bucle hasta que haya `n` consultas de otras conexiones con `wait_event_type = 'Lock'`, y falla a los 5 s. Recién ahí el test termina la transacción y espera el resultado de la app. Sin esperas fijas ni reintentos. Si la app tiene que esperar en dos lugares, se lanza la primera operación, se espera 1, se lanza la segunda y se espera 2. Ejemplos en `modules/horarios/test/horarios.test.ts`, describe "la baja de un horario y la tarea de cada hora". Una consulta que espera la clave foránea de un `insert` también cuenta como `Lock`: `for update` choca con el `for key share` que toma Postgres al verificarla.
- **Para frenar un `insert` antes de que toque otra tabla**, el test toma `lock table <tabla> in share mode`. El `insert` espera al empezar, antes de verificar sus claves foráneas. Bloquear la fila referenciada no sirve para eso: la verificación de las claves foráneas toma `for key share` sobre las filas referenciadas, y otra transacción que pida `for update` sobre ellas espera igual. Ejemplo: "una baja que llega mientras generarClases inserta" en `horarios.test.ts`.
- **Para frenar un `insert` en la verificación de sus claves foráneas**, después de que su transacción ya leyó y bloqueó lo demás, el test toma `for update` sobre una fila referenciada que la operación no bloquea antes. El `insert` queda esperando el `for key share` de esa verificación. Ejemplo: "un alta de asistencia que leyó el porcentaje viejo…" en `modules/profesores/test/profesores.test.ts` bloquea la alumna, porque `registrarAsistencia` bloquea la clase y el pago pero no la alumna.
- **Para frenar una operación después de que actualizó filas**, y que las tenga bloqueadas mientras llega la otra: si su último paso es un `update` de una tabla, el test toma `lock table <tabla> in share mode`. El `select ... for update` del principio pasa, porque `share` choca con el `update` y no con el `for update`. Si actualiza varias clases en un bucle, el test toma `for update` sobre una fila que el bucle actualiza más adelante. Ejemplos: los tests "mientras se carga un porcentaje nuevo de Erik" en `modules/clases/test/clases.test.ts` y `modules/horarios/test/propagacion.test.ts`.
- **Para probar que un bloqueo va antes de un `update` dentro de un bucle**, el dato que se cruza va en la primera vuelta que llega al `update`. Si va en una vuelta posterior, la operación se frena en el bloqueo durante una vuelta anterior, antes de tocar el dato, y el test pasa también con el bloqueo después del `update`. Ejemplo: "pasar el horario a Lucía cuando el porcentaje nuevo de Erik ya bloqueó a Erik…" en `modules/horarios/test/propagacion.test.ts` anota a Martina en la clase del 10, la primera que recorre `seguirAlHorario`.
- **Si la versión rota del código no espera**, `esperarConsultasBloqueadas` falla por el tope de 5 s y no muestra el daño. Con `await Promise.race([operacion, esperarConsultasBloqueadas(n)])` el test sigue apenas termina la operación, y falla por los datos.

## Reloj y sesión

- **Un test que adelanta el reloj más de 7 días** tiene que volver a loguearse con la app nueva: la sesión vence a los 7 días.

## Datos de prueba

- **El alta de un alumno usa el reloj de la app:** `crearAlumno(datos, ahora)`. En los tests, `crearAlumnoDeTest(datos, ahora)` usa `AHORA` si no se le pasa otro momento.
- **Asistencias y suplencias en fechas pasadas:** el profesor tiene que tener un porcentaje vigente desde antes de esa fecha, si no la API responde 422. `crearProfesorDeTest` lo pone desde `2026-01-01`, y acepta otro día de alta como segundo parámetro. Ese día es también el alta del profesor: las liquidaciones y el tablero de un mes anterior no lo listan.
- **Las clases se crean por adelantado** con `generarClases(ej, hoy)` de `modules/horarios/horarios.service.ts`. `crearHorarioDeTest` inserta solo la fila del horario: para tener sus clases se llama a `generarClases(db, hoy)`, y para una fecha anterior a `hoy`, que el generador no crea (ni en una semana pasada ni en un día pasado de la semana actual), a `crearClaseDeTest(horarioId, fecha)` de `apps/api/test/fabricas.ts`, que devuelve `{ id, fecha }`. `POST /api/horarios` sí las crea, también desde hoy. Con `AHORA` (martes 10 a las 12), un horario de los lunes generado ese día empieza el 16.

## Tareas que corren solas

La baja automática vive en `programarTareas` de `src/tareas.ts`, llamada desde `server.ts` después de `listen`. Ahí Fastify ya no deja agregar hooks, así que devuelve una función para detenerlas. Los tests usan `buildApp` y no las arrancan.
