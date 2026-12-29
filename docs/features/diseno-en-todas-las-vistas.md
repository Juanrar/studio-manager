# Diseño en todas las vistas

**Estado:** en curso  
**Depende de:** tema-claro, ficha-del-alumno-en-el-telefono, dialogos-mientras-guardan  
**Listo cuando:** `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan, y todas las rutas del mapa, a 390 y a 1280 px, siguen las reglas de abajo sin textos cortados ni encimados.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md), [docs/entorno/web.md](../entorno/web.md) y el skill `apple-design`. Las decisiones de este archivo mandan sobre el skill.

## Qué cambia

El tema claro cambió los colores de toda la app, pero solo Alumnos y Profesores tienen la distribución nueva. El estudio pidió (2026-12-28) llevar el diseño a todas las vistas. **Mismos datos, mismas acciones y mismos textos**: cambian la distribución, la tipografía, los espacios, la respuesta al tocar y el movimiento.

## Reglas para todas las pantallas

1. **Una sola gramática.** Lo que se ve igual se comporta igual. Se usan las piezas de `components/ui`; una pantalla no inventa su propio botón, interruptor, buscador ni lista.
2. **Jerarquía por peso, tamaño y espacio**, no por líneas ni colores. Una sola acción principal (azul) por pantalla o diálogo. El color queda para el estado y la acción.
3. **Superficies blancas sobre gris**, sin tarjeta dentro de tarjeta con borde. Un bloque dentro de una superficie usa `elevado`.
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

- [ ] **Tarea 2, Agenda y asistencia** (`features/agenda`). A 390 px el título "Asistencia · Hip-Hop" se parte y compite con "Agenda" y el lápiz. La lista de asistencias usa renglones. El mostrador para anotar es la acción principal de la pantalla.
- [ ] **Tarea 3, Grilla** (`features/grilla`). A 390 px la semana muestra "H…", "1…", "L…": en el teléfono la vista inicial es Día, y en Semana una clase muestra lo que entra entero. En Mes el horario se corta: puntos con color o la cantidad. El arrastre, los avisos y los tests de arrastre no cambian. La línea de "ahora" es del mismo color que su etiqueta.
- [ ] **Tarea 4, ficha del alumno y pagos** (`features/alumnos`, `features/pagos`). La tabla de Pagos en renglones en el teléfono. Los indicadores del Resumen con la misma forma que los de Liquidaciones. Alumnos en el teléfono sin columnas escondidas.
- [ ] **Tarea 5, profesores y horarios** (`features/profesores`, `features/horarios`). El nombre del profesor aparece dos veces. En la ficha a 390 px el "+" tapa la duración. En Horarios a 390 px no se ven profesor, estado ni botones. Los días sin clases ocupan tanto como los demás. El listado de Profesores usa la misma fila que Alumnos.
- [ ] **Tarea 6, packs, usuarios y login** (`features/packs`, `features/usuarios`, `features/auth`). En Packs a 390 px los botones quedan cortados.
- [ ] **Tarea 7, Liquidaciones** (`features/liquidaciones`). A 390 px el título ocupa dos líneas y el mes queda suelto. "— contra el mes anterior" se repite siete veces sin decir nada. Hay una tarjeta sola en su fila. El ranking esconde columnas en el teléfono. La lista de profesores y el detalle se leen como maestro y detalle.
- [ ] **Tarea 8, Asistente** (`features/asistente`). A 390 px el aviso de Google desborda su etiqueta. Las tarjetas de propuesta usan las piezas compartidas.

## Tarea 9: ajustes de las piezas después de las vistas

Las siete vistas pidieron lo mismo a `components/ui`.

- [x] **`Tabla enRenglones` según su lugar, no según la pantalla.** A 768 y 1024 px, con el menú a la vista, la tabla tiene 488 y 744 px y los botones quedan fuera. Una tabla pasa a renglones cuando no entra en su contenedor. A 1280 px nada cambia. Una tabla que entra entera sigue siendo tabla.
- [ ] **Una sola acción al lado del título.** Con 15 alumnos en una clase, "Quitar" en su propia línea baja de 10 a 3 las filas a la vista. Una opción deja la acción a la derecha del renglón. La usa la lista de asistencias.
- [x] `Insignia` parte un texto largo en vez de salirse. Se sacan los arreglos sueltos de las pantallas.
- [x] `prefers-contrast: more` marca también los bloques `bg-elevado`.
- [x] La fila de contacto, repetida en las fichas del alumno y del profesor, pasa a `components/ui`.
- [x] El avatar de la ficha del profesor sale del `h1`.

Notas de la Tarea 9:

- `enRenglones` recibe el corte en rem (27, 41, 46.5, 56 o 58). Sale de medir desde qué ancho de contenedor cada tabla deja de desbordar con datos largos.
- La opción de una sola acción es `accionAlLado`. Queda hecha y medida con la lista de asistencias transformada fuera del repositorio. El checkbox se marca cuando `ClasePage` la use: `<Tabla enRenglones accionAlLado columnas={['Alumno', 'Pack', '']}>`, con `en-tabla:whitespace-normal` en lugar de `md:whitespace-normal` en sus celdas.
- Falta sacar el arreglo suelto de `Insignia` en `EditarClase.tsx` al integrar Agenda.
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

jsdom no calcula distribución: las medidas (desbordes, textos encimados, 40 px) van en Chromium, a 360, 390, 768, 1024 y 1280 px, con datos comunes y largos.

## Verificación

- [ ] `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan con todo integrado.
- [ ] `pnpm mirar` con todas las rutas del mapa a 1280 y a 390 px, como admin y como recepción, sin errores.
- [ ] Una revisión final compara las capturas entre sí: mismos espacios, títulos, renglones y botones en todas.

## Dónde quedó (2026-12-28)

Nada de esto está integrado todavía en `feature/diseno-en-todas-las-vistas`. Cada parte está en su rama local, sin subir, y todas salen de `feature/diseno-piezas`.

| Rama | Estado |
|---|---|
| `feature/diseno-piezas` (`0aac662`) | Tarea 1, revisada y corregida |
| `feature/diseno-profesores` (`894fd0b`) | Tarea 5, aprobada |
| `feature/diseno-alumnos` (`9664baa`) | Tarea 4, aprobada y corregida |
| `feature/diseno-asistente` (`896d788`) | Tarea 8, corregida después de la revisión |
| `feature/diseno-liquidaciones` (`8dbeef7`) | Tarea 7, corrección pedida: el sueldo grande se parte en dos líneas |
| `feature/diseno-packs` (`34b9af3`) | Tarea 6, corrección pedida: el login queda en "Cargando…" si `/api/auth/yo` no responde |
| `feature/diseno-agenda` (`43ffc7f`) | Tarea 2, revisión pedida, sin resultado |
| `feature/diseno-grilla` (`6b81f7f`) | Tarea 3, revisión pedida, sin resultado |

Falta, en este orden:

1. Ver si Liquidaciones y Packs tienen un commit de corrección más nuevo, y cerrar las revisiones de Agenda y Grilla.
2. Grilla: a 1280 px, dos clases superpuestas muestran solo la hora; tiene que volver el nombre.
3. Integrar las ramas.
4. `Tabla`: renglones según el ancho disponible, para que a 768 y 1024 px no queden botones fuera de la vista, y una opción para poner una sola acción al lado del título (asistencias).
5. `prefers-contrast: more` para los bloques `bg-elevado`; `Insignia` que parta textos largos.
6. Completar la tabla de tests con los tests nuevos de cada tarea, anotar por qué cambiaron las aserciones de la ficha del profesor y de Horarios, y actualizar la fila de `/grilla` en `docs/mapa-de-pantallas.md`.
7. La verificación de abajo, el cierre en el índice y el PR.

Problemas previos, para otra feature: el asistente puede crear dos veces si se sale y se vuelve mientras guarda, y no muestra el nivel en la propuesta; después de entrar siempre se abre la Agenda.
