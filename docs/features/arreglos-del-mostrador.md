# Arreglos del mostrador y de acciones sin aviso

**Estado:** lista  
**Depende de:** diseno-en-todas-las-vistas  
**Listo cuando:** `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan, y cada fila de "Qué cambia" se ve en la app.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [web.md](../entorno/web.md). La API no cambia en ninguna tarea.

Sale de la revisión de diseño del 2026-12-30, pedida por el estudio. El estudio aprobó los ocho cambios.

## Qué cambia

| Hoy | Cambio |
|---|---|
| El mostrador muestra 5 resultados y dice "5 alumnos encontrados." aunque haya 7 | Dice "5 de 7 alumnos. Seguí escribiendo para achicar la lista." |
| Dos alumnos con el mismo nombre se ven iguales en el mostrador | Cada uno muestra su DNI o, si no tiene, su teléfono |
| Buscar a alguien que no existe dice "No hay coincidencias." y nada más | Un botón "Crear a Zulema" abre el alta ahí mismo y sigue en el cobro |
| "Quitar" una asistencia no avisa | Un aviso "Se quitó a Ana Acosta." con "Deshacer" |
| La API deja cambiar el vencimiento de un pago y la web no | El administrador tiene "Cambiar vencimiento" en Pagos |
| "Dar de baja" un horario se ejecuta con un clic | Un diálogo dice qué pasa y pide confirmar |
| "Cerrar liquidación" está activo en un mes que no terminó, y la API lo rechaza siempre | Está deshabilitado y dice desde qué día se puede |
| Dos estilos pueden tener el mismo color | Los 13 estilos del estudio tienen un color propio |
| En el menú, Horarios y Usuarios son los únicos íconos grises | Horarios es rosa y Usuarios, dorado |

## Decisiones

- **Homónimos:** dos alumnos son homónimos si coinciden nombre y apellido sin mirar tildes ni mayúsculas. Se busca entre todos los que trajo la API, no solo los 5 que se muestran. Se muestra "DNI 30111222" o el teléfono. Sin ninguno de los dos, "Sin DNI ni teléfono". El dato se ve en el resultado y en la ficha donde se cobra.
- **Alta en el mostrador:** pide nombre, apellido y teléfono, con el mismo `crearAlumnoSchema`; el teléfono es opcional. La primera palabra de lo buscado va a nombre y el resto a apellido. Si lo buscado son números, va a DNI, que entonces también se muestra. Aparece solo cuando la búsqueda terminó y no trajo a nadie. Después de crear se pasa a la ficha del cobro de ese alumno.
- **No crear dos veces a la misma persona:** "Paz, Ana", los espacios de más y el DNI con puntos se arreglan antes de buscar, porque la API no los encuentra y el mostrador ofrecía crear a alguien que ya estaba. Si en el alta se corrige el nombre, el buscador queda con el corregido.
- **"Deshacer" vuelve a anotar** con `POST /api/clases/:id/asistencias`. La API elige el pago que vence primero, igual que al anotar a mano: si el alumno tiene más de un pack puede no ser el mismo de antes. No se agregó una forma de elegir el pago. Si la API lo rechaza, se ve el error.
- **El aviso con "Deshacer" ya existe** en la grilla (`AvisoDeCambio`). Pasa a `components/ui` para que lo usen las dos pantallas, y la grilla no cambia.
- **El vencimiento lo cambia solo el administrador**, igual que en la API. No se ofrece en un pago anulado.
- **La baja de un horario se confirma en Horarios y en la ficha del profesor.** Reactivar no se confirma, porque no borra nada. En la grilla queda igual: ya son dos pasos y tiene "Deshacer".
- **Colores:** el estudio tiene 13 estilos cargados y la paleta del avatar tiene 10 colores, así que la cuenta sobre el nombre siempre iba a repetir. `colorDeEstilo` tiene un color fijo por estilo conocido, sin mirar tildes, mayúsculas, espacios ni guiones: "HIP HOP" y "Hip-Hop" son el mismo. Un estilo que no está en la lista usa la cuenta de siempre y puede coincidir con otro. Los avatares no cambian.

- **Los colores del menú** los pidió el estudio al ver el informe (2026-12-30). Salen de `index.css`, no se repiten con los otros siete y el ícono blanco tiene un contraste de 3:1 o más. No llevan test: es un color en una variable.

## Quedó afuera

- Elegir el color de un estilo desde la app. Pide una tabla de estilos.
- Confirmar "Dejar de vender" un pack: se revierte con un clic y no borra nada.
- Mostrar el DNI o teléfono de un alumno recién creado que resulta homónimo de otro: quien atiende acaba de cargarlo.
- Devolver el foco a la lista cuando se confirma una baja y la fila desaparece. Ya pasaba antes.
- Detectar que se está creando un alumno que ya existe con otro nombre.

## Tests

| Test | Tipo | Qué cambio lo rompe |
|---|---|---|
| `colorDeEstilo`: un color distinto y fijo para cada uno de los 13 estilos (2 tests) | Unitario | Repetir un color, cambiarlo o sacar un estilo de la lista |
| `colorDeEstilo`: no distingue tildes, mayúsculas, espacios ni guiones | Unitario | Buscar el estilo sin normalizar |
| `colorDeEstilo`: a un estilo que no conoce le da el color de su nombre | Unitario | Cambiar el respaldo |
| `coloresEnLasPantallas`: la agenda, la semana y el mes usan el color del estilo | Web | Volver a `colorDeNombre` en una de las tres pantallas |
| `loBuscado`: espacios de más, "Apellido, Nombre" y DNI con puntos | Unitario | Buscar el texto tal cual, que no encuentra al alumno y ofrece crearlo de nuevo |
| `datoDeHomonimo` | Unitario | Comparar con tildes o mayúsculas, cambiar la prioridad DNI, teléfono, "Sin DNI ni teléfono", o mostrar el dato a quien no tiene homónimo |
| `clase`: "5 de 6 alumnos", y el conteo usa el total de la API | Web | Contar los que se muestran en vez del total |
| `clase`: homónimos en los resultados y en la ficha del cobro | Web | Sacar el dato del texto, de la descripción o del nombre del botón, o buscar homónimos solo entre los 5 visibles |
| `clase`: "Crear a Zulema" abre el alta y sigue en el cobro | Web | No llenar el nombre, no pasar al cobro con el alumno creado o perder el foco |
| `clase`: la primera palabra va a nombre; los números, con o sin puntos, van a DNI | Web | Partir mal lo buscado o no mandar el DNI |
| `clase`: sin apellido no crea nada; un error de la API se ve en el alta | Web | Sacar la validación o tragarse el error |
| `clase`: "Cancelar" vuelve al buscador, y mientras guarda no se puede crear dos veces | Web | Perder el texto o el foco, o dejar los botones habilitados |
| `clase`: si se corrigió el nombre, el buscador queda con el corregido | Web | Volver con lo buscado, que ofrece crear al mismo alumno otra vez |
| `clase`: mientras se busca no se ofrece crear | Web | Mostrar el botón antes de que llegue la respuesta |
| `clase`: dice a quién se quitó, y "Deshacer" lo vuelve a anotar una sola vez | Web | Quitar sin aviso, anotar con otro cuerpo o dejar el aviso después de deshacer |
| `clase`: con dos quitadas, cada "Deshacer" anota a quien dice su aviso | Web | Tener un solo aviso, o que "Deshacer" use el último quitado |
| `clase`: si el alumno vuelve por otro lado, su aviso se va | Web | Dejar un "Deshacer" que la API rechaza, o dos avisos del mismo alumno |
| `clase`: al deshacer, el foco pasa al título | Web | Dejar el foco en `body` cuando el botón desaparece |
| `clase`: un error al quitar o al deshacer se ve | Web | Tragarse el error, o avisar que se quitó sin que haya salido bien |
| `clase`: el aviso no pasa a otra clase | Web | Sacar la `key` de `ListaDeAsistencias` |
| `pagos`: el administrador cambia el vencimiento desde un diálogo con la fecha actual | Web | Cambiar el pedido, no cargar la fecha, habilitar "Guardar" sin cambios o no recargar |
| `pagos`: recepción no lo ve, y un pago anulado no lo tiene | Web | Ofrecer el botón sin mirar el rol o el estado |
| `pagos`: el rechazo de la API se ve en el diálogo; un año fuera de rango no se manda | Web | Cerrar con error, o quitar la validación con `extenderVencimientoSchema` |
| `pagos`: mientras guarda no se cierra, y el de otro pago arranca con su fecha | Web | Quitar `salvoMientrasGuarda` o la `key` del diálogo |
| `horarios` y `ficha-profesor`: "Dar de baja" dice qué pasa, y "Cancelar" no manda nada | Web | Volver a la baja con un clic o no devolver el foco |
| `horarios` y `ficha-profesor`: confirmar manda `activo: false` y saca la clase | Web | No mandar el PATCH o no cerrar al terminar |
| `horarios`: el sábado y el domingo van en plural | Web | Escribir "los sábado" |
| `horarios`: mientras guarda no se cierra, y un rechazo se ve en el diálogo | Web | Confirmar dos veces o cerrar ante un 422 |
| `horarios`: "Reactivar" es un clic; su error se ve arriba y se va al abrir una baja | Web | Pedir confirmación al reactivar, o dejar un error viejo a la vista |
| `liquidar`: en un mes sin terminar el cierre está deshabilitado y dice la fecha (3 casos) | Web | Habilitar el botón, calcular mal la fecha o usar UTC |
| `liquidar`: desde el día 1 del mes siguiente se puede cerrar | Web | Comparar mal en el límite |

Tests que ya estaban y cambiaron:

- "más de 5 resultados" esperaba "5 alumnos encontrados." con 6. Ese era el error.
- "si Dar de baja falla, el aviso aparece arriba de la tabla" ahora prueba "Reactivar". El error de la baja sale en el diálogo y tiene su test.
- La baja en la ficha del profesor suma el paso de confirmar.

## Tarea 1: el mostrador

**Archivos:** en `apps/web/src/features/agenda/`, `MostradorDeAsistencia.tsx`, `FichaParaAnotar.tsx`, `estadoParaAnotar.ts` y un componente nuevo para el alta. Tests: `test/clase.test.tsx` y `test/estado-para-anotar.test.ts`.

- [x] Tests en rojo por el motivo correcto.
- [x] El conteo usa el total de la API.
- [x] Los homónimos muestran su DNI o teléfono en el resultado y en la ficha.
- [x] El alta en el mostrador, que sigue en el cobro. Mientras guarda no se puede volver ni guardar dos veces.
- [x] `pnpm --filter @studio/web test agenda` y `pnpm typecheck` pasan.

## Tarea 2: deshacer al quitar una asistencia

**Archivos:** `features/agenda/ClasePage.tsx`, `features/agenda/api.ts`; `AvisoDeCambio.tsx` y su test pasan a `components/ui/`; `features/grilla/GrillaPage.tsx` solo cambia el import.

- [x] Tests en rojo por el motivo correcto.
- [x] El aviso aparece al quitar y "Deshacer" vuelve a anotar.
- [x] Un error al deshacer se ve.
- [x] `pnpm --filter @studio/web test agenda grilla aviso` y `pnpm typecheck` pasan.

## Tarea 3: cambiar el vencimiento de un pago

**Archivos:** `features/pagos/PagosDelAlumno.tsx`, `features/pagos/api.ts`. Test: `features/pagos/test/pagos.test.tsx`.

- [x] Tests en rojo por el motivo correcto.
- [x] "Cambiar vencimiento" abre un diálogo con la fecha actual y la guarda con `PATCH /api/pagos/:id/vencimiento`.
- [x] Recepción no lo ve, y un pago anulado no lo tiene.
- [x] `pnpm --filter @studio/web test pagos ficha` y `pnpm typecheck` pasan.

## Tarea 4: confirmar la baja de un horario y no ofrecer un cierre que falla

**Archivos:** `features/horarios/HorariosPage.tsx` y un componente nuevo en esa carpeta, `features/profesores/FilaDeHorario.tsx`, `features/liquidaciones/Liquidar.tsx`. Tests: los de esas carpetas.

- [x] Tests en rojo por el motivo correcto.
- [x] La baja se confirma en las dos pantallas con el mismo diálogo.
- [x] "Cerrar liquidación" deshabilitado, con el día desde el que se puede.
- [x] `pnpm --filter @studio/web test horarios profesor liquid` y `pnpm typecheck` pasan.

## Tarea 5: un color por estilo

**Archivos:** `apps/web/src/lib/colorDeEstilo.ts` y su test; `features/agenda/AgendaPage.tsx`, `features/grilla/VistaDeSemana.tsx` y `features/grilla/VistaDelMes.tsx` cambian la función que llaman.

- [x] Tests en rojo por el motivo correcto.
- [x] Los 13 estilos del estudio (Bachata, Clásico, Contemporáneo, Dancehall, Folklore, Heels, Hip-Hop, Jazz, Reggaetón, Salsa, Stretching, Tango y Urbano) tienen colores distintos.
- [x] `pnpm --filter @studio/web test color agenda grilla` y `pnpm typecheck` pasan.

## Verificación final

- [x] `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan.
- [x] Capturas de cada fila de "Qué cambia", en 1280 y en 390 px.
- [x] `docs/mapa-de-pantallas.md` y `docs/arquitectura frontend.md` dicen lo que se ve.
