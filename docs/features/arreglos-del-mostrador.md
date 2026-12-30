# Arreglos del mostrador y de acciones sin aviso

**Estado:** en curso  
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

## Decisiones

- **Homónimos:** dos alumnos son homónimos si coinciden nombre y apellido sin mirar tildes ni mayúsculas. Se busca entre todos los que trajo la API, no solo los 5 que se muestran. Se muestra "DNI 30111222" o el teléfono. Sin ninguno de los dos, "Sin DNI ni teléfono". El dato se ve en el resultado y en la ficha donde se cobra.
- **Alta en el mostrador:** pide nombre, apellido y teléfono, con el mismo `crearAlumnoSchema`; el teléfono es opcional. La primera palabra de lo buscado va a nombre y el resto a apellido. Si lo buscado son números, va a DNI, que entonces también se muestra. Aparece solo cuando la búsqueda terminó y no trajo a nadie. Después de crear se pasa a la ficha del cobro de ese alumno.
- **"Deshacer" vuelve a anotar** con `POST /api/clases/:id/asistencias`. La API elige el pago que vence primero, igual que al anotar a mano: si el alumno tiene más de un pack puede no ser el mismo de antes. No se agregó una forma de elegir el pago. Si la API lo rechaza, se ve el error.
- **El aviso con "Deshacer" ya existe** en la grilla (`AvisoDeCambio`). Pasa a `components/ui` para que lo usen las dos pantallas, y la grilla no cambia.
- **El vencimiento lo cambia solo el administrador**, igual que en la API. No se ofrece en un pago anulado.
- **La baja de un horario se confirma en Horarios y en la ficha del profesor.** Reactivar no se confirma, porque no borra nada. En la grilla queda igual: ya son dos pasos y tiene "Deshacer".
- **Colores:** el estudio tiene 13 estilos cargados y la paleta del avatar tiene 10 colores, así que la cuenta sobre el nombre siempre iba a repetir. `colorDeEstilo` tiene un color fijo por estilo conocido, sin mirar tildes, mayúsculas, espacios ni guiones: "HIP HOP" y "Hip-Hop" son el mismo. Un estilo que no está en la lista usa la cuenta de siempre y puede coincidir con otro. Los avatares no cambian.

## Quedó afuera

- Elegir el color de un estilo desde la app. Pide una tabla de estilos.
- Confirmar "Dejar de vender" un pack: se revierte con un clic y no borra nada.
- Detectar que se está creando un alumno que ya existe con otro nombre.

## Tests

Cada tarea completa su parte de esta tabla.

| Test | Tipo | Qué cambio lo rompe |
|---|---|---|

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

- [ ] `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan.
- [ ] Capturas de cada fila de "Qué cambia", en 1280 y en 390 px.
- [ ] `docs/mapa-de-pantallas.md` y `docs/arquitectura frontend.md` dicen lo que se ve.
