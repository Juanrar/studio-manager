# Edición en la grilla

**Estado:** en curso  
**Depende de:** verificacion-de-agentes  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; "Aplicar a todas las semanas" manda al horario solo lo que se cambió; el editor valida las horas tipeadas; dos cambios seguidos muestran el resultado de cada uno; Escape en la lista de horas cierra solo la lista; tocar la franja de estirar abre el editor junto a su clase.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice). Cada tarea arregla un error que un test de reproducción confirmó. El código entre paréntesis (C11, G2, G4, L4, G5) es el de esa revisión.

## Para qué

El editor de la grilla es donde el admin cambia clases y horarios. Cinco errores hacen que guarde algo distinto de lo que el admin ve, o que pierda lo que cargó. El peor: "Aplicar a todas las semanas" manda el formulario entero al horario. Lo que esa semana tenía distinto (un suplente, un estilo, un día) pasa a todas las semanas siguientes, y esas clases se le liquidan al suplente.

## Qué se decidió

- "Aplicar a todas las semanas" manda al horario solo los campos que el admin cambió en esa edición, más `desde`. Lo que la clase tenía distinto del horario antes de abrir el editor no viaja. Estirar manda solo `horaFin`. Arrastrar manda el día y las horas.
- Guardar el editor manda también a la clase solo los campos que se cambiaron en él. Guardar sin cambiar nada cierra el editor, sin pedidos ni aviso.
- Una hora tipeada se acepta como `H:MM`, `HH:MM`, `H` o `HH`, y queda como `HH:MM`: "9:00" pasa a "09:00" y "19" a "19:00". Cualquier otra cosa marca el campo con "Escribí la hora como 19:00", y no se manda nada. Las horas se comparan como minutos, no como texto.

## Para decidir

- Una clase puede tener una hora de inicio propia de esa semana. Por ejemplo, el horario va de 10:00 a 11:00 y la clase de esa semana se movió a las 19:00. Si se la estira hasta las 21:00 y se aplica a todas, viaja solo `horaFin`, como está decidido, y el horario queda de 10:00 a 21:00. Si la hora de fin nueva es anterior al inicio del horario, la API responde 422. La alternativa es mandar siempre las dos horas juntas cuando cambia una. Hoy el código hace lo decidido.

## Qué no se hace

- Mostrar en el aviso de la página los `detalles` de un 400.

## Limitaciones conocidas

- El segundo cambio sobre una misma clase espera la respuesta del primero. Si se cierra la pestaña antes de que llegue, el segundo se pierde.
- En la ficha del profesor, con una hora mal escrita en la fila en edición, apretar un botón de una fila de abajo pierde el primer clic. El campo pierde el foco, aparece el error y corre las filas de abajo antes de que se suelte el botón. El segundo clic funciona y no se pierden datos.

## Tareas

### Tarea 1: "Aplicar a todas las semanas" manda el borrador entero (C11)

Hoy `comoHorario` (`apps/web/src/features/grilla/GrillaPage.tsx:111-114`) arma el `PATCH /api/horarios/:id` con todo el borrador del editor (`:262-263` y `:438`). `alSoltar` (`:308`) manda además `fecha` y `horaInicio` al estirar, y `comoHorario` convierte la fecha en `diaSemana`. Tres casos confirmados:

- Con Iaru de suplente en la clase, cambiar la hora de fin y aplicar a todas deja a Iaru de titular del horario. Las clases desde el 24 pasan a ella, con su porcentaje.
- En una clase con un estilo propio de esa semana, lo mismo renombra el horario.
- En una clase movida al miércoles solo esa semana, estirarla y aplicar a todas lleva todo el horario al miércoles, aunque el aviso dice "Hip-Hop ahora termina 21:00".

`Clase` no trae el estilo, el nivel ni el día del horario, así que la web solo puede arreglarlo mandando lo que el admin cambió.

- [x] Test: en una clase con suplente, cambiar la hora de fin y aplicar a todas manda `{ horaFin: '21:00', desde }`, sin `profesorId`.
- [x] Test: en una clase con un estilo propio de esa semana, lo mismo manda `{ horaFin: '21:00', desde }`, sin `estilo`.
- [x] Test: en una clase movida al miércoles solo esa semana, estirarla hasta las 21:00 y aplicar a todas manda `{ horaFin: '21:00', desde }`, sin `diaSemana`.
- [x] Test: arrastrar una clase al jueves a las 20:00 y aplicar a todas manda `diaSemana`, `horaInicio` y `horaFin`.
- [x] El test de `grilla-edicion.test.tsx:90`, que fija el borrador entero sobre una clase sin cambios propios, pasa a esperar solo lo cambiado.
- [x] Test: guardar el editor sin cambiar nada lo cierra, sin pedidos ni aviso. Al principio mandaba el borrador entero a la clase y el aviso salía sin "Aplicar a todas las semanas". Cambió en la revisión de la Tarea 3: ahora el pedido a la clase iría vacío.
- [x] Test: "Deshacer" después de estirar manda `{ horaFin: '20:30' }`. Se agregó al implementar: estirar ahora manda solo `horaFin` también a la clase, y "Deshacer" vuelve los mismos campos que se mandaron.

- [x] Test: en una clase con el estilo "Dancehall" y el miércoles propios de esa semana, cambiar solo "Termina" a 21:00 avisa "Dancehall ahora termina 21:00, solo esta semana." y manda al horario `{ horaFin: '21:00', desde }`. Salió de la revisión: el aviso decía "pasa al miércoles 19:00" y ninguno de los dos datos viajaba.
- [x] Test: cambiar solo el día en el editor avisa "Hip-Hop pasa al viernes, solo esta semana." y manda al horario `{ diaSemana: 5, desde }`. Salió de la revisión, por el mismo motivo.
- [x] Test: arrastrar una clase a otro día con la misma hora y aplicar a todas manda `diaSemana` y las dos horas. Salió de la revisión: el test de arrastrar cambia el día y las dos horas, y pasaba igual si el arrastre mandaba solo lo cambiado.

El aviso nombra solo lo que se cambió: el día, la hora de inicio ("pasa a las 20:00") o, si es lo único que cambió, la hora de fin. Arrastrar manda siempre el día y las horas, así que su aviso sigue con los dos ("pasa al jueves 20:00"). Por eso cambiaron los textos que esperaban tres tests del editor que solo tocan las horas: "pasa al jueves 20:00", "pasa al jueves 09:00" y "pasa al jueves 19:00" ahora son "pasa a las 20:00", "pasa a las 09:00" y "ahora termina 20:00".

El `PATCH` de la clase desde el editor llevaba el borrador entero, porque vale solo para esa semana. La revisión de la Tarea 3 mostró que eso repite un cambio rechazado: si el editor se abre con un movimiento pendiente y ese movimiento falla, guardar volvía a mandar el día rechazado. Ahora lleva solo lo que se cambió en el editor. Por eso diez tests que esperaban el borrador entero en el pedido a la clase esperan solo los campos cambiados. El test de arrastrar ya pasaba antes del cambio, porque arrastrar no cambia; se comprobó que falla si el arrastre manda solo `horaFin`.

### Tarea 2: el editor acepta horas tipeadas sin formato (G2)

Hoy `EditorDeClase.tsx:51-52` compara las horas como texto y no valida su formato. Tipear "9:00" a "10:00" da "La hora de fin tiene que ser posterior a la de inicio". Tipear "19" a "20" pasa la comparación: el editor se cierra, la API responde 400 "Datos inválidos" y se pierde lo cargado. En "Nueva clase" pasa lo mismo.

- [x] Test: en `SelectorDeHora`, "9:00", "19" y "9" quedan como "09:00", "19:00" y "09:00" al salir del campo y con Enter; "25:00", "9:7" y "hola" marcan el error.
- [x] Test: en el editor de una clase, tipear "9:00" a "10:00" guarda con `horaInicio: '09:00'` y `horaFin: '10:00'`.
- [x] Test: tipear "19" a "20", en una clase y en "Nueva clase", manda `19:00` y `20:00`. Con "hola" el editor queda abierto con el error y no sale ningún pedido.
- [x] Test: en la ficha del profesor, "9:00" a "10" guarda la fila con `09:00` y `10:00`, y "hola" deja la fila en edición con un solo error y sin pedidos. Se agregó al implementar: la fila usa el mismo `SelectorDeHora`.
- [x] Test: apretar "Quitar" con una hora mal escrita no muestra el error y quita la clase. Se agregó al implementar: en Chromium el primer clic se perdía.
- [x] Test: con la hora de fin anterior a la de inicio, o igual, el editor queda abierto con el aviso y no sale ningún pedido. Salió de la revisión: ningún test fallaba si se borraba la comparación de horas de `EditorDeClase` o si `<=` pasaba a `<`.
- [x] El test del error mientras se tipea escribe "19:3" la segunda vez que entra al campo. Salió de la revisión: escribía "2", que es una hora válida, y pasaba igual sin el `setRevisada(false)` de `SelectorDeHora`.
- [x] Salen los comentarios `//` de `EditorDeClase.tsx:39` y `:41` y de `grilla-edicion.test.tsx:127`, que `CLAUDE.md` no permite. Lo que explicaban los dos primeros quedó en `docs/entorno/web.md`.

Cómo quedó:

- `normalizarHora` vive en `apps/web/src/lib/hora.ts` y devuelve `null` si la hora está mal escrita. El selector la usa al salir del campo y con Enter. El editor y la fila de la ficha la usan otra vez al guardar, así ninguno depende de que el campo haya perdido el foco.
- `SelectorDeHora` se usa en dos lugares: el editor de la grilla y la fila de la ficha del profesor (`FilaDeHorario.tsx`). La fila no mandaba horas inválidas, porque valida con `crearHorarioSchema`, pero rechazaba "9:00". `HorariosPage` usa `<input type="time">` con el mismo esquema y no cambia.
- El error lo muestra el campo. El editor y la fila no lo repiten arriba ni abajo.
- El error aparece cuando el campo pierde el foco, o sea al apretar otro botón y antes de soltarlo. Si el error corre ese botón, el clic se pierde. En Chromium pasaba con "Quitar" del editor: ahora apretarlo no le saca el foco al campo. La fila de la ficha alinea sus campos arriba para que "Cancelar" no se mueva.
- El test "Enter sin una franja marcada cierra la lista y deja lo tipeado" esperaba "19" y ahora espera "19:00": lo cambia la decisión de completar la hora tipeada.

### Tarea 3: dos cambios seguidos pierden el error del primero (G4)

Hoy `GrillaPage.tsx:168-189` pasa los avisos y los errores en las opciones de cada `mutate`. En TanStack Query 5, un `mutate` nuevo del mismo `useMutation` descarta las opciones del anterior. Si se mueve Salsa y enseguida Jazz, y Salsa responde 422, no aparece ningún error, y el aviso que queda es el de Jazz.

Hay dos efectos más. El `onError` restaura la copia de la grilla tomada antes de los dos cambios, así que Jazz vuelve un momento a su lugar viejo. Y la recarga del `onSettled` de Jazz borra el cambio optimista de Salsa mientras su pedido sigue pendiente.

Después del arreglo, el aviso o el error de cada cambio se muestra aunque haya otro después. Un error deshace solo la clase que falló. Una recarga no toca los cambios que siguen pendientes.

- [x] Test, con respuestas que el test libera a mano en lugar de demoras: mover Salsa y después Jazz, con 422 para Salsa, muestra "No se puede mover", y Jazz no vuelve a su lugar viejo mientras se recarga.
- [x] Test: con los dos cambios bien, Salsa no vuelve a su lugar viejo antes de que responda su pedido.
- [x] Test: el error de Salsa no saca una clase agregada mientras tanto ni devuelve una quitada. Se agregó al implementar, igual que los que siguen.
- [x] Test: con dos cambios seguidos sobre la misma clase, el segundo pedido sale cuando responde el primero. Si el primero falla, "Deshacer" del segundo vuelve al lugar anterior a los dos, también si se cambió de semana. Antes volvía al lugar que la API había rechazado.
- [x] Test: con el segundo cambio de la misma clase pendiente, los botones del aviso del primero quedan deshabilitados, y el aviso del segundo lo reemplaza.
- [x] Test: volver a abrir una clase con el cambio de profesor pendiente muestra el profesor nuevo. Antes mostraba el viejo, y guardar otro cambio lo devolvía.
- [x] Test: cambiar de semana con un cambio pendiente muestra su aviso, y al volver la clase está en el lugar nuevo antes de recargar.
- [x] Test: si fallan dos "Aplicar a todas las semanas" seguidos, se ven los dos errores.
- [x] Test: "Volver a dictarla" saca el aviso de que la clase no se dicta.

De la revisión de esta tarea:

- [x] Test: con una copia vieja de la clase en la vista de mes, "Deshacer" vuelve a la copia más reciente. Antes tomaba la primera de la caché.
- [x] Test: "Deshacer" un cambio de profesor muestra al anterior antes de que responda la API.
- [x] Test: si falla el cambio pendiente con el que se abrió el editor, guardar manda solo lo que se cambió después, y la grilla no muestra al profesor rechazado.
- [x] Test: con la pestaña oculta, el segundo cambio de una misma clase sale igual cuando responde el primero.
- [x] Test: si los dos cambios de una misma clase salen bien, "Deshacer" del segundo vuelve a donde la dejó el primero.
- [x] Test: cada aviso se cierra solo a los 8 segundos, y volver a dibujarlo no reinicia la cuenta.
- [x] Test: muestran su error quitar una clase única, quitar la de un horario, agregar una clase, agregarla a todas las semanas y los tres "Deshacer".

Cómo quedó:

- El cambio optimista ya no se escribe en la caché. `useClasesDelRango` les suma a las clases guardadas los cambios que siguen pendientes (`useMutationState`). Cuando un cambio falla deja de sumarse, y no hay copia de la grilla para restaurar.
- El plan decía recargar solo cuando no queda ningún cambio pendiente. Se recarga después de cada uno, porque la recarga ya no puede borrar un cambio pendiente. Saltear recargas pedía además contar los pedidos: uno que terminó pero sigue recargando figura como pendiente.
- Cuando la API acepta un cambio, la clase de la respuesta se escribe en todos los rangos guardados. Así no vuelve a su lugar viejo mientras recarga ni al volver a esa semana.
- Los pedidos sobre una misma clase salen de a uno (`enTurno` en `features/grilla/api.ts`). Los de clases distintas siguen saliendo juntos. Al principio usaba el `scope` de TanStack Query, que no arranca un pedido en espera con la pestaña oculta. Ahora cada pedido se encadena a la promesa del anterior.
- Escribir la respuesta en los rangos guardados conserva la fecha en que se pidió cada uno (`updatedAt`). "Deshacer" usa esa fecha para elegir la copia más reciente.
- Los avisos se apilan, cada uno con sus 8 segundos. Con un solo lugar, el aviso de Jazz tapaba el error de Salsa apenas aparecía. Una clase tiene un solo aviso de cambio a la vez; los errores no se reemplazan.

### Tarea 4: Escape en la lista de horas cierra el editor (L4)

Hoy `SelectorDeHora.tsx:161-163` no corta la propagación de Escape, y el `Flotante` de la grilla escucha Escape en `window`. Con la lista de horas abierta, Escape cierra el editor entero y se pierde lo cargado. `BuscadorDeOpciones` sí corta la propagación, y "Termina" usa el mismo selector.

- [x] Test: con la lista de "Termina" abierta, Escape cierra solo la lista, y el editor sigue abierto con el estilo cambiado. Con la lista cerrada, Escape cierra el editor.

### Tarea 5: la franja de estirar abre el editor en otro lugar (G5)

Hoy el editor toma su posición de una referencia que solo actualiza `alApretarClase` (`GrillaPage.tsx:153`), y la franja de estirar corta el evento antes de que llegue (`:327`). Tocar la franja sin arrastrar abre el editor en la esquina de la pantalla, o junto a la última clase tocada. El editor edita la clase correcta.

- [x] Test: con la grilla recién cargada, tocar la franja de estirar de Salsa abre su editor junto a Salsa.
- [x] Test: después de tocar Jazz, tocar la franja de Salsa abre su editor junto a Salsa.

Cómo quedó: el editor mide la clase en el momento de abrirse, buscándola por `data-clase` dentro de las columnas. Ya no hay una posición guardada al apretar, así que da lo mismo si se tocó la clase o su franja. La referencia es la clase y no la franja: con la franja, que mide 8 px y está al pie, el editor se abriría más abajo.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `features/grilla/test/grilla-edicion.test.tsx`, aplicar a todas con suplente | Volver a mandar el borrador entero |
| `features/grilla/test/grilla-edicion.test.tsx`, aplicar a todas con estilo propio | Lo mismo, con el estilo |
| `features/grilla/test/grilla-edicion.test.tsx`, estirar una clase movida | Volver a mandar `fecha` y `horaInicio` al estirar |
| `features/grilla/test/grilla-edicion.test.tsx`, arrastrar y aplicar a todas | Dejar de mandar lo que el arrastre sí cambió |
| `features/grilla/test/grilla-edicion.test.tsx`, cambiar solo la hora de fin con estilo y día propios | Armar el texto del aviso con el borrador entero |
| `features/grilla/test/grilla-edicion.test.tsx`, cambiar solo el día | Nombrar en el aviso una hora que no viaja al horario |
| `features/grilla/test/grilla-edicion.test.tsx`, arrastrar a otro día con la misma hora | Que el arrastre mande al horario solo lo que cambió |
| `features/grilla/test/grilla-edicion.test.tsx`, guardar sin cambiar nada | Mandar un pedido vacío o mostrar un aviso cuando no cambió nada |
| `features/grilla/test/grilla-edicion.test.tsx`, "Deshacer" después de estirar | Que "Deshacer" mande campos distintos de los que mandó el cambio |
| `components/ui/test/selector-de-hora.test.tsx`, horas tipeadas | Sacar la normalización o aceptar horas sin formato |
| `components/ui/test/selector-de-hora.test.tsx`, el error mientras se tipea | Marcar el error en cada tecla, o dejarlo después de corregir la hora |
| `features/grilla/test/grilla-edicion.test.tsx`, hora de fin anterior o igual a la de inicio | Sacar la comparación de horas del editor, o aceptar una clase que termina a la hora en que empieza |
| `features/profesores/test/ficha-profesor.test.tsx`, "9:00" a "10" con Enter | Que la fila guarde lo tipeado sin completarlo |
| `features/profesores/test/ficha-profesor.test.tsx`, "hola" | Mandar la hora sin validar, o mostrar además el error del esquema debajo de la fila |
| `features/grilla/test/grilla-edicion.test.tsx`, "9:00" a "10:00" | Volver a comparar las horas como texto |
| `features/grilla/test/grilla-edicion.test.tsx`, "19" a "20" y "hola" | Mandar horas sin validar, o cerrar el editor antes de validar |
| `features/grilla/test/grilla-edicion.test.tsx`, apretar "Quitar" con una hora mal escrita | Que el campo pierda el foco al apretar "Quitar": el error corre el botón y el clic se pierde |
| `features/grilla/test/grilla-edicion.test.tsx`, dos cambios con un 422 | Volver a pasar los avisos en las opciones de `mutate`, mostrar un solo aviso a la vez o restaurar la grilla entera |
| `features/grilla/test/grilla-edicion.test.tsx`, dos cambios bien | Que una recarga borre de la pantalla un cambio todavía pendiente |
| `features/grilla/test/grilla-edicion.test.tsx`, error con una clase agregada o quitada mientras tanto | Restaurar una copia vieja de la grilla |
| `features/grilla/test/grilla-edicion.test.tsx`, dos veces la misma clase | Mandar los dos pedidos juntos, o armar "Deshacer" con lo que mostraba la pantalla |
| `features/grilla/test/grilla-edicion.test.tsx`, los dos cambios de la misma clase bien | Leer la clase anterior antes de escribir la respuesta del primer pedido |
| `features/grilla/test/grilla-edicion.test.tsx`, dos veces la misma clase con la pestaña oculta | Volver a encolar con `scope` |
| `features/grilla/test/grilla-edicion.test.tsx`, "Deshacer" con una copia vieja en la vista de mes | Tomar la primera copia de la caché, o cambiar la fecha de los rangos al escribir la respuesta |
| `features/grilla/test/grilla-edicion.test.tsx`, "Deshacer" un cambio de profesor | No pasar el profesor anterior al deshacer |
| `features/grilla/test/grilla-edicion.test.tsx`, guardar después de que falló el cambio pendiente | Volver a mandar el borrador entero a la clase |
| `features/grilla/test/grilla-edicion.test.tsx`, un pedido que falla muestra su error (7 tests) | Tragarse el error de quitar, agregar o deshacer |
| `features/grilla/test/aviso-de-cambio.test.tsx`, se cierra a los 8 segundos | Sacar el reloj del aviso, o reiniciarlo cada vez que se dibuja |
| `features/grilla/test/grilla-edicion.test.tsx`, dos veces la misma clase y cambiar de semana | Buscar la clase anterior solo en la semana que se ve |
| `features/grilla/test/grilla-edicion.test.tsx`, el aviso del primero con el segundo pendiente | Dejar usar un "Deshacer" viejo, o apilar dos avisos de la misma clase |
| `features/grilla/test/grilla-edicion.test.tsx`, reabrir con el profesor pendiente | No mostrar el profesor nuevo hasta que responda la API |
| `features/grilla/test/grilla-edicion.test.tsx`, cambiar de semana con un cambio pendiente | No escribir la respuesta en los rangos guardados |
| `features/grilla/test/grilla-edicion.test.tsx`, dos "Aplicar a todas" que fallan | Pasar el error en las opciones de `mutate` del horario |
| `features/grilla/test/grilla-edicion.test.tsx`, volver a dictar una clase | Dejar en pantalla el aviso de un cambio que ya no vale |
| `features/grilla/test/grilla-edicion.test.tsx`, Escape en la lista de horas | Sacar el corte de la propagación en `SelectorDeHora`, o cortarla también con la lista cerrada |
| `features/grilla/test/grilla-edicion.test.tsx`, tocar la franja de estirar con la grilla recién cargada | Volver a tomar la posición solo en `alApretarClase`, o tomar la de la franja en lugar de la de la clase |
| `features/grilla/test/grilla-edicion.test.tsx`, tocar la franja de estirar después de otra clase | Abrir el editor con la posición de la última clase tocada |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar /grilla --rol admin`.
