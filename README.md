# Studio Manager

Sistema de gestión para un estudio de danza. Lo usa el personal del estudio: administradores y recepción.

## Requisitos

- Node 22 o superior
- pnpm 9 o superior
- Docker

## Cómo levantarlo

```bash
pnpm install
cp .env.example apps/api/.env
pnpm dev
```

`pnpm dev` levanta Postgres, espera a que acepte conexiones y arranca la API y el frontend. El frontend queda en `http://localhost:5173` y la API en `http://localhost:3000`. Para verificar: `curl http://localhost:3000/api/health`.

Ctrl+C corta la API y el frontend. Postgres sigue corriendo hasta `pnpm db:down`.

La primera vez, con `pnpm dev` corriendo, en otra terminal:

```bash
pnpm --filter @studio/api db:migrate
pnpm --filter @studio/api db:seed
ADMIN_PASSWORD='una-clave-larga' pnpm --filter @studio/api usuario:admin admin@tuestudio.com "Nombre del admin"
```

`db:seed` carga los packs iniciales. `usuario:admin` crea el primer usuario admin; la contraseña va por variable de entorno para que no quede en el historial de la terminal.

## Producción

En el servidor, `apps/api/.env` no puede quedar con los valores de `.env.example`. Hay que cambiar tres:

- `NODE_ENV=production`. Con ese valor, la cookie de sesión sale con `Secure` y el navegador la manda solo por HTTPS.
- `SESSION_SECRET`, con un valor propio. La API firma la cookie con él, y el de `.env.example` es público. En producción, la API no arranca con ese valor. Este comando genera uno:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

- `DATABASE_URL`, con la base de producción y una clave propia. El usuario y la clave `studio:studio` del ejemplo son públicos.

El `docker-compose.yml` del repositorio es para desarrollo: publica Postgres en el puerto 5433 con esa clave. No se usa en el servidor.

La API sirve el frontend compilado, así la app corre en un solo proceso:

```bash
pnpm build
WEB_DIST=../web/dist pnpm start
```

`WEB_DIST` es relativa a `apps/api`.

La API atiende por HTTP en el puerto 3000 y no maneja certificados. Adelante va un proxy con HTTPS que le pase los pedidos a `http://127.0.0.1:3000`. El personal entra por la dirección `https://` del proxy: por `http://` el navegador no guarda la cookie y no se puede iniciar sesión. El puerto 3000 no se abre a internet.

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Levanta Postgres, la API y el frontend |
| `pnpm test` | Corre los tests de todos los paquetes |
| `pnpm typecheck` | Verifica los tipos |
| `pnpm db:up` | Levanta Postgres en el puerto 5433 |
| `pnpm db:down` | Apaga Postgres |
| `pnpm dev:web` | Levanta el frontend en el puerto 5173 |
| `pnpm build` | Compila el frontend en `apps/web/dist` |
| `pnpm start` | Levanta la API (con `WEB_DIST`, también sirve el frontend) |

## Documentación

- [Arquitectura general](docs/arquitectura%20general.md)
- [Arquitectura del backend](docs/arquitectura%20backend.md)
- [Estructura de base de datos](docs/estructura%20de%20base%20de%20datos.md)
- [Features](docs/features/index.md)
