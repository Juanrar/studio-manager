# Panel de la agenda de hoy

**Estado:** lista  
**Depende de:** agenda-en-lista, diseno-en-todas-las-vistas  
**Listo cuando:** `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan, y `/agenda` muestra hoy la clase actual o la que sigue, la agenda del día y las compras de hoy.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md). Para la tarea 1, [tests-api.md](../entorno/tests-api.md) y [base-de-datos.md](../entorno/base-de-datos.md). Para la tarea 2, [web.md](../entorno/web.md) y [e2e.md](../entorno/e2e.md).

## Qué cambia

Recepción abre el sistema y ve qué clase hay ahora, qué falta del día y qué se vendió. El estudio eligió el diseño entre varios prototipos en la rama `prototipo/inicio-de-recepcion` (commit `fe9c7c2`, no se mergea). El elegido es la variante `A`, de fondo blanco: `git show prototipo/inicio-de-recepcion:apps/web/src/features/agenda/prototipo/VarianteA.tsx`. Es código descartable: sirve para copiar las medidas y los textos, no la estructura.

Cuando el día es hoy, `/agenda` muestra:

- **La clase destacada.** Es la primera clase no cancelada que está en curso o, si no hay, la primera que falta. Dice "En curso, quedan 40 min" o "Empieza en 1 h 10 min", el estilo con el nivel en minúscula ("Salsa intermedio") y "16:00 a 17:00, con Juan Lorenzo. 10 anotados.". Tiene dos enlaces: "Tomar asistencia" va a `/clases/:id` y "Registrar compra" va a `/alumnos`. Sin clases por delante dice "No quedan clases por hoy" y deja solo "Registrar compra". Si hoy no hubo ninguna clase dice "No hay clases hoy".
- **Agenda de hoy.** Una fila por clase con hora, nombre, profesor, anotados y estado (En curso, Próxima, Programada, Cancelada, Terminada). Cada fila es un enlace a `/clases/:id`. Las terminadas arrancan ocultas detrás de un botón "8 clases terminadas". "Ver la grilla" va a `/grilla`.
- **Compras de hoy.** Alumno, pack, monto y hora de cada compra, la más nueva arriba. El total lo ve solo el administrador.

Otro día sigue como hasta ahora: la lista agrupada por hora de la feature 31, sin clase destacada ni compras.

## Decisiones

- **El título es la fecha en los dos casos** ("Martes 10 de marzo") y sale la barra con la fecha. Si el título cambiara solo hoy, el encabezado saltaría al pasar de día.
- **Quedan "Día anterior", "Hoy" y "Día siguiente".** El prototipo no los tenía. Para un administrador, la agenda es el único camino a la asistencia de otro día: en la grilla se le abre el editor.
- **La línea "Ahora" sale del día de hoy.** La reemplazan la clase destacada y las etiquetas de estado. El desplazamiento automático hasta la línea también sale: las terminadas están ocultas.
- **La fila conserva "suplente"**, que la lista de la feature 31 ya mostraba.
- **El total de las compras es de administración**, igual que `GET /api/pagos/ingresos`. A recepción la API le manda `total: null`. No alcanza con ocultarlo en la web.
- **La pestaña se sigue llamando "Agenda".**
- Los colores salen de `index.css`. No hay violeta ni imagen de fondo.

## Restricciones

- Los minutos y las horas de las clases se comparan con `horaEnEstudio` y `hoyEnEstudio`. La hora actual sale solo de `useAhora`. `new Date(instante)` se usa para pasar a hora el instante de una compra.
- `dia` y `hora` del panel salen del mismo `useAhora()`, así la pantalla avanza sola cada minuto.
- Las compras se piden con su propia consulta: si falla, su panel muestra el error y el resto se sigue viendo.

## Quedó afuera

- Una imagen u otro contenido a la derecha de la clase destacada. El estudio descartó cuatro variantes (silueta, foto, anotados y reloj) en la rama `prototipo/clase-destacada` (commit `ce74b04`, no se mergea). Las visuales se ajustan cuando esté el logo.
- "Registrar compra" lleva al listado de alumnos y no abre una compra. El estudio lo señaló y falta decidir si se saca.
- Un día sin clases dice "No hay clases hoy" en la tarjeta y también en la lista.
- Las compras cargadas en otra computadora se ven al volver a entrar o recargar.
- Anotar alumnos sin salir de la agenda (variantes B y D del prototipo).
- Destacar más de una clase cuando hay varias a la misma hora. Todas aparecen "En curso" en la lista.
- Las compras cuando el reloj del servidor atrasa respecto del navegador. `GET /api/pagos/compras-de-hoy` usa el día del servidor, así que en los segundos después de la medianoche puede traer las de ayer, y quedan hasta la próxima carga.

## Tests

| Test | Tipo | Qué cambio lo rompe |
|---|---|---|
| Las compras de hoy salen de la más nueva a la más vieja, sin las anuladas ni las de otro día | Integración HTTP | Comparar el día en UTC, olvidar `anulado_en` u ordenar al revés |
| El administrador recibe el total y recepción recibe `total: null` | Integración HTTP | Mandar el total a todos |
| Sin sesión responde 401 | Integración HTTP | Sacar `requerirRol` |
| La clase destacada saltea la cancelada, prefiere la que está en curso y da `null` al final del día | Unitario | Mirar solo la hora de inicio, o no mirar el estado |
| Cuánto falta o cuánto queda, en minutos y en horas | Unitario | Restar horas como texto, escribir "0 h 40 min" o "quedan 1 h" |
| La situación de cada clase, con la que termina justo ahora | Unitario | Usar `<` en lugar de `<=` contra `horaFin` |
| El nombre de la clase, con nivel y sin nivel | Unitario | Escribir "null" cuando no hay nivel, o dejar el nivel en mayúscula |
| Hoy se ve la clase destacada con sus dos enlaces, las filas y las compras | Web | Sacar un dato o un enlace del panel |
| Un minuto después de que termina la clase, el panel destaca la siguiente sin recargar | Web | Calcular la hora una sola vez al montar |
| "2 clases terminadas" las muestra y las vuelve a ocultar | Web | Perder el botón o mostrar siempre todas |
| Al terminar el día dice "No quedan clases por hoy"; un día sin clases, "No hay clases hoy" | Web | Un solo texto para los dos casos |
| Sin compras lo dice y ofrece registrar una | Web | Dejar el panel vacío |
| Recepción no ve el total | Web | Sumar los montos en la web |
| Si las compras fallan, se ve su error y la agenda sigue | Web | Juntar las dos consultas en una |
| Otro día muestra la lista por hora, sin panel ni pedido de compras | Web | Pedir las compras sin mirar el día |
| Registrar o anular un pago actualiza las compras de hoy | Web | No invalidar `['pagos', 'compras-de-hoy']` |

---

### Tarea 1: las compras de hoy en la API

**Archivos:** `packages/shared/src/pagos.ts`; `pagos.repository.ts`, `pagos.service.ts` y `pagos.routes.ts` de `apps/api/src/modules/pagos/`. Test: `apps/api/src/modules/pagos/test/pagos.test.ts`.

**Interfaz:** `GET /api/pagos/compras-de-hoy`, para recepción y administración, devuelve `ComprasDeHoy`:

```ts
export type CompraDeHoy = {
  id: number;
  alumno: PersonaResumen;
  pack: string;
  monto: number;
  medio: MedioPago;
  fecha: string;
};

export type ComprasDeHoy = { total: number | null; items: CompraDeHoy[] };
```

`fecha` es el instante en ISO, como en `Pago`. "Hoy" es `app.hoy()`, y el día de cada pago se calcula en la zona del estudio, como en `ingresosPorMedio`. Un cobro hecho al anotar en una clase también es una compra. El service recibe el rol y decide si manda el total.

- [x] Tests de la tabla en rojo por el motivo correcto. Uno incluye un pago de las 23:30 de ayer y uno de las 00:10 de hoy en Buenos Aires, que en UTC caen el mismo día.
- [x] Tipos, repository, service y ruta.
- [x] `pnpm --filter @studio/api test pagos` y `pnpm typecheck` pasan.
- [x] Commit `feat(pagos): listar las compras de hoy`.

### Tarea 2: el panel en la agenda

**Archivos:** en `apps/web/src/features/agenda/`, crear `PanelDeHoy.tsx` y `momento.ts` (`claseDestacada`, `situacionDe`, `cuandoEs`, `nombreDeClase`); modificar `AgendaPage.tsx`. En `features/pagos/api.ts`, `useComprasDeHoy` y la invalidación. Tests: `agenda/test/momento.test.ts`, `agenda/test/panel-de-hoy.test.tsx`, `agenda/test/agenda.test.tsx` y los de pagos. `conAgendaVacia()` de `apps/web/test/render.tsx` también responde las compras.

- [x] Tests de `momento.ts` en rojo, y después la implementación.
- [x] Tests web de la tabla en rojo, y después `useComprasDeHoy`, `PanelDeHoy` y `AgendaPage`.
- [x] Ajustar los tests de la agenda que miraban la línea "Ahora", el desplazamiento o la barra con la fecha. Los que se borran o cambian quedan anotados abajo, con el motivo.
- [x] Buscar los textos que cambian en `e2e/*.spec.ts`.
- [x] Actualizar la fila de `/agenda` en `docs/mapa-de-pantallas.md` y lo que `docs/arquitectura frontend.md` diga de la agenda.
- [x] `pnpm --filter @studio/web test` y `pnpm typecheck` pasan.
- [x] Skill `verify` con `/agenda` como admin, como recepción y a 390 px.
- [x] Commit `feat(agenda): panel de hoy con la clase actual y las compras`.

**Tests que cambian de la feature 31**, en `agenda/test/agenda.test.tsx`:

| Test | Qué pasa | Motivo |
|---|---|---|
| "hoy, la línea va antes de la primera clase que no terminó" | Se borra | Hoy ya no hay línea "Ahora" |
| "sin fecha en la dirección, hoy muestra la línea igual que con fecha" | Se borra | No hay línea. El panel sin fecha lo prueba `panel-de-hoy.test.tsx` |
| "hoy a las %s" (10:00, 21:30 y 22:00) | Se borra | Miraba dónde caía la línea. La situación de cada clase la prueba `momento.test.ts` |
| "la línea avanza sola y la lista baja a ella una vez" | Se borra | No hay línea ni desplazamiento. El avance por minuto lo prueba `panel-de-hoy.test.tsx` |
| Al pasar la medianoche, "Hoy" y sin fecha en la dirección | Cambian | La fecha pasó de la barra al título, y hoy es el panel: un día sin clases dice "No hay clases hoy." |
| Fecha inválida | Cambia | Lo mismo: muestra hoy, con el título y el texto nuevos |

Los tests que muestran hoy responden además `GET /api/pagos/compras-de-hoy`.

**Otros tests que cambian:**

| Archivo | Qué pasa | Motivo |
|---|---|---|
| `src/test/rutas.test.tsx` | Espera la fecha en el título en lugar de "Agenda" | El título de la agenda es la fecha |
| `src/lib/test/coloresEnLasPantallas.test.tsx` (feature 59) | Mira la agenda de otro día en lugar de la de hoy | El panel de hoy no usa el color del estilo. La lista por hora sí |
| `asistente/test/asistente.test.tsx` | Espera "No hay clases hoy." | Es el texto de hoy sin clases |
| `e2e/flujo-principal.spec.ts`, `e2e/pagos.spec.ts`, `e2e/recepcion.spec.ts` | Después del login esperan "Agenda de hoy" | "Agenda" ya no es un encabezado |
| `e2e/flujo-principal.spec.ts`, al tomar asistencia | Espera "20:00" en lugar de "20:00a 21:30", y abre las terminadas si la clase ya pasó | La fila de hoy muestra solo la hora de inicio. La de fin se sigue controlando en la grilla, en el mismo recorrido |

### Correcciones de la revisión de la tarea 2

- [x] "En curso, queda 1 h" y "queda 1 min" en singular, con su test en rojo primero.
- [x] Filas que faltaban en las tablas de tests, y la restricción de la hora actual precisada.

## Verificación final

- [x] `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan.
- [x] Capturas de `/agenda` con los dos roles y a 390 px.
