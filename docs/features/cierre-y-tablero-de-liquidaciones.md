# Cierre y tablero de liquidaciones

**Estado:** lista  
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

Después del arreglo, el cierre corre en una transacción que bloquea la fila del profesor (`for update`), lee las asistencias y guarda la liquidación. `verificarMesAbierto`, que usan registrar y borrar una asistencia y cambiar el profesor de una clase, bloquea la fila del profesor con `for key share` antes de mirar. Así el cierre y esas operaciones van una después de la otra, y la segunda ve lo que hizo la primera.

Los tests son de carrera, con `esperarConsultasBloqueadas` (`docs/entorno/tests-api.md`, "Errores y concurrencia"). Una transacción del test hace de cierre, de suplencia o de borrado, la app corre la otra operación, y al final se miran la respuesta y los datos.

- [x] Test: un cierre que llega mientras se borra una asistencia espera y cierra por las asistencias que quedaron.
- [x] Test: registrar una asistencia, borrarla o cambiar el profesor de una clase durante el cierre de ese profesor responde 422 y no cambia nada. Lo mismo al cambiar el profesor durante el cierre del suplente.
- [x] Test: borrar una asistencia mientras su clase pasa a un profesor con el mes cerrado responde 422 y la asistencia sigue anotada.
- [x] Test: los cierres de los dos profesores de una suplencia esperan a que termine, ninguno falla por deadlock y la clase se paga una sola vez.

#### Cambios al plan (2026-12-21)

- El plan pedía `for share` en `verificarMesAbierto`. Se usa `for key share`, que ya toma `porcentajeVigente`. Choca con el `for update` del cierre, que es lo que hace falta. `for share` choca además con editar los datos del profesor, sin ninguna ventaja.
- El plan pedía tests con `lock_timeout` y `55P03`. No sirven para registrar ni para la suplencia: las dos ya esperaban la fila del profesor en `porcentajeVigente`, después de mirar si el mes estaba abierto, así que darían `55P03` también sin el arreglo. Lo que importa es que el bloqueo va antes de mirar. Además, los services abren su propia transacción y el test no puede ponerle un `lock_timeout`.
- `borrarAsistencia` bloquea también la clase, como el resto. Sin eso leía el profesor de la clase, una suplencia la pasaba a otro profesor, ese otro cerraba el mes, y el borrado miraba solo el mes del primero.
- `actualizarClase` ya no bloquea aparte al profesor anterior. Si cambia el profesor, lo bloquea `verificarMesAbierto`; si cambia solo la fecha, el profesor es el mismo y lo bloquea `porcentajeVigente`. Los dos van antes de actualizar las asistencias.
- `bloquearCambiosDePorcentaje` pasó a llamarse `bloquearProfesorCompartido`, porque ahora también frena el cierre. `bloquearProfesor` es el `for update` que comparten el cierre y `agregarPorcentaje`.

#### Orden de bloqueos

El orden es horario, clases, profesor y después pagos o asistencias. Una operación que no usa una de esas filas la saltea. Una operación que bloquea varios pagos los toma en una sola consulta ordenada por `pago.id`, así dos operaciones que comparten dos pagos los piden en el mismo orden.

Los pagos de los anotados en `actualizarClase` y `actualizarHorario`, el orden por `pago.id`, y las filas de `extenderVencimiento`, `registrarPago` y `anularPago`, se agregaron en [reglas de pagos y asistencias](reglas-de-pagos-y-asistencias.md) (2026-12-21).

La segunda frase de `registrarAsistencia` y la fila de `darDeBajaPorNoComprar` se agregaron en [validaciones y carreras de la API](validaciones-y-carreras-de-la-api.md) (2026-12-22). La baja no agrega un ciclo: las demás operaciones bloquean un solo alumno, y la baja, con sus alumnos bloqueados, no espera pagos ni asistencias. El cobro en el acto tampoco: bloquea al alumno en el mismo punto del orden que antes, y la consulta nueva no bloquea.

| Operación | Qué bloquea, en orden | ¿Mira si el mes está abierto? |
|---|---|---|
| `cerrarLiquidacion` | profesor `for update` | Sí, y lo cierra |
| `registrarAsistencia` | clase `for update`, profesor `for key share`, pagos del alumno `for update` ordenados por id, y el alumno `for update` si se cobra en el acto. Con el alumno bloqueado, vuelve a mirar sin bloquear si hay un pago con clases libres antes de cobrar | Sí |
| `borrarAsistencia` | clase `for update`, profesor `for key share`, la asistencia al borrarla | Sí |
| `actualizarClase`, cambio de profesor | clase `for update`, profesor anterior y después el nuevo `for key share`, asistencias de la clase | Sí, el de los dos |
| `actualizarClase`, cambio de fecha | clase `for update`, profesor `for key share`, pagos de los anotados `for share` si la clase va hacia adelante, asistencias de la clase | No hace falta: solo toca clases de hoy en adelante |
| `actualizarClase`, cancelar, y `borrarClaseUnica` | clase `for update` | No hace falta: rechazan una clase con asistencias |
| `actualizarHorario` | horario `for update`, sus clases `for update`, los dos profesores `for key share` en todas las clases, pagos de los anotados de todas las clases que van hacia adelante `for share` ordenados por id, asistencias de cada clase | No hace falta: solo toca clases que no empezaron |
| `extenderVencimiento` | pago `for update` | No hace falta: no toca asistencias |
| `registrarPago` | alumno `for update`, y después inserta el pago | No hace falta: no toca asistencias |
| `anularPago` | pago `for update`, y el alumno `for update` si el pago lo reactivó | No hace falta: rechaza un pago con asistencias |
| `darDeBajaPorNoComprar` | los alumnos candidatos `for update` en una sola consulta ordenada por id, y después vuelve a leer sus compras sin bloquear | No hace falta: no toca asistencias |
| `agregarPorcentaje` | profesor `for update`, asistencias desde `vigenteDesde` | No hace falta: rige desde hoy o después |
| `crearHorario` con `claseId` | profesor `for key share` (lo toma la clave foránea al insertar el horario), clase `for update` | No hace falta: no cambia quién da la clase ni su fecha, y no toca asistencias |

Un mes se cierra recién desde el día 1 del siguiente, así que las clases de hoy en adelante nunca son de un mes que se puede cerrar.

Por qué el cierre no agrega un deadlock:

- El cierre bloquea una sola fila de profesor, y no tiene nada bloqueado mientras la espera. Una vez que la tiene no espera clases, pagos ni asistencias: las asistencias las lee sin bloquear. Quien espera al cierre siempre termina pasando.
- `for key share` no choca con `for key share`. Dos suplencias cruzadas, una de Erik a Iaru y otra de Iaru a Erik, no se esperan entre sí, aunque haya un cierre esperando a alguno de los dos.
- Una suplencia puede tener a Erik y esperar a Iaru. A Iaru lo puede tener un cierre, que no espera a nadie, o `agregarPorcentaje`, que espera solo asistencias de clases de Iaru. Quien cambia esas asistencias bloquea antes al profesor de la clase, así que nadie las tiene mientras `agregarPorcentaje` tiene a Iaru.
- `registrarAsistencia` ahora bloquea al profesor antes que los pagos, y antes era al revés. Ninguna otra operación tiene un pago y espera a un profesor.
- `crearHorario` con `claseId` va al revés del orden: tiene al profesor y espera la clase. No hay deadlock porque quien tiene una clase pide al profesor solo con `for key share`, que no choca con el suyo. Un `for update` del profesor pedido con una clase bloqueada sí lo crearía. Por eso `bloquearProfesor` se llama solo sin clases bloqueadas, como hacen el cierre y `agregarPorcentaje`.

Se comprobó además con una prueba de estrés que no quedó en el repositorio: 120 rondas con diez operaciones a la vez sobre dos profesores (un alta, dos borrados, dos suplencias cruzadas, los dos cierres, dos porcentajes nuevos y un cambio de horario). No hubo deadlocks ni otros errores que no fueran 422, y todos los montos cerrados coincidieron con sus asistencias. Con `verificarMesAbierto` sin el bloqueo, la misma prueba dio 6 montos que no coincidían.

### Tarea 2: la confirmación del cierre muestra un sueldo viejo (L7)

Hoy el diálogo de cierre (`apps/web/src/features/liquidaciones/Liquidar.tsx:67`, `:73` y `:116`) muestra el sueldo del tablero cargado al entrar, y el `POST` lleva solo `{ profesorId, periodo }`. Si mientras tanto otra computadora anota una asistencia, el admin confirma "¿Cerrar la liquidación de Lucía Gómez por $2.000?" y la API congela $2.600. Después del cierre, "Sueldo" pasa a $2.600 sin ningún aviso.

Después del arreglo, el `POST` lleva el `monto` confirmado (en el esquema de `packages/shared`). La API lo compara con el que calcula dentro de la transacción de la tarea 1. Si difiere, responde 422 "El sueldo cambió: ahora es $2.600. Revisalo antes de cerrar" y no cierra. La web muestra el error en el diálogo y vuelve a pedir el tablero.

- [x] Test: cerrar con un monto distinto del calculado responde 422 y no crea la liquidación. Con el monto calculado responde 201.
- [x] Test: el `POST` de la web lleva el monto que muestra el diálogo. Con un 422, el diálogo muestra el error y el sueldo se actualiza.
- [x] Test, pedido por la revisión de la tarea: dos cierres a la vez del mismo profesor responden 201 y 422 "ya está cerrada".
- [x] Test, pedido por la revisión de la tarea: mientras el `POST` del cierre no responde, los dos botones del diálogo están deshabilitados y un clic en el fondo no lo cierra. Después de un 422, "Cerrar liquidación" sigue deshabilitado hasta que llega el tablero nuevo.

#### Cambios al plan (2026-12-21)

- El cierre mira primero si el mes ya está cerrado, con `verificarMesAbierto`, y después compara el monto. Sin eso, un cierre con un monto viejo de un mes que ya cerró otra persona respondería "El sueldo cambió". Como el cierre tiene la fila del profesor con `for update`, dos cierres van uno después del otro y el segundo ve el primero. Por eso se sacó la traducción de `liquidacion_profesor_periodo_uq`, que ya no tenía un caso que la alcanzara. La restricción sigue en la base.
- La web vuelve a pedir el tablero con cualquier respuesta del `POST`, y espera esos datos antes de habilitar los botones del diálogo. Así el error y el sueldo nuevo aparecen juntos, y no se puede confirmar otra vez el monto viejo.
- Si el tablero nuevo dice que el mes ya está cerrado, el diálogo deja el error a la vista y deshabilita "Cerrar liquidación".
- El error de cerrar pasó del panel al diálogo, que ahora queda abierto hasta que la API responde bien. El test "muestra en el panel el error de la API al cerrar" pasó a buscarlo en el diálogo, y comprueba además que no vuelve al abrirlo de nuevo.
- Los tests que ya cerraban un mes (`liquidaciones.test.ts`, `tablero.test.ts`, `profesores.test.ts`) mandan ahora el monto. El de la carrera con un borrado confirma 1400, lo que queda después de borrar.

### Tarea 3: un profesor dado de alta después del mes aparece en ese mes (L6)

Hoy `liquidaciones.service.ts:28` lista a todos los activos y a los inactivos con asistencias. Pedro, dado de alta el 3 de diciembre, aparece en noviembre con $0 y "sin cerrar" en `/api/liquidaciones`, en `/api/tablero` y en Liquidar, que muestra "1 de 2 profesores pagados". También aparece en junio de 2025. La API deja cerrar su noviembre por $0.

- [x] Test: con Pedro dado de alta el 3 de diciembre, la liquidación de noviembre no lo lista y la de diciembre sí.
- [x] Test: el tablero de noviembre no lo lista.
- [x] Test: cerrar su noviembre responde 422.
- [x] Test, pedido por la revisión de la tarea: un profesor dado de alta el día 1 del mes siguiente no sale en el mes, y cerrar su liquidación responde 422.
- [x] `liquidaciones.md:19` ("El resumen muestra a todos los profesores activos, aunque no tengan asistencias") dice la regla nueva.

#### Cambios al plan (2026-12-21)

- Los tests usan abril y marzo de 2026 en lugar de diciembre y noviembre, porque el reloj de esos archivos es el 5 de abril de 2026. Cubren también un alta el último día del mes, que cuenta para ese mes. `crearProfesorDeTest` acepta el día de alta como segundo parámetro.
- La regla del alta sale de una sola función, `idsDadosDeAltaAntesDe(ej, dia)` de `profesores.service.ts`: los profesores con algún porcentaje vigente desde antes de ese día. Eso equivale a comparar el primer porcentaje, y un porcentaje posterior no cambia el resultado.
- El test del tablero de enero de 1900 esperaba a Erik y a Iaru, dados de alta el 2026-01-01. Con la regla nueva la lista sale vacía.
- Si el mes ya está cerrado, el cierre lo dice antes de mirar el alta. Un mes anterior al alta que se cerró por $0 antes de este arreglo sigue en la base, pero deja de listarse. No suma nada a los sueldos.

Qué responde cada lugar en un mes anterior al alta:

| Lugar | Respuesta |
|---|---|
| `GET /api/liquidaciones` | No lista al profesor |
| `GET /api/tablero`, y con él Resumen, Liquidar y Estadísticas | No lista al profesor |
| Comparación con el mes anterior | En el mes del alta, `asistenciasMesAnterior` es 0 |
| `POST /api/liquidaciones` | 422 "El profesor todavía no estaba dado de alta en 2026-11" |
| `GET /api/liquidaciones/detalle` | Lista vacía, sin cambios: no hay asistencias anteriores al alta |
| `GET /api/tablero/profesores/:id` | 200 sin sueldo ni clases dictadas, sin cambios. El profesor existe, y `sueldoPorMes` necesita los seis meses para el gráfico, con 0 en los anteriores al alta. Las suplencias recibidas siguen contando por el titular actual del horario |
| CSV | La web lo arma con la ficha del profesor elegido en la lista, así que no se puede descargar |

### Tarea 4: "Por horario" muestra el horario de hoy en meses pasados (C17)

Hoy la ficha del profesor en el tablero arma "Por horario" con el estilo, el día y la hora actuales del horario (`apps/api/src/modules/tablero/tablero.repository.ts:44-47`), y ordena las filas por ellos (`tablero.service.ts:145-152`). Si en abril el horario pasó de "Hip-Hop" los martes a "Hip-Hop Avanzado" los jueves, marzo muestra "Hip-Hop Avanzado · Jueves · 19:00" para clases que fueron "Hip-Hop" los martes. Un cambio a mitad de mes junta las cuatro clases en una sola fila. Los montos y las cantidades están bien.

- [x] Test: después del cambio de abril, marzo muestra una fila "Hip-Hop", martes, 19:00, con 2 clases, 2 asistencias y 1400.
- [x] Test: con el cambio el 15 de marzo, marzo muestra dos filas: martes "Hip-Hop" con 2 clases, y jueves "Hip-Hop Avanzado" con 2 clases, ordenadas por día y hora.
- [x] Test: un cambio de la hora de inicio en abril no cambia la hora que muestra marzo.
- [x] Test: una clase movida de día una sola semana sale en su propia fila, y las filas se ordenan por día.
- [x] Test: dos estilos del mismo día y hora salen por fecha, y las clases únicas siguen juntas en una fila.
- [x] Test de la web: con dos filas del mismo horario, ir a otro mes y volver no deja filas viejas en la tabla.

#### Cambios al plan (2026-12-21)

- El plan decía 1300 para marzo. Los datos de `tablero.test.ts` suman 1400: Martina usa un pack de 1300 por clase y Joaquín una clase suelta de 1500, los dos al 50%.
- Se agregaron los tres últimos tests. La web usaba el id del horario como clave de React, y con dos filas del mismo horario quedaba una fila de marzo en la tabla al volver a febrero. Ahora la clave es el horario con su día, hora y estilo.
- Si dos filas tienen el mismo día y la misma hora, va primero la que tuvo la clase más vieja del mes. Para eso `listarClasesDelProfesor` ordena por fecha.
- El día sale de la fecha de la clase con `diaSemanaIso`. La consulta sigue leyendo `horario`, pero solo el titular, para contar las suplencias.
- El nivel y la hora de fin no separan filas: la pantalla no los muestra.

### Tarea 5: el CSV no neutraliza las fórmulas (L8)

Hoy `apps/web/src/features/liquidaciones/csv.ts:6-9` escribe los textos tal cual. Un alumno llamado "=1+1 García", un pack "+54 9 11", "-Pack especial" o "@SUMA(A1)", o un estilo `=HIPERVINCULO(...)`, se abren como fórmulas en una planilla. Las comillas no alcanzan para neutralizarlas.

Después del arreglo, una celda de texto que empieza con `=`, `+`, `-`, `@`, tabulación o retorno de carro lleva un apóstrofo delante. Los montos son números y no cambian.

- [x] Test: "=1+1 García" sale como `'=1+1 García`, y lo mismo con `+`, `-` y `@`.
- [x] Test: un estilo con fórmula y punto y coma sale entre comillas, con el apóstrofo adentro.
- [x] Test: un monto de -500 sale como número, sin apóstrofo.

#### Cambios al plan (2026-12-21)

- El primer test cubre también la tabulación y el retorno de carro. Con el retorno de carro la celda va entre comillas, con el apóstrofo adentro.
- Los tests de los pasos 2 y 3 pasaron apenas se escribieron, porque la implementación del paso 1 ya los cubría. El del paso 2 falla con el código anterior al arreglo, y el del paso 3 falla si el apóstrofo se pone también a los números.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `modules/liquidaciones/test/liquidaciones.test.ts`, cierre mientras se borra una asistencia | Sacar la transacción o el bloqueo del cierre, o pasarlo a `for no key update` |
| `modules/liquidaciones/test/liquidaciones.test.ts`, registrar, borrar o cambiar el profesor durante el cierre | Sacar el bloqueo de `verificarMesAbierto`, o ponerlo después de mirar si el mes está cerrado |
| `modules/liquidaciones/test/liquidaciones.test.ts`, cambiar el profesor durante el cierre del suplente | Mirar solo el mes del profesor anterior |
| `modules/liquidaciones/test/liquidaciones.test.ts`, borrar mientras la clase cambia de profesor | Leer el profesor de la clase sin bloquearla |
| `modules/liquidaciones/test/liquidaciones.test.ts`, cierres de los dos profesores durante una suplencia | Sacar el bloqueo del cierre o el de `verificarMesAbierto` |
| `modules/liquidaciones/test/liquidaciones.test.ts`, monto distinto | Volver a congelar el monto calculado sin compararlo |
| `modules/liquidaciones/test/liquidaciones.test.ts`, mes ya cerrado con otro monto | Comparar el monto antes de mirar si el mes está cerrado |
| `modules/liquidaciones/test/liquidaciones.test.ts`, dos cierres a la vez | Mirar si el mes está cerrado antes de bloquear al profesor: el segundo cierre responde 500 |
| `features/liquidaciones/test/liquidar.test.tsx`, monto en el `POST` y 422 | Dejar de mandar el monto, no mostrar el error, o volver a pedir el tablero solo si el cierre salió bien |
| `features/liquidaciones/test/liquidar.test.tsx`, mientras se cierra | Sacar `cerrar.isPending` del botón de confirmar, del de cancelar o de `salir()`, o no esperar la recarga del tablero en `onSettled` |
| `features/liquidaciones/test/liquidar.test.tsx`, otra persona ya cerró el mes | Dejar confirmar de nuevo un mes cerrado |
| `features/liquidaciones/test/liquidar.test.tsx`, error de la API en el diálogo | Cerrar el diálogo antes de la respuesta, o guardar el error de un intento cancelado |
| `modules/liquidaciones/test/liquidaciones.test.ts`, profesor dado de alta después | Volver a listar a todos los activos, o dejar afuera a quien se dio de alta el último día del mes |
| `modules/liquidaciones/test/liquidaciones.test.ts`, alta el día 1 del mes siguiente | Contar en el mes a quien tiene el primer porcentaje desde el día 1 del mes siguiente (`lte` en lugar de `lt` en `idsConPorcentajeAntesDe`) |
| `modules/liquidaciones/test/liquidaciones.test.ts`, profesor dado de baja con asistencias en el mes | Filtrar solo por activo y alta, y perder el sueldo de alguien que ya no trabaja |
| `modules/tablero/test/tablero.test.ts`, tablero sin el profesor nuevo | Filtrar en liquidaciones y no en el tablero |
| `modules/tablero/test/tablero.test.ts`, ficha de un mes anterior al alta | Suponer que el profesor está siempre en el resumen del mes |
| `modules/liquidaciones/test/liquidaciones.test.ts`, cierre antes del alta | Dejar cerrar un mes anterior al alta, o rechazar también el mes del alta |
| `modules/tablero/test/tablero.test.ts`, rótulo de un mes pasado | Volver a leer el estilo y el día del horario |
| `modules/tablero/test/tablero.test.ts`, cambio a mitad de mes | Agrupar solo por horario |
| `modules/tablero/test/tablero.test.ts`, hora de un mes pasado | Volver a leer la hora del horario |
| `modules/tablero/test/tablero.test.ts`, clase movida de día una sola semana | Agrupar solo por horario y estilo, o dejar de ordenar las filas por día |
| `modules/tablero/test/tablero.test.ts`, dos estilos del mismo día y dos clases únicas | Ordenar la consulta por fecha descendente, o agrupar las clases únicas por su estilo, día u hora. Sacar el `orderBy` no lo rompe: con estos datos Postgres ya devuelve las filas por fecha (revisión de la tarea 4) |
| `features/liquidaciones/test/estadisticas.test.tsx`, dos filas del mismo horario | Volver a usar el id del horario como clave de React |
| `features/liquidaciones/test/csv.test.ts`, celdas con fórmulas | Sacar el apóstrofo |
| `features/liquidaciones/test/csv.test.ts`, monto negativo | Ponerle el apóstrofo también a los números |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar "/liquidaciones?periodo=:periodo" "/liquidaciones/:profesor" --rol admin`. La profesora de ejemplo se da de alta el día de la corrida: `/liquidaciones/:profesor` abre el mes anterior y muestra "Ese profesor no tiene datos en este mes.".
