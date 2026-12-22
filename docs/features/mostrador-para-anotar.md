# Mostrador para anotar en la clase

> **Para agentes:** un subagente por tarea y una revisión después de cada una (pedido del estudio, 2026-11-11). El revisor lee los controles con `git show origin/main:REVIEW.md`. Los pasos usan checkbox (`- [ ]`). Leé primero [CLAUDE.md](../../CLAUDE.md), [el índice](index.md), `docs/entorno/web.md`, `docs/entorno/tests-api.md` y `docs/entorno/e2e.md`.

**Estado:** lista  
**Depende de:** frontend-agenda, estado-del-pack-en-alumnos  
**Listo cuando:** `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan. En `/clases/:id`, recepción busca un alumno y ve su estado antes de tocarlo. Un alumno con clases se anota en un clic. Uno sin clases se cobra y se anota desde el panel, sin ningún cartel de error.

**Objetivo:** que anotar a un alumno que compra en el momento sea un paso previsto, no un error que hay que resolver.

**Arquitectura:** la pantalla de la clase pasa a dos columnas: la tabla de asistencias a la izquierda y un panel "Anotar en {estilo}" a la derecha. El panel tiene el buscador, el estado del pack de cada resultado y la ficha del alumno elegido, con el cobro si hace falta. La API suma a la respuesta de `POST /api/clases/:id/asistencias` si cobró y cuánto.

**Prototipo:** rama `prototipo/cobro-al-anotar` (commit `0966d2e`), variante F: el mostrador de la variante E con el estado de la variante B en la búsqueda. El estudio la eligió el 2026-12-10. Se mira, no se copia: está escrito sin tests y anotar y cobrar son simulados.

## Qué pidió el estudio (2026-12-10)

- El cartel rojo "X no tiene clases disponibles para el 2026-12-10" molesta. Además, después de cobrar sigue en pantalla.
- Ver el estado del pack de cada alumno en la búsqueda, antes de tocarlo (variante B).
- La distribución del mostrador: tabla a la izquierda y panel a la derecha con la ficha del alumno (variante E).

## Por qué aparece el cartel hoy

`AnotarAlumno` intenta anotar, la API responde `SIN_CLASES_DISPONIBLES` y se abre el formulario ámbar de cobro. Al terminar el cobro, `alTerminar` cierra el formulario pero no limpia el error del primer intento. `errorComun` (`AnotarAlumno.tsx`) vuelve a ser `true` y muestra el mensaje viejo en rojo. Pasa lo mismo con "Cancelar". `AnotarAlumno.tsx` se borra en la tarea 3 y un test de la tabla cubre que no vuelva a pasar.

## Pantalla

`/clases/:id`. El encabezado, la suplencia y "Cancelar clase" no cambian.

**Distribución:**
- En pantallas `lg`: dos columnas, `lg:grid-cols-[minmax(0,1fr)_24rem]`. La tabla va a la izquierda y el panel a la derecha, fijo arriba al hacer scroll (`lg:sticky lg:top-0`).
- En pantallas angostas el panel va arriba de la tabla. Por eso el panel va primero en el DOM y en `lg` se ubica con `lg:col-start-2 lg:row-start-1`. Así el buscador también es lo primero al recorrer con Tab.
- Una clase cancelada no tiene panel y la tabla ocupa todo el ancho.

**Tabla de asistencias:**
- El encabezado sigue siendo "Asistencias" (`h2`). La cantidad va al lado, fuera del `h2`, en `text-apagado`.
- Cada fila lleva el `Avatar` antes de "Apellido, Nombre". El resto no cambia: Pack y "Quitar".

**Panel** (`<aside>` con `aria-labelledby` a su `h2` "Anotar en {estilo}"):
- Buscador `type="search"`, `aria-label="Buscar alumno para anotar"`, texto de ayuda "Buscar alumno". Busca desde 2 letras, con dados de baja, y muestra hasta 5 resultados, como hoy.
- Sin resultados: "No hay coincidencias."
- Después de anotar, el buscador queda vacío y con foco, para seguir con el próximo de la fila.

**Resultado de la búsqueda** (tarea 4), uno por `<li>`:
- Un botón con el `Avatar`, el nombre "Apellido, Nombre" y, debajo del nombre, el estado del pack en texto chico. El nombre accesible sale de la línea del nombre (`aria-labelledby`) y el estado es la descripción (`aria-describedby`), así el nombre accesible sigue siendo "García, Martina".
- A la derecha, una sola de estas tres cosas:
  - si ya está en la clase: `Insignia` verde "En la clase", y el botón del nombre deshabilitado;
  - si tiene clases: botón principal "Anotar", con `aria-label="Anotar a Martina García"`, que anota en un clic sin abrir la ficha;
  - si no tiene clases: botón secundario con el ícono `pesos` y "Cobrar", con `aria-label="Cobrar a Martina García"`, que abre la ficha con el cobro.
- Tocar el nombre abre la ficha en los dos casos.

**Estado del pack** (`estadoParaAnotar.ts`, sale de `AlumnoEnListado`):

| `estadoPack` | Tiene clases | Texto en la búsqueda | Color | Texto en la ficha de cobro |
|---|---|---|---|---|
| `vigente`, `por_vencer` | sí, si `pagoActual.clasesRestantes > 0` | "Pack x8 · quedan 3" ("queda 1" si es una) | `text-apagado` | no se muestra |
| `sin_clases` | no | "Sin clases" | `text-amber-300` | "Usó las 8 clases de su Pack x8." |
| `vencido` | no | "Pack vencido" | `text-amber-300` | "Su Pack x8 venció el 28/02/2026." |
| `sin_pack` | no | "Sin pack" | `text-amber-300` | "No compró ningún pack todavía." |

Con un pack de una sola clase, el texto de `sin_clases` en la ficha es "Usó su Clase suelta.", no "Usó las 1 clases de su Clase suelta." (tarea 3).

**Ficha del alumno** (tarea 3), reemplaza al buscador dentro del panel:
- `Avatar` grande, "Nombre Apellido" y un botón "Elegir otro alumno" que vuelve al buscador sin pedir nada a la API. El buscador conserva lo que se había escrito y muestra los mismos resultados, por si se eligió al alumno equivocado.
- Con clases: un recuadro con el nombre del pack, `ClasesRestantes` (de `features/alumnos/EstadoDelPack.tsx`) y "Vence el 31/03/2026". Debajo, un botón principal de ancho completo, "Anotar".
- Sin clases: `<form aria-label="Cobrar y anotar">` con:
  - un recuadro ámbar con el texto de la tabla de estados;
  - `fieldset` con la leyenda "Qué compra" y un radio por pack activo, con el nombre a la izquierda y el precio a la derecha; está elegida la clase suelta (`cantidadClases === 1`) o, si no hay, el primer pack;
  - `Campo` "Medio de pago" con un `Selector`, en efectivo por defecto;
  - botón principal de ancho completo "Cobrar $1.500 y anotar", con el precio del pack elegido;
  - si no hay packs activos: "No hay packs a la venta." y ningún botón.

**Mensajes del panel:**
- Al anotar, el panel vuelve al buscador con un recuadro verde (`role="status"`):
  - sin cobro: "Se anotó a Martina García con Pack x8.";
  - con cobro: "Se anotó a Martina García. Cobro: Pack x8, $9.600, Mercado Pago.";
  - se pidió cobrar y la API no cobró porque ya tenía clases para esa fecha: "Se anotó a Martina García con Pack x4. No se cobró: ya tenía clases para esa fecha."
- El pack del mensaje sale de `asistencia.pack` y el cobro, de `cobro` en la respuesta. Nunca de lo que se eligió en el formulario.
- El mensaje se va al escribir en el buscador.
- Si "Anotar" (en la lista o en la ficha) recibe `SIN_CLASES_DISPONIBLES`, la ficha se abre con el cobro y el texto "No tiene clases disponibles para el martes, 10 de marzo.", con la fecha de la clase (`formatearFechaLarga`). No se muestra ningún aviso rojo.
- Cualquier otro error (ya anotado, mes liquidado, clase cancelada) va en un `Aviso` dentro del panel. Se limpia (`reset()` de la mutación) al escribir en el buscador, al elegir otro alumno y al volver a intentar.

## API

`POST /api/clases/:id/asistencias` responde lo mismo que hoy más `cobro`. Tipos en `packages/shared/src/asistencias.ts`:

- `CobroEnElActo`: `{ monto: number; medio: MedioPago }`
- `AsistenciaRegistrada`: `Asistencia & { cobro: CobroEnElActo | null }`. Recepción la recibe sin `porcentajeBp` (`AsistenciaRegistradaParaRecepcion`)

`cobro` no es `null` solo cuando el service registró un pago en esa misma transacción. Si el alumno tiene un pago que sirve para la fecha de la clase, la API ignora `cobrar` (ya es así) y responde `cobro: null`. `GET /api/clases/:id/asistencias` no cambia.

## Decisiones

- **El estado de la búsqueda es el de hoy.** Sale del listado de alumnos (`estadoDelPack(pagos, hoy)`), y la API elige el pago con la fecha de la clase. Para la clase de hoy, que es el caso de recepción, coinciden. Para otro día pueden no coincidir, y por eso hay dos resguardos: "Anotar" con `SIN_CLASES_DISPONIBLES` abre el cobro, y el mensaje de cobro sale de `cobro` en la respuesta. No se agrega una fecha al listado de alumnos: cambia el módulo de alumnos y la regla de "por vencer" no tiene sentido para otro día.
- **`cobro` en la respuesta, en vez de deducirlo en la web.** Sin ese dato, la web anunciaría "Cobro: Clase suelta, $1.500" cuando la API usó un pack viejo, y recepción cobraría en efectivo un pago que no quedó registrado.
- **El texto de la API con la fecha `2026-12-10` ya no se muestra.** La web arma su texto con la fecha larga.
- **Anotar invalida también `['alumnos']`**, para que una búsqueda repetida muestre "quedan 2" y no el "quedan 3" de antes.
- **`ClasesRestantes` se reusa** de `features/alumnos/EstadoDelPack.tsx`. La web ya importa entre features (`agenda` usa `alumnos/api.ts`).
- **Sin foco automático al entrar.** En el teléfono abriría el teclado. El foco va al buscador después de anotar y al tocar "Elegir otro alumno".

## Tests

| Test | Tipo | Qué cambio lo rompe |
|---|---|---|
| Sin pago válido y con `cobrar`, la respuesta completa trae `cobro: { monto: 1500, medio: 'transferencia' }` | Integración (`asistencias.test.ts`, se amplía el test existente) | No informar el cobro, o informar el monto del pack equivocado |
| Sin pago válido y con `cobrar` del Pack x4, la respuesta completa trae `valorClase: 1300` y `cobro: { monto: 5200, medio: 'mercado_pago' }` | Integración (`asistencias.test.ts`) | Informar el valor de una clase en vez del monto del pack |
| Con un pago válido para la fecha y con `cobrar`, usa ese pago, no crea otro y responde `cobro: null` | Integración (`asistencias.test.ts`) | Cobrar dos veces, o anunciar un cobro que no pasó |
| Anotar sin `cobrar` responde `cobro: null` | Integración (se ajusta la respuesta completa del primer test) | Mandar `cobro` con datos de un pago viejo |
| El panel "Anotar en Hip-Hop" tiene el buscador, la tabla queda fuera del panel y el panel va antes que la tabla en el DOM | Web (`clase.test.tsx`) | Poner el panel debajo de la tabla en el teléfono, o sacar el buscador del panel |
| Una clase cancelada no tiene panel ni buscador | Web | Dejar anotar en una clase cancelada |
| La tabla muestra la cantidad de asistencias al lado del título, y el título sigue siendo "Asistencias" | Web | Meter el número dentro del `h2` y cambiar su nombre accesible |
| Elegir a un alumno con pack abre su ficha con el pack, "3 de 8" y "Vence el 31/03/2026"; "Anotar" manda `{ alumnoId: 10 }`, la fila aparece en la tabla, el panel muestra "Se anotó a Martina García con Pack x8." y el buscador queda vacío y con foco | Web | Mandar otro id, no recargar la tabla, o perder el foco |
| Elegir a un alumno sin pack abre el cobro con "No compró ningún pack todavía.", la clase suelta elegida y "Cobrar $1.500 y anotar"; elegir Pack x8 y Mercado Pago manda `{ alumnoId: 10, cobrar: { packId: 3, medio: 'mercado_pago' } }` y muestra "Se anotó a Martina García. Cobro: Pack x8, $9.600, Mercado Pago." | Web | Mandar el pack por defecto en vez del elegido |
| Sin un pack de una clase, el cobro elige el primer pack de la lista (Pack x4) y "Cobrar $5.200 y anotar" manda `{ alumnoId: 10, cobrar: { packId: 2, medio: 'efectivo' } }` | Web | Dejar el cobro sin pack elegido cuando no hay clase suelta, y sin botón para cobrar |
| Sin packs activos, el cobro muestra solo "No hay packs a la venta.", sin opciones ni botón para cobrar | Web | No explicar por qué no se puede cobrar, u ofrecer un botón para cobrar sin pack |
| Después de cobrar y anotar no queda ningún `role="alert"` en la pantalla | Web | Volver al bug del cartel: mostrar el error del primer intento después del cobro |
| Con `cobrar` y `cobro: null` en la respuesta, el mensaje dice "No se cobró: ya tenía clases para esa fecha." | Web | Anunciar un cobro que la API no hizo, o armar el mensaje con lo elegido en vez de la respuesta |
| "Anotar" en la ficha que recibe `SIN_CLASES_DISPONIBLES` abre el cobro con "No tiene clases disponibles para el martes, 10 de marzo." y sin aviso rojo | Web | Mostrar el error de la API en vez del cobro |
| Otro error de la API (ya anotado) se muestra en el panel, con la ficha abierta, y se va al tocar "Elegir otro alumno" | Web | Tragar el error, o dejarlo pegado como el cartel de hoy |
| "Elegir otro alumno" vuelve al buscador sin pedir nada a la API | Web | Anotar o cobrar al volver |
| La búsqueda incluye a los dados de baja (test existente, sin cambios) | Web | Que un alumno dado de baja no pueda comprar y volver |
| Cada estado da su texto y si tiene clases: vigente, por vencer con 1 clase ("queda 1"), sin clases, vencido y sin pack | Unitario (`estado-para-anotar.test.ts`) | Ofrecer "Anotar" a un alumno sin clases, o mostrar "quedan 1" |
| La ficha de cobro dice por qué no tiene clases: sin clases de un Pack x8, sin clases de una clase suelta ("Usó su Clase suelta."), vencido y sin pack | Unitario (`estado-para-anotar.test.ts`) | Explicar mal por qué hay que cobrar, o escribir "Usó las 1 clases" |
| Cada resultado muestra su estado como descripción del nombre (`toHaveAccessibleDescription`) | Web | Mostrar el estado sin que lo lea un lector de pantalla, o cambiar el nombre del botón |
| "Anotar a Martina García" en la lista anota en un clic, sin abrir la ficha | Web | Obligar a pasar por la ficha a quien tiene pack |
| "Cobrar a Martina García" abre la ficha con el cobro y no llama a la API | Web | Anotar sin cobrar a quien no tiene clases |
| Un alumno que ya está en la clase muestra "En la clase", sin botón de acción y con el nombre deshabilitado | Web | Ofrecer anotar dos veces al mismo alumno |
| "Anotar" en la lista que recibe `SIN_CLASES_DISPONIBLES` abre la ficha con el cobro | Web | Perder el resguardo para clases de otro día |
| Otro error de "Anotar" en la lista (ya anotado) se muestra en el panel y se va al escribir en el buscador | Web | Dejar el error pegado debajo del buscador |
| Después de anotar, buscar lo mismo vuelve a pedir `/api/alumnos` y muestra "quedan 2" | Web | No invalidar `['alumnos']` y mostrar clases que ya no tiene |
| El e2e anota a Martina con "Anotar a Martina García" y cobra la clase suelta a Joaquín desde su ficha | E2E (`flujo-principal.spec.ts`) | Romper el camino real con la API |
| El e2e de recepción anota a Camila con "Anotar a Camila Romero" | E2E (`recepcion.spec.ts`) | Romper el camino de recepción |

## Review Focus

1. Una clase de otro día con un alumno cuyo estado de hoy no coincide con el de esa fecha: los dos resguardos (tests de `SIN_CLASES_DISPONIBLES` y de `cobro: null`).
2. El bug del cartel: ningún `role="alert"` después de cobrar.
3. Que el mensaje de cobro salga de la respuesta y no del formulario.
4. Clase cancelada sin panel.
5. El panel arriba de la tabla en pantallas angostas (orden en el DOM).

---

### Tarea 1: La respuesta de anotar dice si cobró

**Archivos:**
- Modificar: `packages/shared/src/asistencias.ts`: `CobroEnElActo` y `AsistenciaRegistrada`.
- Modificar: `apps/api/src/modules/asistencias/asistencias.service.ts`: `registrarAsistencia(...)` devuelve `Promise<AsistenciaRegistrada>`. Guarda `{ monto: pago.monto, medio: datos.cobrar.medio }` cuando llama a `registrarPagoEn`, y `null` si no.
- Modificar: `apps/api/src/modules/asistencias/asistencias.routes.ts` si hace falta por el tipo.
- Test: `apps/api/src/modules/asistencias/test/asistencias.test.ts`.

**Interfaces:**
- Produce: `AsistenciaRegistrada` y `CobroEnElActo` exportados desde `@studio/shared`.

- [x] **Paso 1:** escribir los tres tests de la API de la tabla.
- [x] **Paso 2:** correr `pnpm --filter @studio/api exec vitest run src/modules/asistencias` y verificar que fallan porque falta `cobro`.
- [x] **Paso 3:** implementar.
- [x] **Paso 4:** correr los tests y verificar que pasan. Correr `pnpm typecheck`.
- [x] **Paso 5:** commit `feat(asistencias): la respuesta de anotar dice si cobró en el acto`.

### Tarea 2: La pantalla de la clase en dos columnas

**Archivos:**
- Modificar: `apps/web/src/features/agenda/ClasePage.tsx`: la grilla de dos columnas, el `<aside>` "Anotar en {estilo}" con el `AnotarAlumno` de hoy adentro (se reemplaza en la tarea 3), sin panel si la clase está cancelada, y la tabla con avatar y cantidad.
- Test: `apps/web/src/features/agenda/test/clase.test.tsx`.

- [x] **Paso 1:** escribir los tests del panel, de la clase cancelada y de la cantidad.
- [x] **Paso 2:** correr `pnpm --filter @studio/web exec vitest run src/features/agenda` y verificar que fallan porque no hay panel. El de la clase cancelada pasa desde antes, porque `ClasePage` ya ocultaba el buscador en una clase cancelada: queda como resguardo de la distribución nueva. Busca el panel por su nombre, porque el menú lateral de `Layout` también es un `<aside>`.
- [x] **Paso 3:** implementar.
- [x] **Paso 4:** correr los tests y verificar que pasan. Cerrar con el skill `verify`: `pnpm mirar /clases/:clase` muestra las dos columnas.
- [x] **Paso 5:** commit `feat(clases): la asistencia de una clase en dos columnas`.

### Tarea 3: Ficha del alumno y cobro en el panel

**Archivos:**
- Crear: `apps/web/src/features/agenda/estadoParaAnotar.ts`: `tieneClases(alumno: AlumnoEnListado): boolean`, `textoDelEstado(alumno: AlumnoEnListado): string` y `detalleSinClases(alumno: AlumnoEnListado): string`, con los textos de la tabla de estados.
- Crear: `apps/web/src/features/agenda/MostradorDeAsistencia.tsx`: `MostradorDeAsistencia({ clase }: { clase: Clase })`, con el `<aside>`, el buscador, los resultados (por ahora solo el botón con el nombre), la ficha y los mensajes.
- Crear: `apps/web/src/features/agenda/FichaParaAnotar.tsx`: la ficha con pack y el formulario de cobro.
- Modificar: `apps/web/src/features/agenda/api.ts`: `useRegistrarAsistencia` devuelve `AsistenciaRegistrada` y `useRecargarClase` invalida también `['alumnos']`.
- Modificar: `apps/web/src/features/agenda/ClasePage.tsx`: usa `MostradorDeAsistencia`.
- Borrar: `apps/web/src/features/agenda/AnotarAlumno.tsx`.
- Modificar: `e2e/flujo-principal.spec.ts` y `e2e/recepcion.spec.ts`: elegir al alumno, después "Anotar" o el cobro en la ficha.
- Test: `apps/web/src/features/agenda/test/clase.test.tsx` (los tests "anotar a un alumno buscado" y "sin clases disponibles ofrece cobrar" se reescriben con el flujo nuevo); crear `apps/web/src/features/agenda/test/estado-para-anotar.test.ts`.

**Interfaces:**
- Consume: `AsistenciaRegistrada` (tarea 1), el `<aside>` de la tarea 2.
- Produce: `tieneClases` y `textoDelEstado`, que usa la tarea 4.

**Cambios al plan en esta tarea (2026-12-10):**
- La fila "Otro error de la API (ya anotado) se muestra en el panel y se va al escribir en el buscador" pasó a "se va al tocar 'Elegir otro alumno'". En esta tarea la ficha reemplaza al buscador: el error solo puede salir de la ficha, y para volver al buscador hay que tocar "Elegir otro alumno", que ya limpia el error. Un error a la vista con el buscador en pantalla recién aparece con el "Anotar" directo de la tarea 4, y para eso va la fila nueva "Otro error de 'Anotar' en la lista". `MostradorDeAsistencia` ya limpia el error al escribir. Igual, en el paso 2 de la tarea 4 ese test va a fallar, porque todavía no existe "Anotar a Martina García"; lo que ya funciona es la limpieza del error (corregido en la revisión de la tarea 3).
- "Armar el mensaje con lo elegido en vez de la respuesta" pasó de la fila del cobro con Pack x8 a la de `cobro: null`. En la primera, lo elegido y la respuesta coinciden (Pack x8, $9.600, Mercado Pago) y el test no distingue de dónde sale el mensaje. En la de `cobro: null` se elige la clase suelta y la respuesta trae Pack x4 sin cobro, así que un mensaje armado con el formulario falla.
- Fila nueva para `detalleSinClases`, con el caso de la clase suelta. La prueba en Chromium con los datos de ejemplo mostró "Usó las 1 clases de su Clase suelta." para Joaquín Pérez.
- "Elegir otro alumno" conserva lo escrito en el buscador (nota en "Ficha del alumno").
- `MostradorDeAsistencia` tiene la firma del plan. La ficha es `FichaParaAnotar({ alumno, fechaSinClases, pendiente, alVolver, alAnotar, alCobrar })`: `fechaSinClases` es la fecha de la clase cuando la API respondió `SIN_CLASES_DISPONIBLES`, y con ella la ficha muestra el cobro con "No tiene clases disponibles para el {fecha larga}.".

- [x] **Paso 1:** escribir el test unitario de estados y los tests web de la ficha, el cobro, los mensajes, los errores y "Elegir otro alumno". Ajustar los dos e2e.
- [x] **Paso 2:** correrlos y verificar que fallan.
- [x] **Paso 3:** implementar.
- [x] **Paso 4:** correr los tests web, `pnpm typecheck` y `pnpm e2e`, y verificar que pasan. Cerrar con el skill `verify`.
- [x] **Paso 5:** commit `feat(clases): ficha del alumno y cobro en el panel para anotar`.

### Tarea 4: Estado del pack y acción directa en la búsqueda

**Archivos:**
- Modificar: `apps/web/src/features/agenda/MostradorDeAsistencia.tsx`: cada resultado con su estado, "En la clase", "Anotar" directo y "Cobrar".
- Modificar: `e2e/flujo-principal.spec.ts` y `e2e/recepcion.spec.ts`: "Anotar a Martina García", "Cobrar a Joaquín Pérez" y "Anotar a Camila Romero".
- Test: `apps/web/src/features/agenda/test/clase.test.tsx`.

**Interfaces:**
- Consume: `tieneClases` y `textoDelEstado` (tarea 3).

**Notas de esta tarea (2026-12-10):**
- El test de "quedan 2" cuenta los pedidos a `/api/alumnos` con `q=mart` justo después de anotar. Filtra por `q` porque el buscador espera 250 ms con timers reales, y una pausa entre dos teclas manda un pedido con `q=ma`. Tienen que ser 2, el de la búsqueda y el de la invalidación, que llega mientras la búsqueda sigue activa. Mirar solo el texto final no alcanza: sin la invalidación, la búsqueda repetida igual pide de nuevo (el `staleTime` es 0) y termina mostrando "quedan 2". Con la invalidación quitada, el test falla con `expected 1 to be 2`. Al final del test los pedidos son 3: la búsqueda repetida pide otra vez porque el dato ya está viejo.
- El botón del nombre incluye el avatar y las dos líneas, así se puede tocar todo el bloque. El nombre accesible sale de `aria-labelledby` (la línea del nombre) y la descripción de `aria-describedby` (la del estado).
- Mientras se anota, los botones de la lista quedan deshabilitados, igual que los de la ficha.
- Los dos e2e verifican también el estado de cada resultado con `toHaveAccessibleDescription` ("Pack x4 · quedan 4", "Sin pack"), con los datos que crea cada spec.

- [x] **Paso 1:** escribir los tests web de la tarea 4 de la tabla y ajustar los e2e.
- [x] **Paso 2:** correrlos y verificar que fallan.
- [x] **Paso 3:** implementar.
- [x] **Paso 4:** correr los tests web, `pnpm typecheck` y `pnpm e2e`, y verificar que pasan. Cerrar con el skill `verify`.
- [x] **Paso 5:** commit `feat(clases): estado del pack y anotar en un clic desde la búsqueda`.

## Antes de empezar

- El trabajo va en el worktree `.claude/worktrees/mostrador`, rama `feature/mostrador-para-anotar`. La carpeta principal la usa otra sesión.
- El worktree nuevo necesita `pnpm install` y una copia de `.env.example` en `apps/api/.env` (`docs/entorno/windows.md`).
- Los tests de la API necesitan Docker Desktop prendido.

## Verificación final

- [x] `pnpm test` y `pnpm typecheck` pasan: hooks 27, shared 34, API 261, web 285. La primera corrida del cierre falló en un test de la grilla ajeno a esta feature, por la carga de la máquina; está anotado en `docs/entorno/web.md`. La segunda pasó entera.
- [x] `pnpm e2e` pasa: 3.
- [x] Skill `verify` con `pnpm mirar /clases/:clase`, y en Chromium (`docs/entorno/e2e.md`) con los datos de ejemplo: la ficha con cobro de Tomás Díaz (sin pack), quitar a Martina García de la tabla y volver a anotarla con "Anotar", y la pantalla angosta con el panel arriba.
- [x] Bitácora del índice y nota en `docs/entorno/web.md` si apareció alguna trampa nueva.
