# Editar la clase desde un menú

**Estado:** lista  
**Depende de:** mostrador-para-anotar  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; en `/clases/:id` no hay selector de profesor ni botón "Cancelar clase" en la pantalla, y un lápiz arriba a la derecha abre un menú con "Registrar suplencia…" y "Cancelar clase…", cada una con su confirmación.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Referencia:** la variante C del prototipo, en la rama `prototipo/editar-clase` (commit `b878558`, fuera de main). Se ve con `pnpm dev` en `/clases/:id?variant=C`. El estudio la eligió el 2026-12-10 entre cuatro variantes, con dos cambios: el lápiz en lugar de los tres puntos y un buscador de profesores.

## Para qué

Hoy el selector "Profesor que da la clase" y el botón "Registrar suplencia" están arriba de la tabla de asistencias. Cambiar el profesor por error es fácil, y el cambio mueve la liquidación de ese día a otro profesor. La pantalla de la clase es para tomar asistencia: lo que cambia la clase pasa a un menú, con un paso de confirmación que dice qué va a cambiar.

## Qué no se hace

- **Otras ediciones de la clase** (horario, estilo, nivel). El menú es el lugar para sumarlas después.
- **Reactivar una clase cancelada.** La API no lo ofrece hoy.
- **Cambios en la API.** `PATCH /api/clases/:id` ya acepta `profesorId` y `estado`, y ya rechaza cancelar una clase con asistencias y cambiar el profesor de un mes liquidado.
- **Las variantes A, B y D** del prototipo.

## Pantalla

### Barra de la clase

Después de la fecha y el horario, el profesor que da la clase: el ícono `profesores` y el nombre completo. Si es una suplencia (`profesor.id` distinto de `profesorTitular.id`), al lado va `<Insignia tono="ambar">suplente de {titular}</Insignia>`, por ejemplo "suplente de Lucía Fernández".

### Lápiz y menú

- En `acciones` de `Pagina`, un `BotonIcono` con `icono="lapiz"` y `etiqueta="Editar clase"`, con `aria-haspopup="menu"` y `aria-expanded`.
- Abre un menú (`role="menu"`) debajo del lápiz, alineado a la derecha, con `menuitem`:
  1. "Registrar suplencia…", ícono `profesores`.
  2. "Volver a {titular}", ícono `historial`. Solo si la clase es una suplencia.
  3. Una línea divisoria y "Cancelar clase…", ícono `cerrar`, en rojo.
- Escape o un clic afuera cierran el menú. Elegir un ítem cierra el menú y abre su `Dialogo`.
- Una clase cancelada no muestra el lápiz.
- Sale el botón "Cancelar clase" del cuerpo de la página y sale el bloque `Suplencia` de arriba de la tabla.

### "¿Quién da la clase?"

`Dialogo` con título "¿Quién da la clase?":

- El resumen de la clase: "{estilo} · {fecha larga}, {inicio} a {fin}".
- Un buscador con foco al abrir: `Entrada` con ícono `lupa`, nombre accesible "Buscar profesor" y placeholder "Buscar profesor". Filtra por nombre y apellido sin tildes ni mayúsculas, con todas las palabras en cualquier orden: "gomez marta" encuentra a Marta Gómez.
- La lista de profesores como botones, sin el que da la clase hoy. El titular lleva `<Insignia>titular</Insignia>`. La lista son los profesores activos de `useProfesores()`, más el titular si no está entre ellos (un titular dado de baja sigue apareciendo).
- Sin coincidencias, en lugar de la lista: `Ningún profesor coincide con "{texto}".`
- La lista muestra hasta 8 profesores. Si hay más, debajo dice `Y {n} más: buscalos por nombre.` y el buscador encuentra al resto.
- Sin nadie para elegir con el buscador vacío (no hay otros profesores activos ni un titular distinto del que da la clase): `No hay otros profesores activos.`
- Enter en el buscador con un solo profesor en la lista lo elige.
- Elegir un profesor pasa a la confirmación. "Cancelar" cierra.

### "Confirmar cambio de profesor"

`Dialogo` con título "Confirmar cambio de profesor":

- Un recuadro con tres renglones: "Clase" (estilo, fecha larga, hora de inicio), "Hoy figura" (el profesor actual, tachado) y "Pasa a dar" (el elegido, en negrita).
- Debajo, qué pasa con la liquidación:
  - A un suplente: "Las asistencias de este día se le liquidan a {elegido}. Las otras semanas siguen con {titular}."
  - Al titular: "La clase vuelve a {titular}, y las asistencias de este día se le liquidan a {titular}."
- Botones "Volver" y "Confirmar suplencia" (o "Volver al titular" si el elegido es el titular). "Volver" regresa a la lista; si se llegó desde "Volver a {titular}" del menú, cierra.
- Mientras el pedido está pendiente, "Volver" y el botón de confirmar están deshabilitados y un clic en el fondo no cierra el diálogo.
- Confirmar manda `PATCH /api/clases/:id` con `{ profesorId }` y cierra al terminar. Un error de la API (por ejemplo, el mes ya está liquidado) se muestra con `Aviso` en este diálogo y el diálogo queda abierto.

### "¿Cancelar la clase?"

`Dialogo` con título "¿Cancelar la clase?", el resumen de la clase y los botones "No" y "Sí, cancelar la clase" (variante `peligro`). Confirmar manda `{ estado: 'cancelada' }`. Mientras el pedido está pendiente, "No" está deshabilitado y un clic en el fondo no cierra el diálogo. El error de la API ("La clase tiene asistencias registradas…") se muestra en el diálogo.

## Arquitectura

- Archivo nuevo `apps/web/src/features/agenda/EditarClase.tsx`, que exporta el lápiz con su menú y sus diálogos, y `ProfesorDeLaClase` para la barra. `ClasePage.tsx` los usa y pierde `Suplencia` y `CancelarClase`.
- Usa `useActualizarClase` de `features/agenda/api.ts`, que ya recarga la clase al terminar.
- La comparación sin tildes ya existe en tres lugares (`BuscadorDeOpciones`, `ListaDeProfesores`, `ProfesoresPage`). Unificarla queda fuera de esta feature; la nueva va como función con nombre dentro de `EditarClase.tsx`.
- Sin comentarios en el código (`CLAUDE.md`).

## Tareas

### Tarea 1: profesor en la barra, lápiz con su menú y cancelar con confirmación

- [x] Test: la barra muestra el profesor de la clase; con una suplencia muestra además "suplente de {titular}".
- [x] Test: el lápiz "Editar clase" abre un menú con "Registrar suplencia…" y "Cancelar clase…", sin "Volver a…" cuando no es suplencia; con suplencia aparece "Volver a Lucía Fernández". Escape cierra el menú.
- [x] Test: "Cancelar clase…" abre "¿Cancelar la clase?", y "Sí, cancelar la clase" manda `{ estado: 'cancelada' }`. La página ya no tiene un botón "Cancelar clase" fuera del menú.
- [x] Test: un error de la API al cancelar se muestra en el diálogo.
- [x] Test: una clase cancelada no tiene el lápiz.

Cambios al plan, hechos al implementar:

- En esta tarea, "Registrar suplencia…" y "Volver a {titular}" solo cierran el menú. Sus diálogos llegan con la tarea 2, que también saca el bloque `Suplencia`; hasta entonces el selector viejo sigue en la página y su test "una suplencia manda el profesor nuevo" sigue pasando.
- Se agregó un test para "No" en "¿Cancelar la clase?": cierra el diálogo sin mandar nada. Sin él, un "No" que cancelara la clase no rompería ningún test.
- Arreglos que salieron de la revisión de la tarea, en un commit aparte:
  - Un test para el clic afuera, que el plan pedía y ningún test cubría.
  - El clic afuera cierra el menú sin mover el foco al lápiz; Escape sí lo devuelve. Antes los dos llevaban el foco al lápiz, y el clic afuera le sacaba el foco a lo que se había tocado.
  - Al cerrar un diálogo abierto desde el menú (por "No", "Cancelar", el fondo o al terminar bien), el foco vuelve al lápiz. Antes quedaba en `body`, porque el ítem que lo tenía ya no existe.
  - El menú se maneja con el teclado: al abrirse, el foco va al primer ítem habilitado; las flechas arriba y abajo recorren los ítems con vuelta, y Home y End van al primero y al último. Los ítems llevan `tabIndex={-1}`.

### Tarea 2: registrar la suplencia con buscador y confirmación

- [x] Test: "Registrar suplencia…", escribir "gomez" en el buscador, elegir a Marta Gómez y "Confirmar suplencia" manda `{ profesorId }` de Marta. Reemplaza al test "una suplencia manda el profesor nuevo".
- [x] Test: la lista no incluye al profesor que da la clase y marca al titular; un titular que no está entre los activos aparece igual.
- [x] Test: un texto sin coincidencias muestra `Ningún profesor coincide con "zzz".`; Enter con un solo resultado pasa a la confirmación.
- [x] Test: "Volver a Lucía Fernández" muestra la confirmación con "Volver al titular" y manda el id del titular.
- [x] Test: un error de la API al confirmar se muestra en el diálogo de confirmación.
- [x] Sale el bloque `Suplencia` de `ClasePage.tsx`.

Cambios al plan, hechos al implementar:

- El titular va primero en la lista, después los activos en el orden de la API. El plan no decía el orden; el prototipo lo pone primero porque volver al titular es el cambio más común después de una suplencia.
- Mientras cargan los profesores, el diálogo muestra "Cargando…" sin lista ni mensaje de "Ningún profesor coincide". Sin esto, la lista mostraba un momento solo al titular, Enter podía elegirlo y el mensaje decía `Ningún profesor coincide con "".`.
- "Volver" desde la confirmación regresa a la lista con lo que se había escrito en el buscador. Abrir el diálogo desde el menú lo deja vacío.
- La confirmación se monta de nuevo cada vez que se abre, con su propia mutación: un error de la API no queda al reabrirla.
- El renglón "Clase" de la confirmación dice "{estilo}, {fecha larga}, {inicio}", por ejemplo "Hip-Hop, martes, 10 de marzo, 19:00".
- Los tests de los pasos cubren además lo que pidió la revisión de la tarea 1: el foco en el buscador al abrir, el foco en el lápiz al cerrar, "Volver" que regresa a la lista o cierra según de dónde se llegó, y el buscador y el error limpios al reabrir. La salida del bloque `Suplencia` se verifica en el test de la suplencia con buscador.
- Arreglos que salieron de la revisión de la tarea, en un commit aparte:
  - Mientras el `PATCH` está pendiente no se puede salir de la confirmación. En "Confirmar cambio de profesor", "Volver" queda deshabilitado; en "¿Cancelar la clase?", "No". En los dos, el clic en el fondo no cierra: `EditarClase.tsx` le pasa a `Dialogo` un `alCerrar` que no hace nada mientras se guarda. La API de `Dialogo` no cambió. Antes se podía cerrar el diálogo con el pedido en curso y no ver si fallaba.
  - Con un solo profesor posible (sin otros activos y con el titular dando la clase), "¿Quién da la clase?" dice `No hay otros profesores activos.` en lugar de `Ningún profesor coincide con "".`. Un buscador con solo espacios cuenta como vacío.
  - Dos tests más que cubren lo que ya andaba: un titular que también está entre los activos aparece una sola vez, y Enter con dos o más resultados no elige a nadie.
  - Limitación conocida: después de cancelar bien la clase, el diálogo cierra y el foco intenta volver al lápiz, pero el lápiz ya no existe porque una clase cancelada no lo muestra. El foco queda en `body`. No se cambió.

### Ajuste después del cierre

El estudio pidió el 2026-12-10 que "¿Quién da la clase?" muestre como mucho 8 profesores. La lista ya no tiene scroll propio (`max-h-72`): con 8 renglones entra entera, y los demás se encuentran con el buscador.

- [x] Test: con 10 profesores para elegir, la lista muestra los 8 primeros y `Y 2 más: buscalos por nombre.`; escribir "juarez" muestra a Ana Juárez, que estaba oculta, y saca el aviso.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `clase.test.tsx`, profesor en la barra | Sacar el profesor de la barra o la marca de suplente |
| `clase.test.tsx`, menú del lápiz | Perder un ítem o mostrar "Volver a…" sin suplencia |
| `clase.test.tsx`, cancelar con confirmación | Cancelar sin confirmar o volver a poner el botón en la página |
| `clase.test.tsx`, "No" cierra la confirmación sin cancelar la clase | Que "No" mande la cancelación o deje el foco fuera del lápiz |
| `clase.test.tsx`, clic fuera del menú | Sacar el listener del clic afuera. No detecta un foco movido al lápiz: user-event mueve el foco a lo tocado después del `pointerdown` |
| `clase.test.tsx`, menú con flechas, Home y End | Abrir el menú sin foco en un ítem, perder la vuelta de las flechas o que Escape no devuelva el foco al lápiz |
| `clase.test.tsx`, error al cancelar | Cerrar el diálogo sin mostrar por qué no se canceló |
| `clase.test.tsx`, clase cancelada sin lápiz | Mostrar acciones que la API rechaza |
| `clase.test.tsx`, suplencia con buscador | Romper el filtro sin tildes, mandar otro id, abrir sin foco en el buscador o volver a poner el selector en la página |
| `clase.test.tsx`, lista de profesores | Ofrecer al profesor actual o perder al titular inactivo |
| `clase.test.tsx`, sin coincidencias y Enter | Dejar una lista vacía sin mensaje, perder el atajo, que "Volver" no regrese a la lista o que el buscador no se limpie al reabrir |
| `clase.test.tsx`, volver al titular | Mandar otro id o el texto de suplencia, o que "Volver" lleve a la lista en vez de cerrar |
| `clase.test.tsx`, error al confirmar | Cerrar el diálogo sin mostrar el error o que el error siga al reabrir |
| `clase.test.tsx`, guardar el cambio de profesor bloquea la salida | Habilitar "Volver" o dejar que el fondo cierre la confirmación con el `PATCH` pendiente |
| `clase.test.tsx`, cancelar la clase bloquea la salida | Habilitar "No" o dejar que el fondo cierre "¿Cancelar la clase?" con el `PATCH` pendiente |
| `clase.test.tsx`, hasta 8 profesores | Sacar el límite, perder el aviso de los que faltan o que el buscador no llegue a los ocultos |
| `clase.test.tsx`, sin otros profesores activos | Mostrar `Ningún profesor coincide con "".` o una lista vacía sin mensaje |
| `clase.test.tsx`, titular entre los activos | Dejar de quitar al titular de los activos y mostrarlo dos veces |
| `clase.test.tsx`, Enter con dos resultados | Que Enter elija al primero de la lista cuando hay más de uno |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar "/clases/:clase"`.
