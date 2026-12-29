# Diálogos que se cierran mientras guardan

**Estado:** lista  
**Depende de:** formularios-y-dialogos  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan, y ningún diálogo de la app se puede cerrar con un guardado en curso.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md), [docs/entorno/web.md](../entorno/web.md) y [formularios-y-dialogos.md](formularios-y-dialogos.md).

## Qué cambia

La feature 51 corrigió los diálogos de alumno, pack, horario y clase, y dejó estos afuera: Registrar pago, Anular pago, Nuevo profesor, Editar profesor, Nuevo usuario y Editar usuario. Si se cierran mientras guardan y se abre otro, la respuesta del primero cierra el segundo. En los pagos es peor: quien cierra cree que canceló, y el pago se registra igual.

- Con el guardado en curso no cierran el fondo ni "Cancelar", y "Cancelar" queda deshabilitado. `Dialogo` no tiene cruz. Desde la feature 57 se cierra con Escape, salvo mientras guarda.
- El foco no sale de un `Dialogo` abierto (tarea 2).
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
| En cada uno de los seis diálogos, con la respuesta demorada, Escape, el fondo y "Cancelar" no lo cierran, y al llegar la respuesta se cierra | Volver a pasar `alCerrar` directo |
| En Registrar pago, un error deja el diálogo abierto y se puede cerrar con el fondo y con "Cancelar"; al reabrirlo no se ve el error | Compartir la mutación entre aperturas, o trabar el cierre después de un error |
| El pie de Profesores con uno y con dos profesores | Un plural fijo |

## Tarea 1: los seis diálogos y el pie

- [x] Tests en rojo por el motivo correcto.
- [x] Registrar pago y Anular pago.
- [x] Nuevo y Editar profesor, y el pie.
- [x] Nuevo y Editar usuario.
- [x] Buscar cualquier otro `Dialogo` con un guardado que se pueda cerrar, y corregirlo o anotarlo acá.

Corrección del plan (2026-12-28): la primera versión pedía que la cruz y Escape no cerraran los seis diálogos. `Dialogo` no tiene cruz ni escucha Escape. La cruz y Escape son de `Ventana`, la ficha del alumno, donde se abren Registrar pago y Anular pago. Los tests prueban Escape, el fondo y "Cancelar", y en los dos diálogos de pagos que la ficha sigue abierta.

Revisión de los demás `Dialogo` (2026-12-28): no queda otro con un guardado que se pueda cerrar. "Nuevo alumno", "Editar alumno", los de Packs, Horarios y `EditarClase` ya usaban `salvoMientrasGuarda`, y "¿Quién da la clase?" no guarda. Cerrar liquidación quedó con `salvoMientrasGuarda`.

## Tarea 2: el foco no sale del diálogo

Salió de la revisión de la tarea 1, y es anterior a ella. `Dialogo` no encerraba el foco: mientras guardaba se llegaba con Tab a la cruz de la ficha del alumno, o al "Editar" de otra fila. En Usuarios, eso reutilizaba el formulario del primero con el id del segundo.

- `Dialogo` pone un tope antes y otro después de su contenido, y cada uno manda el foco al otro extremo. No intercepta Tab, así que el orden interno de un campo `time` sigue siendo del navegador.
- Al abrir, el foco va al diálogo, salvo que un campo tenga `autoFocus`. Al cerrar, vuelve al elemento que lo abrió si sigue en la página y nadie movió el foco antes.
- Si el control con el foco se deshabilita o desaparece, el foco pasa al diálogo.
- Los diálogos de edición llevan `key` con el id. En Usuarios, Packs y Horarios, además, cada diálogo solo puede cerrarse a sí mismo: `mutateAsync` resuelve aunque el formulario ya no esté, y con `key` sola la respuesta del primero cerraba el segundo.

- [x] Tests en rojo por el motivo correcto.
- [x] El foco queda adentro de `Dialogo`.
- [x] `key` en los diálogos de edición y cierre del propio diálogo.
- [x] Probar en Chromium, con la API simulada: Registrar pago en la ficha, Editar usuario y Nueva clase. "Nueva clase" usa `type="time"`, no `SelectorDeHora`. Hoy ningún `Dialogo` usa `SelectorDeHora` ni `BuscadorDeOpciones`, y un test los cubre adentro de uno.

| Test | Qué cambio lo rompería |
|---|---|
| `dialogo-foco.test.tsx`, al abrir | No llevar el foco al diálogo, o pisar el `autoFocus` |
| `dialogo-foco.test.tsx`, Tab y Shift+Tab | Sacar uno de los dos topes |
| `dialogo-foco.test.tsx`, sin nada habilitado | Dejar el foco en un botón deshabilitado, o que el clic en el fondo lo mande al `body` |
| `dialogo-foco.test.tsx`, al cerrar | No guardar quién abrió, o guardarlo después del `autoFocus` |
| `dialogo-foco.test.tsx`, adentro de una ventana | Que el foco llegue a la cruz de la `Ventana` |
| `dialogo-foco.test.tsx`, lista de horas y buscador | Interceptar el foco o el mouse de las listas |
| `pagos.test.tsx`, Tab en la ficha | Lo mismo que el anterior de la ventana, en la app |
| En Usuarios, Packs y Horarios, abrir otra fila con un guardado en curso | Quitar la `key` o volver a cerrar con `setEditando(null)` |
| `pagos.test.tsx`, anular otro pago | Quitar la `key` de Anular pago |

## Verificación

- [x] `pnpm --filter @studio/web test` y `pnpm typecheck` pasan.
