# Sesión y usuarios

**Estado:** lista  
**Depende de:** verificacion-de-agentes  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; un 401 lleva al login; el sistema no puede quedar sin un admin activo; un cambio de contraseña o una baja no dejan viva la sesión de un login en curso; el README publica la app con `NODE_ENV=production`.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Origen:** la revisión de errores del 2026-12-14 (ver la bitácora del índice). Cada tarea arregla un error que un test de reproducción, o la lectura del código en C21, confirmó. El código entre paréntesis (L2, L3, C19, C21) es el de esa revisión.

## Para qué

Hay cuatro errores en la sesión y los usuarios:

- La app no reacciona cuando la sesión se cierra.
- Un admin puede dejar al estudio sin administración.
- Un login en curso sobrevive a revocar una clave.
- La producción que describe el README deja la cookie de sesión sin `Secure`.

## Qué se decidió

- La app se publica con HTTPS (estudio, 2026-12-15). En producción corre con `NODE_ENV=production`, y así la cookie de sesión sale con `Secure`.
- Recepción no crea ni edita profesores, ni les cambia el porcentaje (estudio, 2026-12-15). Ya es así en la web (`rutas.tsx`, dentro de `SoloAdmin`), en la API (`profesores.routes.ts`) y en el asistente (`herramientas.ts`). Esta feature no lo cambia.
- Siempre queda un admin activo. La API rechaza con 422 un cambio de rol o una baja que dejaría al sistema sin admins activos. También cubre la autodesactivación del último admin, que estaba anotada como pendiente.
- Recepción recibe de los profesores solo `id`, `nombre`, `apellido` y `activo`, y las asistencias sin `porcentajeBp`. El admin recibe todo (estudio, 2026-12-21).

## Qué no se hace

- Un límite de intentos de login. Sigue pendiente.
- Proteger el caso de dos admins que se quitan el rol el uno al otro en el mismo instante.

## Limitaciones conocidas

- Si otro admin pasa a recepción a un admin que tiene la app abierta, la web sigue mostrándole el menú de administración hasta que recarga. La API ya le responde como a recepción, así que `/profesores` muestra "No se pudo mostrar esta pantalla". No se filtra ningún dato.

## Tareas

### Tarea 1: un 401 no lleva al login (L2)

Hoy `apps/web/src/lib/api.ts:29-36` convierte cualquier error en una excepción, y la sesión (`['sesion']`, en `features/auth/api.ts:14` y `:18`) tiene `staleTime: Infinity` y no se vuelve a pedir. La sesión vence a los 7 días sin renovarse, y la API cierra todas las sesiones de un usuario cuando cambia su contraseña. En los dos casos, cada pantalla muestra "Tenés que iniciar sesión" con el menú a la vista, hasta que alguien recarga la página.

Después del arreglo, un 401 de cualquier pedido pone `['sesion']` en `null`, y `RequiereSesion` lleva a `/login`. `LoginPage` manda a `/agenda` si `['sesion']` tiene datos, así que hay que vaciarla, no alcanza con navegar.

Cómo quedó:

- `crearClienteQuery` (`lib/query.ts`) escucha los errores de todas las lecturas y de todas las mutaciones. Varios 401 juntos vacían la sesión más de una vez, sin otro efecto.
- El plan exceptuaba el 401 del login y no hizo falta: el formulario solo se ve con `['sesion']` en `null`, y volver a ponerla en `null` no cambia nada. El 401 de `GET /auth/yo` lo resuelve `useSesion`, que devuelve `null`.
- Un 401 no se reintenta. Con el reintento de las lecturas, la app tardaba un segundo más en ir al login.
- Los datos guardados se borran al entrar (`useLogin`), no con el 401. Sin eso, quien entra después de una sesión vencida ve por un momento lo que cargó la persona anterior. Cerrar sesión ya los borraba y sigue igual.

- [x] Test: con la sesión vencida, un 401 de `/api/packs` lleva a `/login`.
- [x] Test: el admin cambia su propia contraseña en Usuarios, y la app lleva a `/login`.
- [x] Test: un 401 del login con la clave equivocada muestra el error en el formulario y no navega.
- [x] Test: un 401 al guardar un cambio lleva a `/login`.
- [x] Test: varios 401 juntos llevan a `/login` sin volver a pedir la sesión, y se puede entrar de nuevo.
- [x] Test: si la sesión vence y entra otra persona, no ve los datos que cargó la anterior.
- [x] Test: una lectura que falla con 401 no se reintenta, y una que falla con 500 se reintenta una vez.

### Tarea 2: el admin puede quitarse el rol de administración (L3)

Hoy "Editar" en la fila propia de Usuarios ofrece el selector de rol (`UsuariosPage.tsx:43` y `:51`), y la API lo acepta (`usuarios.service.ts:36`). Si el único admin se pasa a recepción, el sistema queda sin admins, la misma sesión recibe 403 y solo se arregla corriendo `usuario:admin` en el servidor. `frontend-administracion.md:36` ya esconde "Desactivar" en la fila propia por el mismo motivo, pero el selector de rol abre el mismo hueco. Además, después de editar el propio nombre, el menú lateral sigue mostrando el viejo.

Después del arreglo, la API rechaza con 422 un cambio de rol o una baja que dejaría cero admins activos. La web no ofrece cambiar el propio rol, y después de editar al propio usuario vuelve a pedir `['sesion']`.

Cómo quedó:

- La API hace el cambio y, en la misma transacción, busca un admin activo. Si no queda ninguno, lanza el error y la transacción se deshace. Un admin dado de baja no cuenta.
- "Editar" en la fila propia no manda el rol. Por eso el test "cambiar la propia contraseña lleva al login" de la tarea 1 ahora espera un cuerpo sin `rol`.
- Ese mismo test simulaba una API que cerraba la sesión y seguía respondiendo 200 en `GET /auth/yo`. Ahora responde 401, como la API real. Sin eso, volver a pedir `['sesion']` devolvía al admin a la app. El 401 de la lista de usuarios y el de la sesión llevan al login por caminos distintos, y alcanza con uno.

Después de la revisión de las tareas 1 y 2:

- `RequiereSesion` muestra "No se pudo conectar con el servidor" solo si no hay datos de sesión. Antes miraba `isError`: si `GET /auth/yo` fallaba después de editar al propio usuario, toda la app desaparecía detrás de ese aviso. Ahora la app sigue con los datos que tenía.
- Tres comportamientos no tenían test: un 403 no es un 401, la lista de usuarios se recarga después de editar, y el aviso de conexión aparece si la sesión falla al abrir la app.

- [x] Test: el único admin que se pasa a recepción recibe 422 y sigue siendo admin.
- [x] Test: el único admin no puede darse de baja (422). Con dos admins, uno puede pasar al otro a recepción.
- [x] Test: "Editar" en la fila propia no ofrece el rol.
- [x] Test: después de cambiarse el nombre, el menú lateral y la fila de la tabla muestran el nombre nuevo.
- [x] Test: si `GET /auth/yo` responde 500 después de editarse, el menú sigue a la vista.
- [x] Test: un 403 muestra el error en la pantalla y no lleva a `/login`.
- [x] Test: si `GET /auth/yo` responde 500 al abrir la app, se ve el aviso de conexión.

### Tarea 3: un login en curso sobrevive a un cambio de contraseña (C19)

Hoy el login (`apps/api/src/modules/auth/auth.service.ts:20-32`) lee al usuario, verifica la clave con `scrypt` (entre 139 y 149 ms) y después crea la sesión. Si en el medio el admin le cambia la contraseña, `actualizarUsuario` borra las sesiones del usuario antes de que el login inserte la suya, y esa sesión nueva dura 7 días. Es justo el caso de revocar una clave filtrada. Sin límite de intentos, quien repite el login casi siempre tiene uno en curso. Con una baja, la sesión nace inservible pero revive si se reactiva al usuario.

Después del arreglo, el login crea la sesión en una transacción que bloquea la fila del usuario (`for share`) y vuelve a mirar que la clave guardada sea la que verificó y que el usuario siga activo. El cambio de contraseña y la baja actualizan al usuario y borran sus sesiones en una misma transacción.

Los tests no usan esperas fijas. Una transacción del test hace el cambio, como explica `docs/entorno/tests-api.md` en "Errores y concurrencia", y confirma recién cuando `pg_stat_activity` muestra al login esperando un `Lock`.

Cómo quedó:

- El login y `actualizarUsuario` toman los bloqueos en el mismo orden: primero la fila de `usuario`, después las de `sesion_usuario`. Por eso no se traban entre sí. La búsqueda de un admin activo no bloquea filas.
- `scrypt` corre antes de abrir la transacción, así la fila no queda bloqueada mientras se verifica la clave.
- `activo` se mira una sola vez, con la fila bloqueada. El login devuelve al usuario leído en ese momento, así que el rol y el nombre también son los actuales.
- El cambio de contraseña y la baja ya compartían la transacción desde la tarea 2.
- El plan tenía dos tests y se agregó un tercero. Los dos primeros pasan también si el bloqueo se suelta antes de crear la sesión, y en ese hueco el cambio de contraseña no encuentra la sesión para borrarla.
- La revisión de la tarea agregó un cuarto test. Ninguno cuidaba el orden de `actualizarUsuario`: si borra las sesiones antes de actualizar al usuario, el borrado no ve la sesión que el login todavía no confirmó, y esa sesión queda viva.

- [x] Test: un login cuya clave cambió mientras verificaba responde 401 y no deja ninguna sesión.
- [x] Test: un login de un usuario dado de baja mientras verificaba responde 401, y reactivarlo no hace válida ninguna sesión vieja.
- [x] Test: un cambio de contraseña que llega mientras el login crea la sesión espera a que el login termine.
- [x] Test: si ese cambio llega por `PATCH /api/usuarios/:id`, los dos responden 200 y no queda ninguna sesión del usuario.

### Tarea 4: la producción del README deja la cookie sin `Secure` (C21)

Hoy el README copia `.env.example`, que trae `NODE_ENV=development` y un `SESSION_SECRET` de ejemplo de 36 caracteres, que pasa el `min(32)` de `config.ts`. La sección "Producción" (`README.md:33-42`) no nombra `NODE_ENV`, y `autenticacion.ts:40` pone `secure` solo con `production`. Siguiendo el README, la cookie `sid` sale sin `Secure` y firmada con el secreto del repositorio. `docs/arquitectura backend.md:113` promete `Secure`.

Después del arreglo, la sección "Producción" del README pide `NODE_ENV=production`, un `SESSION_SECRET` propio (con el comando para generarlo) y HTTPS adelante de la API. La API no arranca en producción con el secreto de `.env.example`.

Cómo quedó:

- El control está en el esquema de `config.ts`, así que también frena `db:seed` y `usuario:admin`.
- El test del secreto lee el archivo `.env.example`. Si alguien cambia el secreto de ejemplo y no el control, el test falla.
- Un segundo test carga los mismos valores en desarrollo. `pnpm dev`, `pnpm e2e`, `pnpm mirar` y el CI usan una copia de `.env.example` con `NODE_ENV=development`, y tienen que seguir arrancando.
- El código ya ponía `Secure` en producción, así que el test de la cookie pasó de entrada. Se comprobó que falla sin `secure`.
- La API no necesita `trustProxy`. `@fastify/cookie` mira el protocolo del pedido solo con `secure: 'auto'`. Con `secure: true` manda la cookie también cuando el proxy le habla por HTTP, y ningún otro código usa el protocolo ni la IP del pedido.

- [x] Test: con `NODE_ENV=production` y el secreto de `.env.example`, cargar la configuración falla con un mensaje que lo dice.
- [x] Test: con `NODE_ENV=development` y los mismos valores, la configuración carga.
- [x] Test: con la app en producción, la cookie `sid` del login sale con `Secure`.
- [x] La sección "Producción" del README explica lo de arriba.
- [x] Test: fuera de producción, la cookie del login sale sin `Secure`. Salió de la revisión, igual que pedir una `DATABASE_URL` propia en el README.

### Tarea 5: lo que la API le manda a recepción de los profesores

El estudio eligió el 2026-12-21 lo que este plan recomendaba.

Hoy `GET /api/profesores` y `GET /api/profesores/:id` le devuelven a recepción el porcentaje, el DNI y el alias de cada profesor, y `GET /api/clases/:id/asistencias` le devuelve el `porcentajeBp` de cada asistencia. Ninguna pantalla de recepción los muestra, pero se ven con las herramientas de desarrollo del navegador. `docs/arquitectura backend.md` y el control 11 de `REVIEW.md` dicen que los porcentajes son solo del admin, y `profesores.md` se los manda a los dos roles.

Después del arreglo, para recepción, los profesores traen solo lo que usan sus pantallas (`id`, `nombre`, `apellido` y `activo`), y las asistencias no traen `porcentajeBp`.

Cómo quedó:

- El recorte lo hace el service según el rol, igual que "Total pagado" en el resumen del alumno. Todo rol que no es `admin` recibe la versión recortada.
- Los datos de recepción se arman campo por campo en los profesores (`paraRecepcion`). Un campo nuevo de `profesor` no le llega si nadie lo agrega ahí.
- El listado de recepción tampoco trae `clasesPorSemana` ni `diasConClase`. Ninguna pantalla suya los usa.
- La respuesta de `POST /api/clases/:id/asistencias` también traía `porcentajeBp`, y el plan no la nombraba. `registrarAsistencia` sigue devolviendo la asistencia completa, porque la usan los tests de otros módulos; la ruta llama a `registrarAsistenciaComo`, que recorta.
- Las demás respuestas que recepción puede pedir ya traían del profesor solo `id`, `nombre` y `apellido`: clases, horarios, actividad y resumen del alumno, y las herramientas `buscar_profesores` y `listar_clases` del asistente. No se tocaron.
- En la web, `useProfesores` y los pedidos de asistencias tienen el tipo de recepción, también cuando entra un admin. Una pantalla compartida que use el porcentaje no compila. El listado de Profesores usa `useProfesoresConClases`.
- Tests viejos que cambiaron: los de `profesores.test.ts` que miran el porcentaje y las clases por semana ahora piden como admin. En `asistencias.test.ts`, tres altas y el orden de llegada piden como recepción y ya no esperan `porcentajeBp`; el valor lo siguen mirando el alta con un pack vigente y la suplencia, que piden como admin.

- [x] La decisión del estudio queda anotada acá y en `profesores.md`.
- [x] Test: recepción recibe los profesores sin porcentaje, DNI ni alias, y el admin los recibe completos.
- [x] Test: recepción recibe las asistencias de una clase sin `porcentajeBp`, también en la respuesta al anotar.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `features/auth/test/auth.test.tsx`, 401 al pedir datos | Dejar de vaciar `['sesion']` ante un 401 de una lectura |
| `features/auth/test/auth.test.tsx`, 401 al guardar un cambio | Escuchar solo los errores de las lecturas |
| `features/auth/test/auth.test.tsx`, un 403 al pedir datos | Tratar un 403 como sesión vencida en `esNoAutenticado` |
| `features/auth/test/auth.test.tsx`, la sesión falla al abrir la app | Sacar el aviso de conexión cuando no hay datos de sesión |
| `features/auth/test/auth.test.tsx`, varios 401 juntos | Volver a pedir `['sesion']` en lugar de vaciarla |
| `features/auth/test/auth.test.tsx`, entra otra persona | No borrar los datos guardados al entrar |
| `features/auth/test/auth.test.tsx`, cambio de la propia contraseña | No recargar nada después de guardar el cambio, ni la lista ni `['sesion']` |
| `features/auth/test/auth.test.tsx`, clave equivocada | Que un 401 del login navegue, vacíe el formulario o tape el mensaje |
| `lib/test/query.test.ts`, reintentos según el error | Reintentar un 401, o dejar de reintentar los demás errores |
| `modules/usuarios/test/usuarios.test.ts`, último admin a recepción | Sacar el control de admins activos, o contar a un admin dado de baja |
| `modules/usuarios/test/usuarios.test.ts`, baja del último admin | Controlar solo el cambio de rol, o cerrar sus sesiones aunque la baja se rechace |
| `modules/usuarios/test/usuarios.test.ts`, un admin pasa a otro a recepción | Rechazar todo cambio a recepción, aunque quede otro admin activo |
| `features/usuarios/test/usuarios.test.tsx`, fila propia sin rol | Volver a ofrecer o mandar el rol en la fila propia, o dejar de ofrecerlo en las demás |
| `features/usuarios/test/usuarios.test.tsx`, nombre en el menú y en la tabla | No volver a pedir `['sesion']` después de editar al propio usuario, o no recargar la lista de usuarios |
| `features/usuarios/test/usuarios.test.tsx`, la sesión falla después de editarse | Mirar `isError` antes que los datos en `RequiereSesion` |
| `modules/auth/test/auth.test.ts`, clave cambiada durante el login | Crear la sesión sin bloquear al usuario ni volver a mirar la clave |
| `modules/auth/test/auth.test.ts`, baja durante el login | No volver a mirar si el usuario sigue activo |
| `modules/auth/test/auth.test.ts`, cambio de contraseña mientras se crea la sesión | Soltar el bloqueo del usuario antes de crear la sesión |
| `modules/auth/test/auth.test.ts`, cambio de contraseña desde la API mientras se crea la sesión | Borrar las sesiones antes de actualizar al usuario en `actualizarUsuario` |
| `apps/api/src/test/app.test.ts`, secreto de ejemplo en producción | Sacar el control del secreto, o cambiar el secreto de `.env.example` y no el del control |
| `apps/api/src/test/app.test.ts`, secreto de ejemplo en desarrollo | Rechazar el secreto de ejemplo también fuera de producción |
| `modules/auth/test/auth.test.ts`, cookie con `Secure` en producción | Sacar `secure` de las opciones de la cookie |
| `modules/auth/test/auth.test.ts`, cookie completa del login en desarrollo | Poner `secure` siempre: por HTTP el navegador no guarda la cookie |
| `modules/profesores/test/profesores.test.ts`, profesores para recepción | Volver a mandarle a recepción los datos completos, en el listado o en la ficha, o recortarle los datos al admin |
| `modules/asistencias/test/asistencias.test.ts`, asistencias para recepción | Volver a mandarle a recepción el porcentaje, al listar o al anotar, o sacárselo al admin |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- `pnpm e2e`, porque cambian el login y la sesión.
- Skill `verify` con `pnpm mirar /usuarios --rol admin`.
