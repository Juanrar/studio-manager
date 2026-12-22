# Formularios y diálogos

**Estado:** en curso  
**Depende de:** verificacion-de-agentes  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; un arrastre que termina en el fondo no cierra un `Dialogo`; el error de un diálogo no queda después de cancelar; Horarios muestra al titular al editar; WhatsApp no arma números sin código de área.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice). Cada tarea arregla un error que un test de reproducción confirmó. El código entre paréntesis (W2, W6, L10, G3, L9) es el de esa revisión.

## Para qué

Errores chicos de los formularios que hacen perder lo escrito, dejan avisos viejos o muestran un dato falso.

## Tareas

### Tarea 1: `Dialogo` se cierra con un arrastre que termina en el fondo (W2)

Hoy `Dialogo` (`apps/web/src/components/ui/index.tsx:204-212`) cierra con cualquier clic en el fondo. Seleccionar el texto de un campo con el mouse y soltar afuera manda el clic al fondo y cierra el diálogo. `Dialogo` devuelve `null` al cerrarse, así que se pierde el formulario: alta o edición de alumno, pago, motivo de anulación o formularios de administración. Un arrastre que empieza en el fondo y termina adentro también cierra. `Ventana` ya lo resolvió en la feature 32: cierra solo si el puntero bajó y subió en el fondo.

Corrección del plan (2026-12-21): `Ventana` miraba solo dónde bajaba el puntero. Un arrastre que empieza en el fondo y termina adentro dispara el clic en el ancestro común, que es el fondo, y la cerraba. `Dialogo` y `Ventana` ahora usan el mismo `useCierreConElFondo`, que pide que el puntero baje y suba en el fondo, y `ficha.test.tsx` suma el caso para `Ventana`.

- [x] Test: seleccionar el texto de un campo y soltar en el fondo no cierra el diálogo ni borra lo escrito.
- [x] Test: un arrastre del fondo hacia adentro tampoco cierra.
- [x] Test: un clic que empieza y termina en el fondo sigue cerrando.

### Tarea 2: el error de "Editar alumno" queda después de cancelar (W6)

Hoy el error de "Editar alumno", por ejemplo "Ya existe un alumno con ese DNI", queda en la pestaña Datos arriba de Contacto después de "Cancelar" (`apps/web/src/features/alumnos/DatosDelAlumno.tsx:148-152`). Con el diálogo abierto, el mismo aviso aparece dos veces, y un lector de pantalla lo anuncia dos veces.

Después del arreglo, el diálogo usa su propia mutación, como `EditarUsuarioForm` en Usuarios, así su error vive y muere con el diálogo.

Revisión de los demás diálogos (2026-12-21): solo Packs y Horarios comparten la mutación del diálogo con un aviso afuera, y son la tarea 3. Usuarios y la ficha del profesor muestran afuera el error de `actualizar`, pero esa mutación es la de "Activar", "Desactivar", "Dar de baja" o "Reactivar": sus diálogos de edición ya tienen la suya. "Nuevo alumno", "Nuevo profesor", "Registrar pago", "Anular pago", "Cerrar liquidación" y los diálogos de `EditarClase` muestran el error solo adentro, con una mutación que se desmonta al cerrar.

- [x] Test: después de "Cancelar", Datos no muestra el error de un cambio que no se guardó.
- [x] Test: con el diálogo abierto, el error aparece una sola vez.

Pasos salidos de la revisión de la tarea 2 (2026-12-21). Ningún test cuidaba un guardado exitoso: si `alGuardar` dejaba de llamar a `alTerminar()` o se quitaba la invalidación, los tests pasaban. Además, "Guardar", "Cancelar", volver a abrir "Editar" y escribir perdía lo escrito: la respuesta del primer guardado llegaba y su `alTerminar()` cerraba el diálogo nuevo. Ahora, mientras guarda, el diálogo no se cierra: "Cancelar" queda deshabilitado y el fondo no cierra. El componente que tiene la mutación (`EditarAlumno`) dibuja su propio `Dialogo` y le pasa `alCerrar` a través de `salvoMientrasGuarda`, que pasó de `EditarClase.tsx` a `components/ui`. El formulario deshabilita "Cancelar" con `isSubmitting`, así que "Nuevo alumno" también lo deshabilita mientras guarda.

- [x] Test: guardar cierra el diálogo y Datos muestra el dato nuevo.
- [x] Test: mientras guarda, el diálogo no se cierra con "Cancelar" ni con el fondo.

### Tarea 3: el error de una edición queda arriba de la tabla en Packs y Horarios (L10)

Hoy, en Packs, el error de una edición queda arriba de la tabla después de cancelar el diálogo, y con el diálogo abierto aparece dos veces (`PacksPage.tsx:45` y `:80`). Horarios tiene el mismo patrón: `actualizar` (`HorariosPage.tsx:30`) se usa para "Dar de baja" (`:75`) y para el diálogo (`:96`), y su error se muestra arriba de la tabla (`:49`).

Después del arreglo, cada diálogo usa su propia mutación, como en la tarea 2.

- [x] Test: en Packs, después de cancelar el diálogo, el error no queda arriba de la tabla, y con el diálogo abierto aparece una sola vez.
- [x] Test: en Horarios, lo mismo.

Pasos salidos de la revisión de la tarea 3 (2026-12-21). Packs y Horarios tenían la misma carrera que "Editar alumno": "Editar", "Guardar" con el pedido pendiente, "Cancelar", "Nuevo pack" y escribir; la respuesta cerraba "Nuevo pack". Llevan el mismo arreglo: `EditarPack` y `EditarHorario` dibujan su `Dialogo` con `salvoMientrasGuarda`, y `PackForm` y `HorarioForm` deshabilitan "Cancelar" mientras guardan. El test va en Packs; Horarios usa el mismo patrón. Además, ningún test cuidaba el aviso de arriba de la tabla, que quedó para "Dejar de vender" y "Dar de baja".

- [x] Test: en Packs, mientras guarda una edición, el diálogo no se cierra con "Cancelar" ni con el fondo.
- [x] Test: en Packs, si "Dejar de vender" falla, el aviso aparece arriba de la tabla.
- [x] Test: en Horarios, si "Dar de baja" falla, el aviso aparece arriba de la tabla.

Pasos salidos de la revisión de las tareas 2 y 3 (2026-12-21). "Nuevo pack", "Nueva clase" y "Nuevo alumno" deshabilitaban "Cancelar" mientras guardaban, pero el fondo seguía cerrando: "Nuevo pack", "Guardar" con el pedido pendiente, clic en el fondo, "Editar" de otro pack y escribir; la respuesta del alta cerraba la edición. Llevan el mismo arreglo que las ediciones: `NuevoPack`, `NuevoHorario` y `NuevoAlumno` tienen su mutación de alta y dibujan su `Dialogo` con `salvoMientrasGuarda`. Además, Horarios no tenía test de "mientras guarda": sacar `salvoMientrasGuarda` de `EditarHorario` o habilitar "Cancelar" de `HorarioForm` no rompía nada.

- [x] Test: en Packs, mientras guarda un alta, el diálogo no se cierra con "Cancelar" ni con el fondo.
- [x] Test: en Horarios, lo mismo con un alta.
- [x] Test: en "Nuevo alumno", lo mismo.
- [x] Test: en Horarios, mientras guarda una edición, el diálogo no se cierra con "Cancelar" ni con el fondo.

Límite conocido: si el pedido de un alta o una edición nunca vuelve, el diálogo queda trabado. "Cancelar" está deshabilitado, el fondo no cierra y `Dialogo` no escucha Escape. `EditarClase` ya se comportaba así antes de esta feature. `fetch` no tiene timeout, pero un error de red rechaza el pedido, la mutación deja de estar pendiente y el diálogo se destraba con el aviso del error.

### Tarea 4: Horarios muestra "Elegí un profesor" al editar (G3)

Hoy, si `/api/profesores` no está en caché, "Editar" en Horarios (`HorariosPage.tsx:116-168`) abre con "Profesor titular" en "Elegí un profesor". Pasa en la primera edición después de cargar la página, o después de 5 minutos sin usar esa consulta. React Hook Form asigna el valor al `<select>` antes de que existan las opciones, y cuando llegan se elige la primera. Guardar sin tocarlo conserva al titular, porque el formulario guarda el valor aparte del `<select>`.

Después del arreglo, mientras llegan los profesores el campo muestra "Cargando profesores…" deshabilitado. El `<select>` que registra React Hook Form se monta cuando ya existen las opciones, y en ese momento toma el valor del formulario.

- [x] Test: al abrir "Editar" antes de que lleguen los profesores, cuando llegan "Profesor titular" muestra a Erik Zapata, y Guardar sin tocarlo manda `profesorId: 1`.

Pasos salidos de la revisión de la tarea 4 (2026-12-21):

- "Nueva clase" arranca con `profesorId: Number.NaN`. React Hook Form asigna ese valor al `<select>` como el texto `"NaN"`, y la opción vacía tenía `value=""`: el selector quedaba sin opción elegida y Chrome lo dibujaba vacío. Ahora la opción "Elegí un profesor" tiene `value="NaN"`. Con `valueAsNumber`, elegirla sigue dando `NaN`, así que el esquema de shared no cambia y el error de guardar sin profesor sigue siendo el mismo.
- `useProfesores` pide solo los activos. Si el titular de un horario está dado de baja, al editar el `<select>` quedaba vacío. Ahora el formulario suma una opción con el profesor que trae el horario, "Erik Zapata (dado de baja)", y guardar sin tocarla manda el mismo `profesorId`. La API lo acepta porque `verificarProfesorActivo` solo corre si el profesor cambia.

- [x] Test: al abrir "Nueva clase", el selector muestra "Elegí un profesor", en la primera apertura y en la segunda.
- [x] Test: "Nueva clase" sin profesor no llama a la API y muestra el error del esquema.
- [x] Test: al editar un horario con el titular dado de baja, el selector lo muestra como dado de baja y Guardar manda su `profesorId`.

### Tarea 5: WhatsApp con un celular sin código de área (L9)

Hoy `apps/web/src/lib/whatsapp.ts:6` y `:16` arman `https://wa.me/5491555550000` para "15 5555-0000", "15-5555-0000", "0 15 5555 0000" y "+54 15 5555-0000". Ese número no existe, porque los códigos de área argentinos empiezan con 11, 2 o 3.

Después del arreglo, un número sin código de área no tiene enlace, y el botón queda deshabilitado, como con "5555-0000".

Corrección del plan (2026-12-21): decía "como con un teléfono vacío", pero sin teléfono no hay botón (`ficha.test.tsx`, "sin teléfono no hay botón de WhatsApp"). El caso igual es el de un teléfono que WhatsApp no puede abrir. La cuenta sigue en `apps/web/src/lib/whatsapp.ts`: solo la usa la web.

- [x] Test: los cuatro números de arriba dan `null`, y "11 15 5555-0000" y "11 5555-0000" siguen dando `https://wa.me/5491155550000`.

La revisión de la tarea 5 encontró que ningún caso válido del test empezaba con 2: sacar el 2 o el `^` de la regla dejaba pasar el test. Se sumaron "0221 15 555-0000" y "221 555-0000" (La Plata), y "0800 222 3333" entre los que no tienen enlace.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `components/ui/test/dialogo.test.tsx`, soltar en el fondo | Volver a cerrar con cualquier clic en el fondo |
| `components/ui/test/dialogo.test.tsx`, arrastre del fondo hacia adentro | Mirar solo dónde termina el puntero |
| `components/ui/test/dialogo.test.tsx`, clic en el fondo | Dejar de cerrar con el fondo |
| `components/ui/test/dialogo.test.tsx`, clic dentro | Cerrar con cualquier clic, también los de adentro |
| `features/alumnos/test/ficha.test.tsx`, arrastre del fondo hacia adentro de la ventana | Que `Ventana` vuelva a mirar solo dónde baja el puntero |
| `features/alumnos/test/ficha.test.tsx`, error después de cancelar | Volver a compartir la mutación entre el diálogo y la pestaña |
| `features/alumnos/test/ficha.test.tsx`, error una sola vez | Mostrar el error también afuera del diálogo |
| `features/alumnos/test/ficha.test.tsx`, guardar cierra el diálogo | Dejar de llamar a `alTerminar()` después de guardar, o quitar la invalidación de `useActualizarAlumno` |
| `features/alumnos/test/ficha.test.tsx`, mientras guarda no se cierra | Habilitar "Cancelar" o el cierre con el fondo mientras el pedido está pendiente |
| `features/packs/test/packs.test.tsx`, error después de cancelar | Lo mismo, en Packs |
| `features/packs/test/packs.test.tsx`, mientras guarda no se cierra | Lo mismo que en "Editar alumno", en Packs |
| `features/packs/test/packs.test.tsx`, "Dejar de vender" falla | Borrar el aviso de arriba de la tabla |
| `features/horarios/test/horarios.test.tsx`, "Dar de baja" falla | Borrar el aviso de arriba de la tabla |
| `features/horarios/test/horarios.test.tsx`, error después de cancelar | Lo mismo, en Horarios |
| `features/horarios/test/horarios.test.tsx`, titular al editar | Asignar el profesor antes de que existan las opciones |
| `features/packs/test/packs.test.tsx`, mientras guarda un alta no se cierra | Volver a cerrar "Nuevo pack" con el fondo mientras el alta está pendiente |
| `features/horarios/test/horarios.test.tsx`, mientras guarda un alta no se cierra | Lo mismo, en "Nueva clase" |
| `features/alumnos/test/alumnos.test.tsx`, mientras guarda un alta no se cierra | Lo mismo, en "Nuevo alumno" |
| `features/horarios/test/horarios.test.tsx`, mientras guarda una edición no se cierra | Sacar `salvoMientrasGuarda` de `EditarHorario` o habilitar "Cancelar" de `HorarioForm` mientras guarda |
| `features/horarios/test/horarios.test.tsx`, "Elegí un profesor" al abrir "Nueva clase" | Volver a darle a la opción vacía un valor distinto del inicial |
| `features/horarios/test/horarios.test.tsx`, "Nueva clase" sin profesor | Cambiar el valor de la opción vacía por uno que el esquema acepte o que dé otro error |
| `features/horarios/test/horarios.test.tsx`, titular dado de baja | Quitar la opción del titular que no está en `useProfesores` |
| `lib/test/whatsapp.test.ts`, celular sin código de área | Volver a armar el enlace sin mirar el código de área |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar "/alumnos/:alumno" /packs /horarios --rol admin`.
