# Tema claro

**Estado:** en curso  
**Depende de:** rediseno-de-la-interfaz, menu-lateral-en-el-telefono, estado-del-pack-en-alumnos  
**Listo cuando:** `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan, y las capturas de todas las rutas del mapa de pantallas muestran la app clara, sin textos ilegibles ni restos del tema oscuro.

## Para qué

Pedido del estudio, 2026-12-24. Se probaron tres variantes de la pantalla de Alumnos en `apps/web/prototipos/alumnos/` (Clara, Oscura y Editorial) y ganó Clara, que toma de referencia Ajustes de macOS: fondo gris muy claro, superficies blancas y casi sin bordes. El estudio eligió llevarla a toda la app. La app queda solo clara; no hay selector de tema.

## Arquitectura

- Los colores siguen saliendo de las variables de `apps/web/src/index.css`. Cambian los valores, no los nombres. Se suma `--color-lateral` para la barra lateral.
- La referencia visual es el prototipo: `apps/web/prototipos/alumnos/Clara.tsx`, `clara.css`, `comun.tsx` y `comun.css`. Se copian medidas y colores, no el código: la app usa clases de Tailwind y sus componentes. Nada en `src/` importa del prototipo.
- Alumnos queda como en el prototipo. Las demás pantallas conservan su distribución y toman los colores, la barra lateral, los encabezados, las tablas y los diálogos nuevos.

| Variable | Valor | Uso |
|---|---|---|
| `fondo` | `#f5f5f7` | página |
| `lateral` | `#ebebee` | barra lateral |
| `panel` | `#ffffff` | superficies, diálogos |
| `elevado` | `#f2f2f5` | fila al pasar el mouse, bloque destacado dentro de una superficie |
| `resalte` | `#e4e4e8` | opción elegida, botón secundario, fondo de un medidor |
| `borde` | `#ececef` | línea entre filas |
| `borde-fuerte` | `#d5d5da` | borde de entradas, línea de las solapas, menús flotantes |
| `texto` | `#1d1d1f` | |
| `tenue` | `#5f5f65` | texto secundario |
| `apagado` | `#6a6a70` | etiquetas y ayudas |
| `acento` | `#0a66e0` | |
| `acento-fondo` | `#e1ecfd` | fila elegida |
| `serie-verde` | `#2b9a5c` | gráficos |
| `serie-ambar` | `#e09100` | gráficos |

## Restricciones

- No cambia ningún texto, ruta, rol ni pedido a la API.
- Todo texto tiene contraste de 4,5:1 o más sobre su fondo. Los textos de estado usan los tonos 700 u 800 de Tailwind (`text-green-800`, `text-red-700`, `text-amber-800`), no los 200 a 400 del tema oscuro. La excepción es la inicial del avatar: es decorativa (`aria-hidden`) y lleva el nombre al lado.
- Una animación nueva dura menos de 300 ms, usa solo `transform` y `opacity`, y con `prefers-reduced-motion` queda sin movimiento.
- El prototipo no se commitea y se borra al cerrar la feature.

## Tests

| Test | Qué lo rompe |
|---|---|
| `liquidar.test.tsx`: "Calculado hoy" se ve en ámbar | Que el aviso pierda el color de estado o vuelva al tono del tema oscuro |
| `tablero.test.tsx`: un indicador negativo se ve en rojo y uno positivo no | Que un resultado negativo se vea igual que uno positivo |
| `alumnos.test.tsx`: "Mostrar dados de baja" es un interruptor que suma a los dados de baja | Que el control pierda el rol `switch` o deje de cambiar el pedido |
| `alumnos.test.tsx`: Tab recorre el encabezado en el orden en que se ve, en pantalla ancha y angosta | Que el encabezado se reordene solo con CSS y el foco salte de un lado a otro |
| `alumnos.test.tsx`: al cambiar el ancho, el buscador conserva el foco y lo escrito | Que los controles cambien de padre o pierdan su `key`: React crea otro buscador y se pierden teclas |

Los colores, el contraste y la distribución no se prueban en jsdom. Se miran con `pnpm mirar`.

## Tareas

### Tarea 1: paleta clara y colores de estado

- [x] Cambiar en `liquidar.test.tsx` y `tablero.test.tsx` la clase esperada a `text-amber-800` y `text-red-700`; ver que fallan.
- [x] Valores nuevos en `index.css`, con `color-scheme: light` y el comentario del bloque al día.
- [x] Pasar a tonos legibles los colores fijos: insignias, `Aviso`, botón `peligro`, errores de formulario, avisos de la agenda y de la grilla, `FichaParaAnotar`, `EditarClase`, `DatosDelAlumno`, liquidaciones y las tarjetas del asistente.
- [x] En la grilla, el texto de las clases se mezcla con negro y no con blanco, y el anillo de la clase elegida se ve sobre blanco. Lo mismo con `ACENTO_CLARO` del asistente. El texto sobre `bg-green-500` (hoy `text-fondo`) tiene que cumplir el contraste.
- [x] Fondos de diálogos y ventanas en `bg-black/25` y sombras más suaves que `shadow-black/60`.
- [x] Capturas de todas las rutas del mapa, sin textos ilegibles. Los tests pasan.

### Tarea 2: barra lateral y componentes compartidos

- [x] Barra lateral como en Clara: fondo `lateral`, sin borde, cada opción con su ícono blanco en un cuadrado de color de 21px, y la elegida en `acento` con texto blanco. En el teléfono sigue como panel deslizable.
- [x] `Layout`: el contenido va directo sobre `fondo`, sin la tarjeta con borde que hoy lo rodea.
- [x] `Pagina`: título de 22px en negrita, sin línea debajo. El encabezado puede ocupar dos renglones en pantallas angostas. Un degradado corto de `fondo` a transparente separa el encabezado del contenido que scrollea.
- [x] `Tabla`: superficie blanca con esquinas de 12px, sin líneas verticales, una línea fina entre filas, filas de 44px y encabezados de 12px sin ícono. `columnas` pasa a ser una lista de textos y se actualizan los lugares que mandaban un ícono.
- [x] Las tarjetas que hoy llevan solo borde (`Panel`, indicadores, listas, horario del profesor, agenda y grilla) pasan a superficie blanca donde estén apoyadas sobre `fondo`. Dentro de una superficie blanca o un diálogo no se suma otra.
- [x] `Boton`: el secundario es gris (`resalte`) sin borde. Los botones se achican a 0,97 mientras se aprietan. `Dialogo` y `Ventana` tienen esquinas de 14px y entran en 200 ms con `opacity` y `transform`.
- [x] Capturas de todas las rutas del mapa en 1280 y de `/agenda`, `/alumnos` y `/grilla` en 390. Los tests pasan.

Decisiones al hacerla:

- La superficie blanca es la constante `superficie` de `components/ui`, con la sombra `--shadow-superficie` de `index.css`.
- `Tabla` lleva `incrustada` y `Panel` lleva `incrustado` cuando ya están dentro de algo blanco: sin sombra ni fondo, con una línea que los separa. Los indicadores de adentro usan `elevado`.
- `anchos` sube el ancho mínimo de la tabla de 768 a 896 px, porque los botones de 28px no entraban en la última columna.
- El fondo de las entradas es `panel` y no `elevado`: `elevado` casi no se distingue de `fondo`.
- Los íconos de la barra lateral tienen su propia paleta, las variables `--color-menu-*` de `index.css`. Es una excepción a la regla de usar la paleta solo para estados: el diseño que eligió el estudio lleva un color por opción.
- La línea de `Pestanas` usa `borde-fuerte`, porque `borde` no se ve sobre `fondo`.
- En la grilla, el botón para volver al presente va sobre `panel`: `acento` sobre un fondo celeste no llega a 4,5:1.

### Tarea 3: pantalla de Alumnos

- [x] Test del interruptor "Mostrar dados de baja" (`role="switch"`); ver que falla.
- [x] Encabezado de una sola fila: título, interruptor, buscador con lupa y "Nuevo alumno". En pantallas angostas el buscador baja y ocupa todo el ancho.
- [x] El estado es un punto de color con texto, también en la ficha. El pack es texto sin insignia. El medidor de clases sigue las medidas del prototipo.
- [x] Toda la fila abre la ficha: el enlace del nombre se estira sobre la fila. El teléfono y el DNI se pueden seleccionar para copiar. La línea entre filas empieza después del avatar.
- [x] Un nombre largo se corta con puntos suspensivos y la tabla entra entera en 1280 px.
- [x] Capturas de `/alumnos` y `/alumnos/:alumno` en 1280 y 390, comparadas con el prototipo. Los tests pasan.

Decisiones al hacerla:

- `PaginaDeListado` de `components/ui` arma el encabezado de Alumnos y Profesores. Con menos de 1100 px, "Nuevo alumno" queda junto al título, y debajo van el buscador y el interruptor. Los tres van en `controles` de `Pagina`, siempre con el mismo padre y la misma `key`, para que el foco no se pierda al cambiar el ancho. Cambia el orden en el DOM y no solo en el CSS, para que Tab siga el orden que se ve. Entre 1024 y 1100 px los controles no entran en una fila.
- El texto de ayuda y la lupa del buscador usan `tenue`: `apagado` sobre `resalte` no llega a 4,5:1. El foco es un anillo entero de `acento`, no el celeste del prototipo, que casi no se distingue del fondo.
- El color del interruptor cambia sin transición. Solo se anima el círculo, con `transform`.
- La columna del nombre toma hasta el 24% de la tabla y cede cuando las otras necesitan lugar, con 188 px de mínimo. No usa el máximo fijo de 184 px del prototipo, porque un teléfono con prefijo (`+54 9 11 5555-0404`), "Dado de baja", "16 de 16", "Clase suelta" y dos fechas con año no entraban en los 985 px que deja la barra de scroll a 1280.
- El `title` va en el texto del nombre y no en el enlace. El enlace ocupa toda la fila, y ahí el nombre aparecería al pasar por cualquier celda.
- Un teléfono o un DNI vacío no tapa el enlace: tocar la raya abre la ficha.
- Sin resultados, el aviso ocupa el lugar de la tabla, como en el prototipo. Profesores hace lo mismo.
- El medidor nuevo también se ve en la ficha del alumno y al anotar en una clase, porque es el mismo componente.

## Verificación

- [ ] `pnpm test`, `pnpm typecheck` y `pnpm e2e` pasan.
- [ ] `pnpm mirar` con todas las rutas del mapa, sin errores de consola.
- [ ] `docs/arquitectura frontend.md` describe el tema claro.
- [ ] Se borró `apps/web/prototipos/`.
