# Fechas y períodos inválidos

**Estado:** en curso  
**Depende de:** verificacion-de-agentes  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; un período o una fecha con un año fuera de rango responde 400 en la API y cuenta como ausente en la dirección de una pantalla; ninguno termina el proceso de la API ni reemplaza la app por la pantalla de error de React Router.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice). Cada tarea arregla un error que un test de reproducción confirmó. El código entre paréntesis (C18, L1, G6, W3) es el de esa revisión.

## Para qué

Un año raro en un período o en una fecha rompe la app entera. El peor caso: al tipear el año en el selector de mes de Liquidaciones, Chrome y Edge mandan `0002-11`, `0020-11` y `0202-11` antes del valor final. `GET /api/tablero?periodo=0020-11` termina el proceso de la API. Ese proceso también sirve la web, así que el estudio se queda sin sistema hasta que alguien lo reinicie.

## Qué se decidió

- Las fechas y los períodos que entran por la API o por la dirección de una pantalla tienen años de 1900 a 2200. Es el rango que ya recorren los tests de propiedades de `fechas.ts`.
- El rango se controla en la entrada (`fechaDiaSchema`, `periodoSchema` y la lectura de la dirección), no en las cuentas con días. `sumarDias`, `sumarMeses` y `lunesDe` siguen funcionando un poco afuera del rango. Por ejemplo, el mes anterior a `1900-01` es `1899-12` y se tiene que poder calcular.
- Una fecha o un período inválido en la dirección cuenta como ausente, y la pantalla muestra su valor por defecto. Es lo que ya hace la grilla con `2026-02-30`.
- Las rutas tienen un `errorElement`. Un error de render que se escape muestra un aviso dentro del layout, con el menú, en lugar de la pantalla "Unexpected Application Error!".

## Qué no se hace

- Un manejador global de `unhandledRejection` en `server.ts`. Taparía errores en lugar de arreglarlos.
- Mostrar en el aviso "Datos inválidos" qué campo falló. `mensajeDeError` no muestra los `detalles`, y cambiarlo es otro trabajo.

## Tareas

### Tarea 1: un período con año de 0000 a 0099 termina el proceso de la API (C18)

Hoy `periodoSchema` (`packages/shared/src/liquidaciones.ts:5-7`) acepta los años 0000 a 0099, y `fechaDiaSchema` (`packages/shared/src/comun.ts:25`) acepta `0100-01-01`. Con esos valores, liquidaciones, ingresos y la ficha del tablero responden 500.

El resumen del tablero es peor. `tableroDelMes` (`apps/api/src/modules/tablero/tablero.service.ts:100-106`) arranca `datosDelMes(periodo, hoy)`, que falla. Después, mientras se arma el arreglo de `Promise.all`, `mesAnteriorDe(periodo)` lanza de forma sincrónica. Nadie maneja el rechazo de la primera promesa y Node 22 termina el proceso.

- [x] Test: `periodoSchema` rechaza `0000-01`, `0099-12`, `1899-12` y `2201-01`, y acepta `1900-01` y `2200-12`.
- [x] Test: `fechaDiaSchema` rechaza `0100-01-01`, `1899-12-31` y `2201-01-01`, y acepta `1900-01-01` y `2200-12-31`.
- [x] Test: `GET /api/tablero?periodo=0099-12` responde 400 con `periodo` entre los campos.
- [x] Test: `GET /api/tablero?periodo=1900-01` responde 200. Su mes anterior, `1899-12`, se calcula sin lanzar.
- [x] Test: `GET /api/liquidaciones?periodo=0100-01` y `GET /api/pagos/ingresos?periodo=0100-01` responden 400.
- [x] Test: llamado directo con `0099-12`, `tableroDelMes` rechaza y no deja un rechazo sin manejar. Si queda uno, Vitest marca la corrida como fallida.

Notas de la ejecución (2026-12-15):

- El test de `GET /api/pagos/ingresos?periodo=0100-01` quedó en `liquidaciones.test.ts` y no en `pagos.test.ts`, porque los tests de ingresos ya viven en ese archivo.
- Antes del arreglo, `0100-01` respondía 200 con un mes vacío, no 500. El 500 y la caída del proceso eran de los años 0000 a 0099, donde `Date.UTC` convierte el año en 1900 a 1999 y `esFechaDia` rechaza la fecha.
- El rango vive en `comun.ts`: `tieneFormatoConAnioFueraDeRango` y `MENSAJE_DE_ANIO_FUERA_DE_RANGO`, que usan `fechaDiaSchema` y `periodoSchema`. Solo mira el año de un valor que ya tiene el formato del esquema, para que un formato inválido no sume el mensaje del rango. En `fechaDiaSchema`, una fecha con el año fuera de rango no da además "La fecha no existe": `0050-01-01` da un solo mensaje. La revisión de la tarea encontró los mensajes repetidos y se arreglaron en un commit aparte. Los demás esquemas de fechas de `packages/shared` (`clases.ts`, `horarios.ts`, `pagos.ts`, `profesores.ts`) usan `fechaDiaSchema`, así que heredan el rango.

### Tarea 2: un período mal formado en la dirección tira la app (L1)

Hoy `LiquidacionesPage.tsx:43` lee `periodo` de la dirección sin validarlo, y `formatearPeriodo` (`apps/web/src/lib/formato.ts:99-105`) lanza `RangeError: Invalid time value` con `?periodo=2026` o `?periodo=`. `rutas.tsx` no tiene `errorElement`, así que React Router reemplaza toda la app, menú incluido, por "Unexpected Application Error!".

En Firefox de escritorio, `type="month"` es un campo de texto, y editar el mes pasa por valores como `2026`. Otros valores muestran un mes que nadie eligió: con `2026-13` el título dice "enero de 2026". Además, cada tecla del selector suma una entrada al historial.

Después del arreglo, un `periodo` que no pasa `periodoSchema` cuenta como ausente, y cada solapa muestra el mes que muestra hoy sin `periodo`. El selector pasa a la dirección solo los valores que pasan el esquema, con `replace`.

- [x] Test: con `?periodo=2026`, `?periodo=`, `?periodo=2026-13` y `?periodo=0020-11`, Liquidaciones muestra el mes por defecto y el menú sigue a la vista.
- [x] Test: los valores intermedios del selector (`0002-11`, `0020-11` y `0202-11`) no cambian la dirección ni piden el tablero. `2025-11` cambia la dirección sin sumar una entrada al historial.
- [x] Test: una pantalla que lanza al renderizar muestra el aviso de error dentro del layout, con el menú.

Notas de la ejecución (2026-12-15):

- El plan decía solo filtrar el valor del selector antes de pasarlo a la dirección. Con eso, el campo controlado por `periodo` vuelve al mes anterior después de cada valor intermedio: React repone el `value` cuando el estado no cambia, y en Chrome eso borra el año a medio tipear. El test lo mostró con el campo en `2026-03` después de `0002-11`. Por eso el selector es `SelectorDeMes` (en `LiquidacionesPage.tsx`): guarda lo que se escribe, pasa a la dirección solo lo que pasa `periodoSchema` y vuelve a tomar el período cuando la dirección cambia por otro lado, por ejemplo con el botón atrás. Al salir del campo también vuelve al período de la pantalla: sin eso, un año a medio escribir o el campo vacío quedaban a la vista después de cambiar de solapa o de tocar el menú sin que cambiara el mes. Lo encontró la revisión de la tarea y se arregló en un commit aparte.
- El `errorElement` está en una ruta sin `path` que envuelve a todas las pantallas, hija de la ruta de `RequiereSesion`. Así el aviso se dibuja en el `Outlet` del layout y el menú queda a la vista. Un error del propio layout o de `RequiereSesion` sigue cayendo en la pantalla por defecto de React Router. El aviso es `ErrorDePantalla` (`components/ErrorDePantalla.tsx`): `Pagina` con el título "No se pudo mostrar esta pantalla" y un `Aviso` de error. Elegir otra pantalla en el menú lo saca.
- `FichaLiquidacionPage` pasa `periodo` sin validar, pero solo redirige a Liquidaciones, que ahora lo valida.

### Tarea 3: un año 0100 o 9999 en la grilla tira la app (G6)

Hoy `GrillaPage.tsx:135-136` filtra `?fecha=` con `esFechaDia`, que acepta `0100-01-01` y `9999-12-31`. Después `periodoDe` (`GrillaPage.tsx:54`) calcula la semana o el mes, arma `0099-12-28` o `10000-01-01`, y esas fechas lanzan "Fecha inválida" durante el render.

Después del arreglo, la grilla lee `?fecha=` con `fechaDiaSchema`, y una fecha fuera de rango cae en hoy, igual que `2026-02-30`.

- [x] Test: `/grilla?fecha=0100-01-01`, `/grilla?vista=mes&fecha=0100-01-15`, `/grilla?fecha=9999-12-31` y `/grilla?vista=mes&fecha=9999-12-31` muestran el período de hoy y piden sus clases.

Notas de la ejecución (2026-12-15):

- `fechaValida` lee `?fecha=` con `fechaDiaSchema.safeParse`, igual que `periodoValido` en Liquidaciones. Las dos viven en `apps/web/src/lib/direccion.ts` y devuelven `undefined` cuando el valor no pasa el esquema. La grilla no lee otras fechas de la dirección ni del estado de navegación.
- Al cambiar de vista, la grilla copiaba `?fecha=` tal cual a la dirección nueva, también una fecha inválida que la pantalla no mostraba. Ahora copia solo una fecha que pasa `fechaValida`. Lo encontró la revisión de la tarea y se arregló en un commit aparte.
- Una fecha válida cerca del borde arma un período que sale del rango: `/grilla?fecha=2200-12-31` pide la semana del `2200-12-29` al `2201-01-04`, y la API responde 400 a `hasta`. La pantalla muestra el aviso "Datos inválidos" con el menú, las flechas y "Volver a esta semana", sin tirar la app. Pasa lo mismo con `/grilla?vista=mes&fecha=2200-12-01`. En ese caso la flecha siguiente sigue activa, porque `ultimoPeriodo` sale de las clases que no llegaron, y lleva a `?fecha=2201-01-05`, que cae en hoy. La flecha anterior desde `1900-01-01` hace lo mismo hacia 1899. No se arregló: solo se llega escribiendo la dirección a mano, y con datos de la API la flecha siguiente se apaga en el horizonte. Si hiciera falta, se acotan `periodo.desde` y `periodo.hasta` a `1900-01-01` y `2200-12-31` antes de pedir las clases.

### Tarea 4: una fecha inválida en la agenda deja la pantalla sin salida (W3)

Hoy `/agenda?fecha=2026-02-30` pide `GET /api/clases?desde=2026-02-30&hasta=2026-02-30`, recibe 400 y muestra "Datos inválidos" sin "Hoy" ni las flechas (`AgendaPage.tsx:23-27`). Pasa lo mismo con `?fecha=hola` y con `?fecha=0099-12-31`. Solo se sale con el enlace "Agenda" del menú, que en el teléfono está detrás de "Abrir menú".

Después del arreglo, una `fecha` que no pasa `fechaDiaSchema` cuenta como ausente y la agenda muestra hoy.

- [x] Test: `/agenda?fecha=2026-02-30`, `/agenda?fecha=hola` y `/agenda?fecha=0099-12-31` muestran hoy, con "Hoy" y las flechas, y no piden la fecha inválida.

Notas de la ejecución (2026-12-15):

- La agenda usa `fechaValida` de `lib/direccion.ts`, la misma que la grilla. Al principio quedó una copia en cada pantalla, una que devolvía `null` y otra `undefined`. La revisión de la tarea pidió unificarlas, y en el mismo commit `periodoValido` pasó de `LiquidacionesPage.tsx` a ese archivo.
- Desde una fecha válida en el borde, la flecha lleva fuera del rango: "Día siguiente" desde `/agenda?fecha=2200-12-31` deja `?fecha=2201-01-01`, y "Día anterior" desde `1900-01-01` deja `?fecha=1899-12-31`. La pantalla muestra hoy, con "Hoy" y las flechas, mientras la dirección muestra otra fecha. No se arregló, igual que en la grilla: solo se llega escribiendo la dirección a mano. Si hiciera falta, se deshabilita la flecha cuando el día siguiente o el anterior no pasa `fechaDiaSchema`.
- La agenda no copia `?fecha=` a otra dirección. Las flechas parten de `desde` de la respuesta de la API, "Hoy" borra el parámetro y el enlace "Agenda" de `/clases/:id` usa la fecha de la clase.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `packages/shared/src/test/fechas.test.ts`, rango de `periodoSchema` y `fechaDiaSchema` | Sacar el rango, o dejar entrar los años 0000 a 0099 |
| `packages/shared/src/test/fechas.test.ts`, un solo mensaje por error | Mirar el año de un valor sin el formato del esquema, o controlar que la fecha existe aunque el año esté fuera de rango |
| `modules/tablero/test/tablero.test.ts`, período `0099-12` | Volver a aceptar los años 0000 a 0099 en `periodoSchema` |
| `modules/tablero/test/tablero.test.ts`, período `1900-01` | Controlar el rango adentro de las cuentas con días, que rompería el mes anterior |
| `modules/tablero/test/tablero.test.ts`, `tableroDelMes` sin rechazos sueltos | Volver a calcular `mesAnteriorDe` adentro del arreglo de `Promise.all` |
| `modules/liquidaciones/test/liquidaciones.test.ts`, período `0100-01` en liquidaciones y en ingresos | Rechazar solo los años 0000 a 0099 |
| `features/liquidaciones/test/tablero.test.tsx`, `periodo` mal formado | Volver a pasar `periodo` sin validar a `formatearPeriodo` |
| `features/liquidaciones/test/tablero.test.tsx`, valores intermedios del selector | Pasar a la dirección cualquier valor no vacío, pasarlo sin `replace`, o controlar el campo solo con el período de la dirección, que borra el año a medio tipear |
| `features/liquidaciones/test/tablero.test.tsx`, salir del selector o cambiar de solapa con un año a medio escribir | Sacar el `onBlur` de `SelectorDeMes` |
| `features/liquidaciones/test/tablero.test.tsx`, la dirección cambia de mes sin pasar por el selector | Sacar de `SelectorDeMes` la comparación con el período mostrado |
| `apps/web/src/test/rutas.test.tsx`, error de render | Sacar el `errorElement`, o ponerlo en la ruta de `RequiereSesion`, que reemplaza el layout y saca el menú |
| `features/grilla/test/grilla-vistas.test.tsx`, años 0100 y 9999 | Volver a filtrar `?fecha=` solo con `esFechaDia` |
| `features/grilla/test/grilla-vistas.test.tsx`, cambiar de vista con un año fuera de rango | Volver a copiar `?fecha=` sin validar al cambiar de vista |
| `features/agenda/test/agenda.test.tsx`, fecha inválida | Volver a mandar a la API la fecha sin validar |
| `apps/web/src/lib/test/direccion.test.ts`, `fechaValida` y `periodoValido` | Validar la dirección con `esFechaDia` o con una expresión regular en lugar de los esquemas de `shared`, o devolver el valor crudo cuando no pasa |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar "/liquidaciones?periodo=2026" "/grilla?fecha=0100-01-01" "/agenda?fecha=2026-02-30" --rol admin`. Las tres capturas muestran la pantalla con el menú y el valor por defecto.
