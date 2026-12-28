# Límite de intentos de login

**Estado:** en curso  
**Depende de:** autenticacion, sesion-y-usuarios  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan, y después de 10 intentos fallidos con un email el siguiente responde 429 hasta que pasan 15 minutos.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md), [docs/entorno/tests-api.md](../entorno/tests-api.md) y [autenticacion.md](autenticacion.md).

## Qué cambia

Hoy se puede probar contraseñas sin límite en `POST /api/auth/login`. Quedó pendiente en la feature 4.

- Diez intentos fallidos con el mismo email en 15 minutos bloquean ese email. La ventana arranca en el primer intento fallido.
- Bloqueado, el login responde 429 con `codigo: 'DEMASIADOS_INTENTOS'`, la cabecera `Retry-After` en segundos y un mensaje que dice en cuántos minutos se puede volver a probar. Responde lo mismo aunque la contraseña sea la correcta, y no la verifica.
- Un login correcto borra la cuenta de ese email.
- Un email que no existe cuenta igual que uno que existe. Si no, el 429 diría cuáles existen.
- El intento se cuenta antes de verificar la contraseña. Si se contara después, muchos pedidos simultáneos pasarían todos.

## Decisiones

1. **Por email y no por IP.** La app corre detrás de un proxy HTTPS y la API no sabe si puede confiar en `X-Forwarded-For`: sin eso, todos los pedidos llegan con la IP del proxy. Además, el estudio entero comparte una IP.
2. **El costo:** quien conoce el email de alguien puede impedirle entrar durante 15 minutos. No corta las sesiones abiertas, que duran 7 días.
3. **En memoria, por instancia de la app.** La API corre en un solo proceso. Reiniciarla borra las cuentas, y es aceptable. No hace falta una tabla ni una dependencia nueva.
4. **La memoria tiene tope.** Las cuentas vencidas se borran, y hay un máximo de emails guardados: mandar emails al azar no puede hacer crecer la memoria sin fin ni usarse para borrar el bloqueo de un email real.
5. **Qué pasa con el tope lleno.** El tope (10.000) vale solo para los emails sin usuario. Los emails de usuarios se guardan siempre: son pocos y son los únicos con una contraseña para adivinar. Con el tope lleno, un email desconocido nuevo desplaza a la cuenta desconocida sin bloquear más vieja. Si las 10.000 están bloqueadas, el nuevo no se guarda y recibe 401 sin límite. Rechazarlo con 429 dejaría sin entrar a cualquiera que todavía no tenga cuenta abierta. En ese caso un 429 revela que el email tiene usuario.

   El desplazamiento también revela qué emails tienen usuario, con unos 10.000 pedidos en 15 minutos: 9 fallos al email, 10.000 emails nuevos, que desplazan su cuenta solo si no tiene usuario, y 2 fallos más. El segundo responde 429 solo si el email tiene usuario. Se acepta como costo.
6. **El intento se anota después de buscar el usuario y antes de verificar la contraseña**, porque el tope necesita saber si el usuario existe. Si el login falla por otra cosa que las credenciales (un 500), el intento se descuenta.
7. **Los intentos en curso cuentan.** Con más de 10 logins simultáneos del mismo email, los que sobran reciben 429 aunque la contraseña sea correcta.
8. **El email tiene 254 caracteres como máximo**, en el login y en el alta de usuarios, porque es la clave del contador y queda en memoria. La edición de usuarios no cambia el email.
9. **Cambiar la contraseña de un usuario borra su cuenta**, después de confirmar la transacción. El contador es de la app (`app.intentosDeLogin`) y `usuarios` lo borra a través del service de `auth`.
10. **Una cuenta vencida no bloquea** aunque siga guardada, y si el reloj retrocede el vencimiento se recorta a 15 minutos desde ahora. `Retry-After` es 1 como mínimo.

## Restricciones

- El tiempo sale de `app.reloj()`, nunca de `new Date()`.
- Los services no conocen HTTP. El error es una clase nueva en `lib/errores.ts`.
- El email se compara igual que en la búsqueda del usuario (mayúsculas y espacios).

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| El intento 11 responde 429 con el código, el mensaje y `Retry-After`, también con la contraseña correcta | No bloquear, o verificar la contraseña antes de mirar el límite |
| A los 15 minutos se puede entrar | Un bloqueo que no vence |
| Un login correcto después de 9 fallos vuelve la cuenta a cero | No borrar la cuenta |
| Otro email entra mientras el primero está bloqueado | Un límite global |
| Un email inexistente se bloquea igual | Revelar qué emails existen |
| El mismo email con otras mayúsculas suma a la misma cuenta | Esquivar el límite cambiando mayúsculas |
| Quince pedidos simultáneos: 10 responden 401 y 5 responden 429 | Contar después de verificar |
| Superar el tope de emails no borra un bloqueo vigente | Borrar bloqueos para hacer lugar |
| Con el tope lleno, un email nuevo desplaza a la cuenta sin bloquear más vieja | Dejar de contar los emails nuevos, o borrar un bloqueo |
| Con el tope lleno de bloqueos, un email con usuario se guarda igual | Aplicar el tope a los usuarios |
| Las cuentas vencidas dejan lugar en el tope | No borrar las vencidas |
| Los intentos bloqueados no alargan el bloqueo | Contar o renovar la ventana estando bloqueado |
| Un intento que termina en 500 no cuenta | No descontar los errores que no son de credenciales |
| `DemasiadosIntentosError` redondea los minutos hacia arriba | Decir menos minutos de los que faltan |
| `DemasiadosIntentosError` nunca pide menos de 1 segundo ni de 1 minuto | Un `Retry-After` en cero o negativo |
| Con el email bloqueado no se llama a `verificarContrasena` | Verificar la contraseña antes de mirar el límite |
| El login y el alta de usuarios aceptan 254 caracteres y no más | Quitar el tope de largo y guardar claves enormes |
| Cambiar la contraseña desbloquea | No borrar la cuenta al cambiarla |
| Cambiar otro dato, o un cambio rechazado, no desbloquea | Borrar la cuenta en cualquier edición o antes de confirmar |
| Una cuenta vencida no bloquea aunque haya otra vigente guardada antes | Confiar solo en la limpieza por orden de inserción |
| Si el reloj retrocede, el bloqueo no pasa de 15 minutos | Calcular la espera con el vencimiento viejo |
| El login de la web muestra el mensaje del 429 | Un aviso genérico |

## Tarea 1: el límite

- [x] Tests de la API en rojo por el motivo correcto.
- [x] El contador de intentos, el error y su uso en el login.
- [x] Tests de la API en verde.
- [x] Test de la web con la respuesta 429.
- [x] `docs/arquitectura backend.md` cuenta el límite, si describe el login.

## Verificación

- [x] `pnpm --filter @studio/api test`, `pnpm --filter @studio/web test` y `pnpm typecheck` pasan.
