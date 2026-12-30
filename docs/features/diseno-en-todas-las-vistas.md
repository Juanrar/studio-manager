# Diseño en todas las vistas

**Estado:** lista  
**Depende de:** tema-claro, ficha-del-alumno-en-el-telefono, dialogos-mientras-guardan  
**Listo cuando:** `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan, y todas las rutas del mapa, a 390 y a 1280 px, siguen las reglas de abajo sin textos cortados ni encimados.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md), [docs/entorno/web.md](../entorno/web.md) y el skill `apple-design`. Las decisiones de este archivo mandan sobre el skill.

## Qué cambia

El tema claro cambió los colores de toda la app, pero solo Alumnos y Profesores tienen la distribución nueva. El estudio pidió (2026-12-28) llevar el diseño a todas las vistas. **Mismos datos, mismas acciones y mismos textos**: cambian la distribución, la tipografía, los espacios, la respuesta al tocar y el movimiento.

## Reglas para todas las pantallas

1. **Una sola gramática.** Lo que se ve igual se comporta igual. Se usan las piezas de `components/ui`; una pantalla no inventa su propio botón, interruptor, buscador ni lista.
2. **Jerarquía por peso, tamaño y espacio**, no por líneas ni colores. Una sola acción principal (azul) por pantalla o diálogo. El color queda para el estado y la acción.
3. **Superficies claras sobre un fondo más oscuro**, sin tarjeta dentro de tarjeta con borde. Un bloque dentro de una superficie usa `elevado`. Las superficies eran blancas; desde el 2026-12-29 son de gris metalizado (ver "Gris metalizado" en [tema-claro.md](tema-claro.md)).
4. **Respuesta al apretar**, no al soltar: todo lo que se toca cambia en menos de 100 ms.
5. **Movimiento corto y con motivo.** `ease-out`, menos de 300 ms, solo `transform` y `opacity`. Nada se anima al navegar con teclado, al buscar ni al cambiar de pestaña. Con `prefers-reduced-motion` no hay desplazamientos.
6. **En el teléfono** (menos de 768 px): se toca en 40 px o más, los campos usan letra de 16 px para que iOS no amplíe la página, y ninguna tabla esconde datos ni botones a la derecha.
7. **Los números se alinean** con cifras de ancho fijo (`tabular-nums`) en tablas, montos y horas.
8. **Vacío, cargando y error** tienen forma pensada: qué pasa y qué se puede hacer, sin que la pantalla salte cuando llegan los datos.
9. **Accesibilidad:** contraste de 4,5:1 en textos, foco visible, orden de Tab igual al que se ve, y los nombres y roles accesibles actuales se conservan.

## Quedó afuera

- Modo oscuro, tipografía nueva, bibliotecas de animación y gestos de arrastre nuevos.
- Animar la salida de diálogos y ventanas: hoy se desmontan al cerrar.

## Tarea 1: piezas compartidas

Todo en `components/ui`, `components/Layout.tsx`, `index.css` y `lib/`. Se hace antes que las demás. Las pantallas solo cambian lo necesario para seguir andando.

- [x] **Movimiento:** la curva y las duraciones en variables de `index.css`; las reglas de `prefers-reduced-motion` en un solo lugar.
- [x] **Respuesta al apretar** en `BotonIcono`, opciones del menú, pestañas y filas con enlace, igual que en `Boton`.
- [x] **Teléfono:** `Boton`, `BotonIcono`, `Entrada`, `Selector`, `Casilla`, `Pestanas` y `CeldaDeAcciones` llegan a 40 px, y los campos a 16 px, desde el componente. Se sacan los arreglos sueltos que lo hacían por pantalla.
- [x] **`Tabla` en el teléfono:** una opción que muestra cada fila como un renglón de lista: el primer dato como título, los demás debajo con su etiqueta cuando no se entienden solos, y las acciones a la vista. Sigue siendo una tabla para un lector de pantalla y para los tests (`row`, `cell`, `columnheader`). Queda aplicada en Usuarios como ejemplo.
- [x] **`Pagina`:** en el teléfono "Volver" es solo la flecha, con su nombre accesible, en la misma línea del título; el título entra sin partirse en palabras comunes.
- [x] **`Segmentado`:** el control Día/Semana/Mes de la grilla pasa a `components/ui`, con teclado.
- [x] **`Vacio`** para listas sin datos, y `Cargando` que no salte ni parpadee en cargas cortas.
- [x] **`Interruptor`** en lugar de `Casilla` para los filtros "Mostrar…" de Packs, Horarios y la ficha del profesor.
- [x] **`Dialogo`:** en el teléfono sale desde abajo y ocupa el ancho; si el contenido no entra, se desplaza adentro con el título y los botones a mano. El fondo aparece con una transición corta.
- [x] **`Ventana`:** encierra el foco como `Dialogo`, también con un `Dialogo` encima. Después de anular un pago el foco queda en la ficha.
- [x] **`Flotante`:** crece desde donde se abrió y entra entero a 390 px.
- [x] `prefers-contrast: more` marca los bordes de superficies y campos.
- [x] Sección "Piezas" en `docs/arquitectura frontend.md`: qué pieza se usa para qué, con un ejemplo de cada una nueva.

Decisiones al hacerla (2026-12-28):

- Los 40 px salen de `max-md:min-h-10`. Así ganan a un `h-7` puesto por la pantalla.
- En los renglones cada dato sigue en su celda y la fila es `flex`. `table`, `tbody` y la fila cambian de `display`, por eso llevan el rol explícito. En Chromium 390 el árbol de accesibilidad conserva tabla, filas, celdas y encabezados.
- Las acciones de un renglón van siempre en su propia línea, para que estén en el mismo lugar en todas las pantallas.
- Los botones de `Segmentado` siguen en el orden de Tab. Las flechas se suman; no reemplazan a Tab.
- `PieDeDialogo` es nuevo. Los diálogos que ya existían lo usan, porque los botones quedan a la vista solo si el diálogo sabe cuáles son.
- Un `Dialogo` que releva a otro, como los pasos de `EditarClase`, no vuelve a entrar. Sin eso, en el teléfono la hoja baja y sube en cada paso.
- `index.html` pide `interactive-widget=resizes-content`, para que en Android el teclado achique la página y `dvh` lo tenga en cuenta. iOS lo ignora: ahí no se probó con un teclado real.
- Con `prefers-reduced-motion` el diálogo aparece sin moverse y el velo conserva su fundido.
- `Casilla` se quedó sin usos. Se conserva para una casilla de formulario.
- `Vacio` todavía no se usa en ninguna pantalla: lo aplica cada tarea con su texto.

## Tareas 2 a 8: las vistas

Van en paralelo, cada una en su copia. Cada una toca solo su carpeta. Si le falta algo en `components/ui`, lo resuelve en su carpeta y lo informa.

- [x] **Tarea 2, Agenda y asistencia** (`features/agenda`). A 390 px el título "Asistencia · Hip-Hop" se parte y compite con "Agenda" y el lápiz. La lista de asistencias usa renglones. El mostrador para anotar es la acción principal de la pantalla.
- [x] **Tarea 3, Grilla** (`features/grilla`). A 390 px la semana muestra "H…", "1…", "L…": en el teléfono la vista inicial es Día, y en Semana una clase muestra lo que entra entero. En Mes el horario se corta: puntos con color o la cantidad. El arrastre, los avisos y los tests de arrastre no cambian. La línea de "ahora" es del mismo color que su etiqueta.
- [x] **Tarea 4, ficha del alumno y pagos** (`features/alumnos`, `features/pagos`). La tabla de Pagos en renglones en el teléfono. Los indicadores del Resumen con la misma forma que los de Liquidaciones. Alumnos en el teléfono sin columnas escondidas.
- [x] **Tarea 5, profesores y horarios** (`features/profesores`, `features/horarios`). El nombre del profesor aparece dos veces. En la ficha a 390 px el "+" tapa la duración. En Horarios a 390 px no se ven profesor, estado ni botones. Los días sin clases ocupan tanto como los demás. El listado de Profesores usa la misma fila que Alumnos.
- [x] **Tarea 6, packs, usuarios y login** (`features/packs`, `features/usuarios`, `features/auth`). En Packs a 390 px los botones quedan cortados.
- [x] **Tarea 7, Liquidaciones** (`features/liquidaciones`). A 390 px el título ocupa dos líneas y el mes queda suelto. "— contra el mes anterior" se repite siete veces sin decir nada. Hay una tarjeta sola en su fila. El ranking esconde columnas en el teléfono. La lista de profesores y el detalle se leen como maestro y detalle.
- [x] **Tarea 8, Asistente** (`features/asistente`). A 390 px el aviso de Google desborda su etiqueta. Las tarjetas de propuesta usan las piezas compartidas.

Decisiones de las vistas (2026-12-29):

- **Grilla.** En el teléfono, sin `vista` en la dirección, abre en Día; elegir una vista la escribe en la dirección. Al abrir se desplaza una vez hasta la primera clase o la hora actual, con los datos del período pedido y no con los provisorios. Lo que muestra una clase depende de su ancho: hasta 52 px, solo la hora.
- **Agenda.** El aviso de anotado va debajo del buscador, para que se vea con el teclado abierto. Al escribir desaparece.
- **Alumnos.** Un pago anulado lleva el pack y el monto tachados. El contacto de emergencia conserva su borde ámbar, porque es un dato de seguridad.
- **Profesores.** El nombre aparece una vez, en el `h1`. El "+" de cada día va al lado del nombre del día.
- **Login.** El formulario se muestra siempre, aunque `/api/auth/yo` no responda. La primera versión esperaba la sesión y dejaba la pantalla en "Cargando…" sin fin. Después de un error, el foco va a la contraseña; en el teléfono va al aviso, para no abrir el teclado encima.
- **Liquidaciones.** El dinero va primero. Por debajo de 1024 px se ve la lista o el detalle, y elegir un profesor suma una entrada al historial. Los montos no se parten nunca. Al cerrar o pagar, el foco va al título y no al botón siguiente, para que un Enter de más no pague.
- **Asistente.** La conversación baja sola solo si ya estaba al final y el foco no está en una tarjeta.
- La espera del texto en `auth.test.tsx` pasó de `getByText` a `findByText`, porque `Cargando` tarda 300 ms en aparecer. La ficha del profesor exige un solo encabezado con el nombre, porque el `h2` repetido se fue.
- Los filtros "Mostrar…" se buscan por el rol `switch` y no `checkbox`, porque ahora son un `Interruptor`.
- `grilla-vistas.test.tsx` espera "1 más" por texto y después busca los días por rol. Buscar por rol en las 42 celdas del mes cuesta unos 250 ms por intento, y repetirlo mientras llegan los datos superaba el segundo de `findByRole` con la máquina cargada.

## Tarea 9: ajustes de las piezas después de las vistas

Las siete vistas pidieron lo mismo a `components/ui`.

- [x] **`Tabla enRenglones` según su lugar, no según la pantalla.** A 768 y 1024 px, con el menú a la vista, la tabla tiene 488 y 744 px y los botones quedan fuera. Una tabla pasa a renglones cuando no entra en su contenedor. A 1280 px nada cambia. Una tabla que entra entera sigue siendo tabla.
- [x] **Una sola acción al lado del título.** Con 15 alumnos en una clase, "Quitar" en su propia línea baja de 10 a 3 las filas a la vista. Una opción deja la acción a la derecha del renglón. La usa la lista de asistencias.
- [x] `Insignia` parte un texto largo en vez de salirse. Se sacan los arreglos sueltos de las pantallas.
- [x] `prefers-contrast: more` marca también los bloques `bg-elevado`.
- [x] La fila de contacto, repetida en las fichas del alumno y del profesor, pasa a `components/ui`.
- [x] El avatar de la ficha del profesor sale del `h1`.

Notas de la Tarea 9:

- `enRenglones` recibe el corte en rem (27, 41, 46.5, 56 o 58). Sale de medir desde qué ancho de contenedor cada tabla deja de desbordar con datos largos.
- La opción de una sola acción es `accionAlLado`. La usa la lista de asistencias: con 15 alumnos a 390x844 se ven 7 filas enteras al abrir. Con "Quitar" en su propia línea eran 3, y con la tabla de una sola línea, 10.
- La aserción de Horarios sobre `md:table-fixed` pasó a `en-tabla:table-fixed`, porque la tabla fija ya no depende de la pantalla. La del título de la ficha del profesor exige ahora que el `h1` diga solo el nombre.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| Los tests actuales de cada pantalla, con los mismos textos, roles y nombres | Perder un dato o una acción al cambiar la distribución |
| `Ventana` encierra el foco, sola y con un `Dialogo` encima, y lo conserva cuando desaparece quien abrió | Sacar el cierre del foco |
| `Segmentado` con flechas y con su opción marcada | Un control que solo anda con el mouse |
| `Tabla` en renglones conserva filas, celdas y encabezados accesibles | Cambiar la tabla por `div` sin rol |
| Escape cierra una sola capa: primero el `Dialogo` y después la `Ventana` | Que `Dialogo` no escuche Escape, o que la tecla llegue a la ventana |
| Si desaparece lo enfocado en un `Dialogo` sobre una `Ventana`, el foco sigue en el diálogo | Que las dos trampas de foco se peleen |
| Un `Dialogo` que releva a otro no vuelve a entrar animado | Repetir la animación en cada paso de `EditarClase` |
| `Flotante` entra entero en la pantalla | Volver a una posición fija |
| `Vacio` muestra el título, el detalle y la acción | Perder qué se puede hacer |
| `Cargando` no aparece en una carga corta y sí en una larga | Mostrarlo siempre, o nunca |
| `Tabla` pasa a renglones en cada corte | Volver a depender del ancho de la pantalla |
| `FilaDeContacto` con y sin dato | Ofrecer una acción sobre un dato vacío |
| Clase que no carga: título, error y vuelta a la agenda | Volver a mostrar solo el aviso |
| Foco después de elegir una alumna, quitar una asistencia y cancelar la clase | Dejar el foco en `body` |
| Grilla en el teléfono: abre en Día, y Semana sobrevive a recargar y girar | Omitir `vista=semana`, o depender del ancho después de elegir |
| Grilla al abrir: primera clase, hora actual, datos del período pedido y sin moverse después | Calcular con los datos del período anterior, o en cada cambio |
| Etiquetas de los renglones de Alumnos y Pagos, y pago anulado tachado | Sacar una etiqueta, o que un anulado se vea como uno vigente |
| Alta de alumno sin autocompletar y con DNI numérico | Quitar `autoComplete` o `inputMode` |
| Ficha del profesor: aviso si fallan los porcentajes y un solo encabezado con el nombre | Quitar el aviso, o repetir el nombre |
| Packs vacíos y ayuda de la contraseña | Mostrar una tabla sin filas, o avisar el cierre de sesión en otra persona |
| Login: foco inicial, "Entrando…", `/yo` sin responder y foco después de un error | Esperar la sesión para mostrar el formulario, o abrir el teclado solo |
| Liquidaciones: historial, foco y mes al ir y volver entre lista y detalle | Reemplazar en vez de sumar historial, o perder el mes elegido |
| Liquidaciones: comparación una sola vez, máximos con su unidad y foco al cerrar y pagar | Repetir la comparación vacía, o llevar el foco al botón que paga |
| Asistente: último mensaje a la vista, sin arrastrar a quien lee ni a quien completa una tarjeta | Bajar siempre al llegar una respuesta |
| Asistente: lista de clases del alta y entrada solo de los mensajes nuevos | Confirmar un alta sin ver sus horas, o animar al volver |

jsdom no calcula distribución: las medidas (desbordes, textos encimados, 40 px) van en Chromium, a 360, 390, 768, 1024 y 1280 px, con datos comunes y largos.

## Verificación

- [x] `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan con todo integrado.
- [x] `pnpm mirar` con todas las rutas del mapa a 1280 y a 390 px, como admin y como recepción, sin errores.
- [x] Una revisión final compara las capturas entre sí: mismos espacios, títulos, renglones y botones en todas.

