# Frontend y tests web

Trampas del frontend y de sus tests. Los tests web no necesitan Docker. Lo que jsdom no puede verificar (diseño, media queries, arrastre real) se prueba en Chromium: ver `e2e.md`.

## Base de los tests

- `apps/web/test/render.tsx` renderiza la app completa en una ruta con `renderizarEn()`, y `conSesion()` simula `GET /api/auth/yo`.
- MSW falla si llega un pedido que el test no previó.
- Un test que pasa por `/agenda` sin probar la agenda llama a `conAgendaVacia()`, si no la agenda hace un pedido que MSW no esperaba.
- jsdom no calcula el diseño ni evalúa media queries como `pointer-coarse`.
- jsdom descarta un estilo inválido (`height: NaNpx`): un test que busca `NaN` en el HTML no lo ve. Afirmá el valor del estilo.

## Sesión vencida y caché

Para vaciar la sesión con pantallas abiertas se usa `setQueryData(['sesion'], null)`. `clienteQuery.clear()` saca la consulta de la caché, `RequiereSesion` queda mirando la vieja y no se entera: la app no va al login. `useLogout` usa `clear()` y por eso `Layout` navega a mano. Los datos de la persona anterior se borran en `useLogin`, cuando no hay pantallas mirándolos: si se borran antes, las que siguen abiertas los vuelven a pedir.

## Buscadores con `type="search"`

Un `<input type="search">` tiene rol `searchbox`, no `textbox`. El buscador de "¿Quién da la clase?" se encuentra con `getByRole('searchbox', { name: 'Buscar profesor' })`; con `textbox`, Playwright espera hasta el timeout.

## Menú

En el teléfono el menú está cerrado detrás del botón "Abrir menú" y lleva `invisible`. jsdom no aplica las clases de Tailwind, así que un test encuentra los links de `navigation` "Menú" sin abrirlo. El e2e corre en escritorio, donde el menú está siempre a la vista.

Al abrir, el panel anima solo `translate`. Si `visibility` también está en la transición, el botón "Cerrar menú" sigue oculto cuando se le pide el foco y no lo recibe. jsdom no lo ve: se prueba en Chromium.

## Clases de Tailwind en `Boton`

Con Tailwind 4, una clase que se pasa a `Boton` gana sobre las de `claseDeBoton` solo si Tailwind la escribe después en el CSS. El orden dentro de `className` no importa. `h-10` le gana a `h-8` y `h-7` no: con `className="h-7"` el botón queda en 32 px. jsdom no aplica las clases, así que un test no lo ve: se mira en Chromium.

## Piezas compartidas

Qué pieza va en cada caso: "Piezas" en `docs/arquitectura frontend.md`.

- `Cargando` no escribe nada durante 300 ms. Un test que espera "Cargando…" usa `findByText`, no `getByText`.
- En una `Tabla` con `enRenglones`, las reglas de los renglones son las variantes `renglones:` y las de la tabla, `en-tabla:`. Las dos miran el ancho del contenedor de la tabla (`data-corte`), no el de la pantalla. Una clase de `Celda` que solo vale en uno de los dos modos usa la variante, nunca `max-md:` ni `md:`. Los 40 px para tocar siguen con `max-md:`.
- Las variantes se definen en `index.css`, un bloque por corte. Un corte nuevo se agrega ahí, en las dos, y en el tipo `Corte` de `Tabla.tsx`.
- Una tabla anidada usa el mismo corte que la de afuera: la de adentro también ve el `data-corte` de la de afuera.
- Fuera de la tabla las variantes no hacen nada: el `div` que envuelve a `Tabla` no puede usarlas.
- Para elegir un corte, forzá el ancho del contenedor en Chromium y buscá desde cuál deja de desbordar, con datos largos.
- La etiqueta de una `Celda` es un `::before`: no está en el `textContent` ni en el nombre accesible.
- Un `Interruptor` tiene rol `switch`, no `checkbox`.
- jsdom no sabe qué es `inert`: `user.tab()` entra igual en lo inerte.

## Superficies, capas y animaciones

- Una tarjeta apoyada sobre `fondo` usa `superficie` de `components/ui`. Dentro de una superficie van `<Tabla incrustada>` y `<Panel incrustado>`.
- El gris metalizado es la clase `metal`, que ya trae `superficie`. `bg-panel` da el mismo gris pero liso. Un campo donde se escribe usa `bg-claro`.
- `elevado`, `resalte` y `borde` son translúcidos: oscurecen lo que tienen debajo y no lo tapan. Un menú, un globo o un aviso que flota usa `metal`; con `bg-elevado` se lee lo de atrás.
- Un elemento con `metal` o `bg-fondo` no lleva `hover:bg-resalte`: la clase reemplaza el color opaco y se ve lo de atrás. Lleva `hover:brightness-95`.
- `VistaDeSemana` tiene `isolate`: sus `z-index` (clases, línea "Ahora") se comparan solo entre ellos. Sin eso, la línea se dibuja encima del editor flotante y del menú del teléfono.
- `.dialogo-entrando` no lleva `both` ni `forwards`. Una animación de `transform` que queda aplicada cambia la referencia de los `fixed` de adentro, por ejemplo un `Dialogo` abierto desde una `Ventana`.
- En el cuerpo de `Pagina`, `sticky top-0` ya respeta el relleno: Chromium descuenta el `padding` del contenedor con scroll. Con `top-3` el elemento queda corrido.

## Foco en `Dialogo`

- `Dialogo` y `Ventana` encierran el foco con dos topes enfocables antes y después de su contenido. Un test que cuenta Tabs ve el foco dar la vuelta, también adentro de una `Ventana`.
- Con un guardado en curso y el botón enfocado deshabilitado, el foco pasa al diálogo.
- Quien abrió se guarda al dibujar y se revisa en el efecto. Al cambiar un componente con `Ventana` por otro, al dibujar el segundo el foco está en el primero, y recién en el efecto ya volvió a quien lo abrió.
- jsdom no reproduce las partes de un campo `time` ni su lista nativa: se prueban en Chromium.
- `mutateAsync` resuelve aunque el componente se haya desmontado, y lo que sigue al `await` corre igual. Los callbacks que se pasan a `mutate` no corren. Por eso, cuando un mismo estado puede mostrar varios diálogos (editar una fila u otra), el que usa `mutateAsync` cierra solo si sigue siendo el abierto.

## Pantalla de la clase

- El panel "Anotar en {estilo}" de `/clases/:id` es un `<aside>`, igual que el menú lateral de `Layout`. Un test lo busca como `complementary` por su nombre: `getByRole('complementary', { name: 'Anotar en Hip-Hop' })`.
- `useRecargarClase` (`features/agenda/api.ts`) devuelve el `Promise.all` de las invalidaciones, y TanStack Query lo espera antes de dar la mutación por exitosa. Por eso, después de `findByRole('status')` los refetch ya ocurrieron y los pedidos se pueden contar sin `waitFor`.
- El buscador espera 250 ms con timers reales (`useDemorado`). Si entre dos teclas de `usuario.type` pasan más de 250 ms, sale un pedido con media palabra (`q=ma`). Un test que cuenta los GET a `/api/alumnos` filtra por `q`.

## Tablas y listados

`celdasDe(fila)` de `apps/web/test/tabla.ts` devuelve el texto de cada celda sin lo que es `aria-hidden` (la inicial del avatar). El listado de alumnos se simula con `unListadoDeAlumnos` y `unAlumnoEnListado` de `test/datos.ts`.

En Alumnos, `EnlaceDeFila` se estira con `::after` sobre toda la fila (`FilaConEnlace`). Lo que tiene que quedar por encima, como `Copiable`, lleva `relative z-1`. La fila lleva `isolate`: sin eso, esos textos se dibujan encima del degradado de `Pagina` al hacer scroll.

`PaginaDeListado` cambia el orden del encabezado con `useMedia`. Al reordenar elementos con `key` dentro del mismo padre, React devuelve el foco y la selección; si cambian de padre, los crea de nuevo y se pierden. jsdom no tiene `matchMedia`: `test/setup.ts` simula una pantalla ancha y `simularPantallaAngosta(true)` de `test/pantalla.ts`, una angosta. Con la pantalla ya dibujada va dentro de `act`.

## Ficha del alumno

- La ficha pide `/api/alumnos/:id` (se simula con `unaFichaDeAlumno`) y `/api/alumnos/:id/resumen` (`unResumenDeAlumno`), porque Resumen es la pestaña que se abre primero.
- `/api/alumnos/:id/actividad` solo se pide al hacer clic en Actividad.
- La tabla de pagos está en la pestaña Pagos: hacé clic en ella antes de buscar filas.
- `Ventana` de `components/ui` es su contenedor: `role="dialog"`, tapa toda la pantalla (también el menú lateral) y cierra con el botón, Escape o un clic que empieza y termina en el fondo. Con un `Dialogo` abierto adentro, Escape cierra solo el diálogo: corta la propagación y `Ventana`, que escucha en `document`, no lo recibe. Si `Dialogo` está guardando, Escape no cierra ninguno de los dos. En un test se busca con `getByRole('dialog', { name: 'Ficha de ...' })`, y el e2e tiene que cerrarla antes de ir a otra pantalla.

## Grilla y agenda

Las dos deciden qué es hoy con el reloj del navegador, así que los tests fijan el reloj y lo sueltan en `afterEach`.

- **Grilla:** `vi.useFakeTimers({ toFake: ['Date'] })` y `vi.setSystemTime(...)`. Para tocar un hueco se simula `getBoundingClientRect` del contenedor de las columnas (el padre de cada `group` de día) y se usa `usuario.pointer` con coordenadas. El arrastre real se prueba en el e2e.
- **Editor de la grilla:** un profesor dado de baja no está en la lista de `useProfesores`. Si es el de la clase, el campo muestra "El profesor de la clase". Una clase nueva arranca con `profesorId: 0` y toma el primero de la lista cuando llega.
- **Cambios pendientes de la grilla:** no están en la caché. `useClasesDelRango` los suma al mostrar, así que `getQueryData(['grilla', ...])` devuelve lo que guardó la API y no lo que se ve. El aviso de un cambio sale antes de que termine la recarga.
- **Avisos por cada pedido:** un `mutate` nuevo descarta los `onSuccess` y `onError` que se pasaron al `mutate` anterior del mismo `useMutation`. Si dos pedidos pueden ir seguidos, se usa la promesa de `mutateAsync`.
- **Respuestas a mano:** en `grilla-edicion.test.tsx`, `retener('PATCH /api/clases/51')` frena la próxima respuesta de ese pedido y devuelve la función que la suelta, con un error opcional.
- **Agenda:** además se renueva cada minuto con `useAhora` (`setInterval`). Usá `vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })` y avanzá con `act(() => vi.advanceTimersByTime(60_000))`. Para que el día que se mira no sea hoy, el reloj va en otro día.

## SelectorDeHora

El campo es un combobox (`getByRole('combobox', { name: 'Empieza' })`) y la lista se abre en un portal sobre `document.body`: `screen` la encuentra y `within(fila)` no.

`alCambiar` avisa de cada tecla, así que el valor puede ser "1" o "hola". Al salir del campo o con Enter, el selector completa la hora ("9" pasa a "09:00") o muestra "Escribí la hora como 19:00". Quien guarda pasa la hora por `normalizarHora` de `lib/hora.ts` y, si da `null`, no manda nada ni muestra otro error.

Con la lista abierta, Escape cierra solo la lista: el selector corta la propagación y el `Flotante`, que escucha en `window`, no lo recibe. Con la lista cerrada, Escape cierra el editor.

## Listas que se reemplazan enteras

Una lista que se reemplaza entera (las clases del mes en el resumen) no lleva una clave que se pueda repetir, como la fecha: con dos filas de la misma clave React deja una fila vieja al cambiar los datos. Se le pone `key` al contenedor para que se remonte.

## Fallas sueltas de la grilla con la máquina cargada

El 2026-11-23, un `pnpm test` corrido apenas se prendió Docker Desktop dio 2 fallas en `apps/web`: un test de `grilla-edicion.test.tsx` (el archivo tardó 8 s) y uno de `grilla-vistas.test.tsx` (4,6 s). Los dos archivos solos pasaron, la suite web sola pasó, y un segundo `pnpm test` completo pasó entero. No se guardó el mensaje porque la salida iba filtrada con `grep`.

El 2026-12-10 volvió a pasar, con la salida completa guardada. Falló el primer test de `grilla-edicion.test.tsx`, "guardar el editor manda el cambio de esa clase…": el primer `findByRole('button', { name: /^Hip-Hop/ })` venció a los 1000 ms. El test tardó 1,4 s y el archivo 9 s, así que no fue el `testTimeout` de 5 s. `pnpm test` corre la web y la API en paralelo, y la API levanta Postgres con Testcontainers. Con esa carga, el primer render de `/grilla` en un jsdom nuevo tarda más de 1 s. `/grilla` no se carga con `lazy`. Cuando la web falla, pnpm corta la API y la corrida no da los totales de la API. La corrida completa anterior y la siguiente, con el mismo código de la grilla, pasaron enteras. La causa probable es la carga, no el código de la grilla. No se agregaron esperas ni reintentos.

El 2026-12-15, en el cierre de `fechas-y-periodos-invalidos`, pasó por tercera vez con el mismo patrón. Falló el primer test de `grilla-vistas.test.tsx`, "el mes pide sus semanas completas…": el primer `findByRole('button', { name: 'Martes 10, 5 clases' })` venció a los 1000 ms, el test tardó 1,4 s y el archivo 6,7 s. El archivo solo pasó 9 de 9, y la corrida completa siguiente pasó entera (web 38 s, API 173 s). Las tres veces falló el primer test de un archivo de la grilla y nunca otro.

El 2026-12-21, sobre `main` y sin cambios, pasó por cuarta vez, con dos archivos de la grilla en la misma corrida. Primero `pnpm test` pasó a correr los paquetes uno después del otro (`--workspace-concurrency=1`), y no alcanzó: ese mismo día volvió a fallar en serie, sin la API al lado. La causa es la carga de la propia suite web. En esta máquina (6 núcleos, 12 hilos) Vitest usa casi todos los hilos, y el primer render de cada archivo compite con los demás. El primer test de `grilla-vistas.test.tsx` tarda 638 ms solo, 1,8 s con la suite completa y se acerca a 1 s con la mitad de los hilos. `apps/web/vite.config.ts` quedó con `maxWorkers: '50%'`: cinco corridas seguidas pasaron, en 58 s en lugar de 52 s. Los dos cambios se quedan. No se subió ningún timeout.
