# Diálogos que se cierran mientras guardan

**Estado:** en curso  
**Depende de:** formularios-y-dialogos  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan, y ningún diálogo de la app se puede cerrar con un guardado en curso.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md), [docs/entorno/web.md](../entorno/web.md) y [formularios-y-dialogos.md](formularios-y-dialogos.md).

## Qué cambia

La feature 51 corrigió los diálogos de alumno, pack, horario y clase, y dejó estos afuera: Registrar pago, Anular pago, Nuevo profesor, Editar profesor, Nuevo usuario y Editar usuario. Si se cierran mientras guardan y se abre otro, la respuesta del primero cierra el segundo. En los pagos es peor: quien cierra cree que canceló, y el pago se registra igual.

- Con el guardado en curso no cierran la cruz, Escape, el fondo ni "Cancelar", y "Cancelar" queda deshabilitado.
- Si el guardado falla, el diálogo sigue abierto con el error y se puede cerrar. Al abrirlo de nuevo, el error no está.
- Se usa el patrón que ya existe: cada diálogo es un componente con su propia mutación, que se desmonta al cerrar, y `salvoMientrasGuarda`.
- Cerrar liquidación ya no se cierra mientras guarda. Se cambia su función propia por `salvoMientrasGuarda` solo si queda igual.
- El pie de Profesores dice "1 profesor · 1 activo" cuando hay uno.

## Restricciones

- `AlumnosPage`, `FichaAlumnoPage`, `ResumenDelAlumno`, `MesAMes`, `Ventana` y `LoginPage` los cambian otras dos features a la vez. No se tocan.
- Los textos y la distribución no cambian, salvo el pie de Profesores.

## Quedó afuera

Un guardado que nunca vuelve deja el diálogo trabado. Pide un tiempo máximo en `lib/api.ts` para toda la app, y con un pago habría que comprobar si llegó a registrarse.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| En cada uno de los seis diálogos, con la respuesta demorada, Escape, la cruz y "Cancelar" no lo cierran, y al llegar la respuesta se cierra | Volver a pasar `alCerrar` directo |
| En Registrar pago, un error deja el diálogo abierto y se puede cerrar; al reabrirlo no se ve el error | Compartir la mutación entre aperturas, o trabar el cierre después de un error |
| El pie de Profesores con uno y con dos profesores | Un plural fijo |

## Tarea 1: los seis diálogos y el pie

- [x] Tests en rojo por el motivo correcto.
- [x] Registrar pago y Anular pago.
- [x] Nuevo y Editar profesor, y el pie.
- [x] Nuevo y Editar usuario.
- [x] Buscar cualquier otro `Dialogo` con un guardado que se pueda cerrar, y corregirlo o anotarlo acá.

Corrección del plan (2026-12-28): `Dialogo` no tiene cruz ni escucha Escape. La cruz y Escape son de `Ventana`, la ficha del alumno, donde se abren Registrar pago y Anular pago. Los tests prueban Escape, el fondo y "Cancelar", y en los dos diálogos de pagos que la ficha sigue abierta.

Revisión de los demás `Dialogo` (2026-12-28): no queda otro con un guardado que se pueda cerrar. "Nuevo alumno", "Editar alumno", los de Packs, Horarios y `EditarClase` ya usaban `salvoMientrasGuarda`, y "¿Quién da la clase?" no guarda. Cerrar liquidación quedó con `salvoMientrasGuarda`.

Queda abierto: la cruz de la ficha del alumno se alcanza con Tab desde "Registrar pago" y "Anular pago", porque `Dialogo` no encierra el foco. Cerrar la ficha así, con un pago guardándose, lo registra igual. El arreglo va en `Ventana` o en `Dialogo`, fuera de esta feature. Sale de leer el código, sin test.

## Verificación

- [x] `pnpm --filter @studio/web test` y `pnpm typecheck` pasan.
