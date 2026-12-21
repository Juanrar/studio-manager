# Agenda y mostrador

**Estado:** en curso  
**Depende de:** verificacion-de-agentes  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; el mostrador no ofrece anotar sobre resultados viejos; los errores de carga se ven; las clases únicas no ofrecen suplencia; la agenda sin fecha muestra el día que dice.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice). Cada tarea arregla un error que un test de reproducción, o la lectura del código en W4, confirmó. El código entre paréntesis (W5, W8, W7, W4) es el de esa revisión.

## Para qué

La agenda es la pantalla que recepción usa todo el día. Un clic rápido en el mostrador puede anotar al alumno equivocado, algunas fallas de carga no se ven, y una clase única ofrece una suplencia que el estudio no usa.

## Qué se decidió

- En las clases únicas no hay suplencia (estudio, 2026-12-15). Si el profesor de una clase única no viene, la clase se cancela. La agenda no ofrece "Registrar suplencia…" en una clase única, y la API responde 403 si recepción le cambia el profesor. El admin sigue corrigiendo el profesor de una clase única desde la grilla.

## Tareas

### Tarea 1: el mostrador ofrece "Anotar" sobre la búsqueda anterior (W5)

Hoy `apps/web/src/features/agenda/MostradorDeAsistencia.tsx:37-39` usa `keepPreviousData`. Mientras se escribe "sofi" sobre los resultados de "mart", la lista sigue mostrando a Martín con "Anotar" habilitado. Un clic rápido anota a Martín, le descuenta una clase y se la suma a la liquidación del profesor. La ventana va desde la segunda letra hasta que llega la respuesta nueva: 250 ms de demora más lo que tarda el pedido. Además, al borrar por debajo de 2 letras y volver a escribir, la consulta vuelve a pedir el texto viejo.

Después del arreglo, mientras la lista no corresponde a lo escrito, no hay ningún botón "Anotar" habilitado.

Lo mismo vale para "Cobrar" y para el nombre, que abre la ficha: mientras la lista no corresponde a lo escrito, el panel no muestra la lista. Los tests lo miran con todos los botones del panel, con Martín con pack ("Anotar") y Marta sin pack ("Cobrar") en los resultados de "mart". La consulta se habilita solo cuando el texto demorado es igual a lo escrito, y la lista se muestra solo si no es la de la búsqueda anterior (`isPlaceholderData`). `useAlumnos` sigue con `keepPreviousData`, porque el listado de alumnos lo usa para no parpadear al paginar.

- [x] Test: apenas se escribe "sofi" sobre los resultados de "mart", no hay botón para anotar a Martín.
- [x] Test: pasada la demora, mientras viaja el pedido de "sofi", tampoco.
- [x] Test: cuando llega la respuesta de "sofi", Sofía tiene "Anotar".
- [x] Test: al borrar "mart" y escribir "sofi", la búsqueda no vuelve a pedir "mart". Este paso no estaba en el plan; se sumó porque el texto de arriba cuenta el error y ningún test lo cubría.

El test de la respuesta de "sofi" pasa también con el código anterior: cuida que el arreglo no deje los botones deshabilitados para siempre.

### Tarea 2: errores de carga que no se muestran (W8)

Hoy hay tres cargas que fallan sin aviso:

- Si falla `GET /api/clases/:id/asistencias` (`ClasePage.tsx:45-57`), queda solo el título "Asistencias". El mostrador comparte esa consulta y ofrece "Anotar" a Martina aunque ya esté en la clase. La API frena el duplicado, pero si se eligió cobrar, el cobro se revierte con el error.
- Si falla la búsqueda del mostrador, no aparece nada, ni siquiera "No hay coincidencias.".
- Si fallan los packs en "Registrar pago" (`apps/web/src/features/pagos/PagosDelAlumno.tsx:105`), el selector queda en "Elegí un pack" sin aviso. `FichaParaAnotar.tsx:121` sí muestra el error de esa misma consulta.

Los avisos usan `Aviso` de `components/ui`, como las demás cargas que fallan. Con la lista de asistencias caída, el buscador del mostrador queda deshabilitado y el mostrador muestra resultados solo con la lista cargada (`asistencias.isSuccess`): una recarga que falla deja los datos viejos con estado de error, y con esos datos el mostrador no sabe quién está en la clase.

- [x] Test: con la lista de asistencias caída, la pantalla lo avisa y el mostrador no ofrece "Anotar". Son dos tests: uno con la lista caída al abrir la clase y otro con la lista que falla al recargarse después de "Quitar". El segundo no estaba en el plan; se sumó porque el `disabled` del buscador no saca los resultados que ya estaban en pantalla.
- [x] Test: con la búsqueda caída, el mostrador lo avisa.
- [x] Test: con los packs caídos, "Registrar pago" lo avisa. El test va en `features/alumnos/test/ficha.test.tsx`, donde están los demás tests de "Registrar pago": `features/pagos/` no tiene carpeta de tests.
- [x] Test: mientras se espera la respuesta, el estado de la búsqueda dice "Buscando…", y "No hay coincidencias." si llega vacía. Este paso salió de la revisión de la Tarea 1: mientras la lista no corresponde a lo escrito el panel quedaba solo con el buscador, sin señal, y un lector de pantalla no se enteraba de los resultados.
- [x] Test: con la lista de asistencias que falla al recargarse, el estado de la búsqueda queda vacío y no dice "Buscando…" para siempre junto al aviso de error. Sale de la revisión de la Tarea 2: ningún test cuidaba que el estado mirara también el error de las asistencias.
- [x] Test: con resultados, el estado de la búsqueda dice cuántos se muestran: "1 alumno encontrado." o "5 alumnos encontrados.". Sale de la revisión de la Tarea 2: al pasar de "Buscando…" a vacío, un lector de pantalla no anunciaba nada. Cuenta los que se muestran, hasta 5, y no los que trae la página de la API (hasta 20), para que el número coincida con la lista que se recorre.

El estado de la búsqueda es un solo `<p role="status">`, que reemplaza el `<li>` de "No hay coincidencias.". Con resultados dice cuántos se muestran. Con un error queda vacío; el error va en su propio `Aviso` (`role="alert"`). Se monta desde la segunda letra y no antes, porque el aviso de anotado también es `role="status"` y los tests y el e2e lo buscan con `getByRole('status')` en el panel. Los dos nunca están a la vez: el aviso de anotado aparece con el buscador vacío y se va al escribir. Vacío lleva `empty:absolute` para no sumar el espacio del `gap` entre el buscador y la lista.

Con la lista de asistencias caída, la ficha de un alumno ya abierta en el mostrador queda como está, porque la ficha no lee las asistencias: solo se abre desde un resultado, y los resultados se muestran con las asistencias cargadas. Si el alumno ya estaba en la clase, la API rechaza el duplicado y revierte el cobro y la asistencia en la misma transacción.

### Tarea 3: suplencia en una clase única (W7)

Hoy el menú de la clase (`apps/web/src/features/agenda/EditarClase.tsx:166-168`) ofrece "Registrar suplencia…" también en una clase única, y la confirmación dice "Las otras semanas siguen con Lucía Fernández", aunque no hay otras semanas. Después de confirmar no queda registro del profesor original. `PATCH /api/clases/:id` deja que recepción cambie el profesor de cualquier clase.

- [x] Test: en una clase única, el menú ofrece solo "Cancelar clase…".
- [x] Test: recepción recibe 403 al cambiar el profesor de una clase única, y el admin recibe 200.

El 403 sale del service, porque solo con la clase bloqueada se sabe si es única: `actualizarClase` recibe el rol. Cubre también un PATCH que manda `profesorId` junto con `estado`: no cambia nada. "Volver a {titular}" no aparece en una clase única, que no tiene titular, y el asistente no tiene herramienta para cambiar el profesor de una clase. Recepción sigue cancelando una clase única: el test de la web y el de la API lo miran. El menú de una clase única queda sin separador, porque no hay nada arriba de "Cancelar clase…".

### Tarea 4: la agenda sin fecha puede mostrar el día anterior (W4)

Hoy la agenda sin `fecha` (`AgendaPage.tsx:23-28`) guarda los datos bajo la clave del día de la PC, pero pide sin `desde`, y la API responde con el día de su propio reloj (`apps/api/src/app.ts:44`). Si el reloj de la PC va adelantado y el tic de `useAhora` (cada 60 s) cae entre la medianoche de la PC y la del servidor, la clave de hoy recibe el día anterior. "Hoy" no lo arregla, porque deja la misma dirección. Con `refetchOnWindowFocus: false`, nada lo refresca hasta la medianoche siguiente. El test "sin fecha, al pasar la medianoche…" (`agenda.test.tsx:111-124`) arma este caso, pero no mira lo que se muestra.

Después del arreglo, la agenda pide siempre el día que muestra.

- [x] Test: al pasar la medianoche sin `fecha`, el pedido lleva `desde` y `hasta` con el día nuevo, y la barra muestra ese día.
- [x] Test: "Hoy" pide el día de hoy con `desde` y `hasta`, y la barra muestra ese día. Este paso no estaba en el plan; se sumó porque el texto de arriba dice que "Hoy" no lo arreglaba y ningún test lo miraba.

`AgendaPage` calcula el día una sola vez: la `fecha` de la dirección si es válida, y si no, hoy según `useAhora`. Ese valor va en el pedido (`desde` y `hasta`), en la clave de la caché (`['agenda', dia]`), en la barra, en las flechas y en la línea de ahora. La barra y los botones ya no esperan la respuesta: se ven también mientras carga y con un error. `/agenda` y `/agenda?fecha=<hoy>` comparten la caché.

El test del 2026-12-14 "sin fecha, al pasar la medianoche…" simula un servidor con el reloj atrasado: sin `desde` responde el día 10, y con `desde=2026-03-11` el día 11 vacío. Ahora mira el pedido y la barra antes y después del tic. Otros dos tests viejos esperaban un pedido sin parámetros y ahora esperan `?desde=…&hasta=…`: "sin fecha en la dirección…", que además fija el reloj el día 10 para que la respuesta sea la de hoy, y "con la fecha inválida…", con sus tres casos. En el de fecha inválida, la espera pasó del día de la barra a "No hay clases este día.", porque la barra ya está antes de la respuesta.

La revisión de esta tarea encontró que "La grilla de ese día todavía no está armada" comparaba el `desde` de la respuesta, y que `conAgendaVacia` (`apps/web/test/render.tsx`) respondía un día fijo aunque se le pidiera otro. Tres tests del asistente, que usan el reloj real, pasaban solo por esa diferencia. Ahora la comparación usa el día de la pantalla y el ayudante devuelve el `desde` y el `hasta` del pedido, como la API. Esos tres tests ("al cambiar de pantalla" en `asistente.test.tsx`) fijan ahora el reloj en el 2026-03-10, porque con el reloj real la agenda pedía un día fuera del horizonte del ayudante.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `features/agenda/test/clase.test.tsx`, "sofi" sobre "mart" | Volver a habilitar "Anotar" sobre la lista anterior |
| `features/agenda/test/clase.test.tsx`, pedido de "sofi" en viaje | Habilitar "Anotar" cuando vence la demora y no cuando llega la respuesta |
| `features/agenda/test/clase.test.tsx`, respuesta de "sofi" | Dejar los botones deshabilitados para siempre |
| `features/agenda/test/clase.test.tsx`, borrar "mart" y escribir "sofi" | Habilitar la consulta con el texto demorado aunque ya no sea el escrito, que vuelve a pedir "mart" |
| `features/agenda/test/clase.test.tsx`, asistencias caídas al abrir | No mostrar el error, o dejar el buscador habilitado |
| `features/agenda/test/clase.test.tsx`, asistencias caídas al recargar | Mostrar los resultados con la lista de asistencias en error, que vuelve a ofrecer "Anotar", o dejar "Buscando…" en el estado de la búsqueda junto al aviso de error |
| `features/agenda/test/clase.test.tsx`, búsqueda caída | No mostrar el error de la búsqueda, o dejar "Buscando…" con el error a la vista |
| `features/agenda/test/clase.test.tsx`, "Buscando…" hasta la respuesta de "sofi" | Sacar la región de estado, no decir que se está buscando mientras la lista no corresponde a lo escrito, o no decir "1 alumno encontrado." cuando llega |
| `features/agenda/test/clase.test.tsx`, más de 5 resultados | Mostrar más de 5 resultados, dejar vacío el estado de la búsqueda con resultados, o contar los que llegaron y no los que se muestran |
| `features/agenda/test/clase.test.tsx`, búsqueda sin resultados | Volver a poner "No hay coincidencias." fuera de la región de estado |
| `features/alumnos/test/ficha.test.tsx`, packs caídos | No mostrar el error de los packs |
| `features/agenda/test/clase.test.tsx`, menú de una clase única | Volver a ofrecer "Registrar suplencia…" en una clase única, o esconder también "Cancelar clase…" |
| `modules/clases/test/clases.test.ts`, profesor de una clase única | Dejar que recepción cambie el profesor de una clase única |
| `modules/clases/test/clases.test.ts`, el admin le cambia el profesor a una clase única | Negarle al admin el cambio de profesor de una clase única |
| `modules/clases/test/clases.test.ts`, recepción cancela una clase única | Negarle a recepción cualquier PATCH de una clase única |
| `features/agenda/test/agenda.test.tsx`, medianoche sin fecha | Volver a pedir sin `desde`, o guardar la respuesta bajo una clave sin el día. La barra muestra el día pedido; mostrar el `desde` de la respuesta no rompe el test, porque la API devuelve el mismo día que se le pidió (revisión de la tarea 4) |
| `features/agenda/test/agenda.test.tsx`, "Hoy" | Que "Hoy" vuelva a pedir sin `desde` y muestre el día que responde la API |
| `features/agenda/test/agenda.test.tsx`, sin fecha en la dirección | Pedir hoy sin `desde` y `hasta` |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar /agenda "/clases/:clase" "/alumnos/:alumno"`.
