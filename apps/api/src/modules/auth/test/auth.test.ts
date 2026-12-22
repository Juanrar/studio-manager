import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADMIN,
  AHORA,
  RECEPCION,
  crearAppDeTest,
  crearUsuarioDeTest,
  loguear,
  relojFijo,
} from '../../../../test/app.ts';
import { esperarConsultasBloqueadas } from '../../../../test/bloqueos.ts';
import { levantarBaseDeTest, type BaseDeTest } from '../../../../test/db.ts';
import { sesionUsuario, usuario } from '../../../db/schema.ts';
import { hashearContrasena } from '../../../lib/contrasenas.ts';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await levantarBaseDeTest();
});

afterAll(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  app = await crearAppDeTest();
});

afterEach(async () => {
  await app.close();
});

const ADMIN_PUBLICO = {
  id: expect.any(Number),
  nombre: 'Ana Admin',
  email: 'ana@estudio.test',
  rol: 'admin',
  activo: true,
};

describe('POST /api/auth/login', () => {
  it('devuelve el usuario y una cookie que sirve para /api/auth/yo', async () => {
    await crearUsuarioDeTest(ADMIN);

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'Ana@Estudio.test ', password: 'clave-de-ana-1' },
    });

    expect(login.statusCode).toBe(200);
    expect(login.json()).toEqual(ADMIN_PUBLICO);
    const cookie = login.cookies.find((c) => c.name === 'sid');
    expect(cookie).toEqual({
      name: 'sid',
      value: expect.any(String),
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
      expires: new Date('2026-03-17T15:00:00Z'),
    });

    const yo = await app.inject({
      method: 'GET',
      url: '/api/auth/yo',
      headers: { cookie: `sid=${cookie?.value}` },
    });
    expect(yo.statusCode).toBe(200);
    expect(yo.json()).toEqual(ADMIN_PUBLICO);
  });

  it.each([
    ['el email no existe', 'nadie@estudio.test', 'clave-de-ana-1'],
    ['la contraseña es incorrecta', 'ana@estudio.test', 'clave-equivocada'],
  ])('responde 401 con el mismo mensaje cuando %s', async (_caso, email, password) => {
    await crearUsuarioDeTest(ADMIN);

    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email, password },
    });

    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: 'Email o contraseña incorrectos' });
    expect(respuesta.cookies).toEqual([]);
  });

  it('rechaza a un usuario desactivado aunque la contraseña sea correcta', async () => {
    const creado = await crearUsuarioDeTest(ADMIN);
    await base.db.update(usuario).set({ activo: false }).where(eq(usuario.id, creado.id));

    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: ADMIN.email, password: ADMIN.password },
    });

    expect(respuesta.statusCode).toBe(401);
  });
});

describe('la cookie de sesión en producción', () => {
  async function levantarEnProduccion() {
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const { crearAppDeTest: crearApp } = await import('../../../../test/app.ts');
    const { levantarBaseDeTest: levantarBase } = await import('../../../../test/db.ts');
    vi.unstubAllEnvs();
    return { app: await crearApp(), base: await levantarBase() };
  }

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('sale con Secure', async () => {
    await crearUsuarioDeTest(ADMIN);
    const produccion = await levantarEnProduccion();

    const login = await produccion.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'ana@estudio.test', password: 'clave-de-ana-1' },
    });
    await produccion.app.close();
    await produccion.base.cerrar();

    expect(login.statusCode).toBe(200);
    expect(login.cookies).toEqual([
      {
        name: 'sid',
        value: expect.any(String),
        path: '/',
        expires: new Date('2026-03-17T15:00:00Z'),
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
      },
    ]);
  });
});

function pedirLoginDeRita() {
  return app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 'rita@estudio.test', password: 'clave-de-rita-1' },
  });
}

describe('un login en curso mientras cambia el usuario', () => {
  it('si la contraseña cambió mientras la verificaba, responde 401 y no deja ninguna sesión', async () => {
    const rita = await crearUsuarioDeTest(RECEPCION);
    const passwordHash = await hashearContrasena('clave-nueva-de-rita');
    let login: ReturnType<typeof pedirLoginDeRita> | undefined;

    await base.db.transaction(async (cambio) => {
      await cambio.update(usuario).set({ passwordHash }).where(eq(usuario.id, rita.id));
      login = pedirLoginDeRita();
      await Promise.race([login, esperarConsultasBloqueadas()]);
    });
    const respuesta = await login!;

    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: 'Email o contraseña incorrectos' });
    expect(respuesta.cookies).toEqual([]);
    expect(await base.db.select().from(sesionUsuario)).toEqual([]);
  });

  it('si lo dieron de baja mientras la verificaba, responde 401 y reactivarlo no revive ninguna sesión', async () => {
    const rita = await crearUsuarioDeTest(RECEPCION);
    let login: ReturnType<typeof pedirLoginDeRita> | undefined;

    await base.db.transaction(async (baja) => {
      await baja.update(usuario).set({ activo: false }).where(eq(usuario.id, rita.id));
      login = pedirLoginDeRita();
      await Promise.race([login, esperarConsultasBloqueadas()]);
    });
    const respuesta = await login!;
    await base.db.update(usuario).set({ activo: true }).where(eq(usuario.id, rita.id));

    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: 'Email o contraseña incorrectos' });
    expect(respuesta.cookies).toEqual([]);
    expect(await base.db.select().from(sesionUsuario)).toEqual([]);
  });
});

describe('un cambio de contraseña mientras el login crea la sesión', () => {
  it('espera a que el login termine, y así encuentra la sesión para borrarla', async () => {
    const rita = await crearUsuarioDeTest(RECEPCION);
    const passwordHash = await hashearContrasena('clave-nueva-de-rita');
    let login: ReturnType<typeof loguear> | undefined;

    await base.db.transaction(async (test) => {
      await test.execute(sql`lock table sesion_usuario in share mode`);
      login = loguear(app, 'rita@estudio.test', 'clave-de-rita-1');
      await esperarConsultasBloqueadas();

      const cambio = base.db.transaction(async (tx) => {
        await tx.execute(sql`set local lock_timeout = '50ms'`);
        await tx.update(usuario).set({ passwordHash }).where(eq(usuario.id, rita.id));
      });

      await expect(cambio).rejects.toMatchObject({ cause: { code: '55P03' } });
    });

    await expect(login).resolves.toMatch(/^sid=/);
  });

  it('el cambio hecho desde la API responde 200 y no deja viva la sesión de ese login', async () => {
    const rita = await crearUsuarioDeTest(RECEPCION);
    await crearUsuarioDeTest(ADMIN);
    const cookieDeAna = await loguear(app, 'ana@estudio.test', 'clave-de-ana-1');
    function pedirCambioDeContrasena() {
      return app.inject({
        method: 'PATCH',
        url: `/api/usuarios/${rita.id}`,
        headers: { cookie: cookieDeAna },
        payload: { password: 'clave-nueva-de-rita' },
      });
    }
    let login: ReturnType<typeof pedirLoginDeRita> | undefined;
    let cambio: ReturnType<typeof pedirCambioDeContrasena> | undefined;

    await base.db.transaction(async (test) => {
      await test.execute(sql`lock table sesion_usuario in share mode`);
      login = pedirLoginDeRita();
      await esperarConsultasBloqueadas(1);
      cambio = pedirCambioDeContrasena();
      await esperarConsultasBloqueadas(2);
    });
    const respuestas = await Promise.all([login!, cambio!]);

    expect(respuestas.map((respuesta) => respuesta.statusCode)).toEqual([200, 200]);
    expect(
      await base.db.select().from(sesionUsuario).where(eq(sesionUsuario.usuarioId, rita.id)),
    ).toEqual([]);
  });
});

describe('sesión', () => {
  it('después del logout la misma cookie ya no sirve', async () => {
    await crearUsuarioDeTest(ADMIN);
    const cookie = await loguear(app, ADMIN.email, ADMIN.password);

    const logout = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie } });
    expect(logout.statusCode).toBe(204);

    const yo = await app.inject({ method: 'GET', url: '/api/auth/yo', headers: { cookie } });
    expect(yo.statusCode).toBe(401);
  });

  it('vence a los 7 días del login', async () => {
    await crearUsuarioDeTest(ADMIN);
    const cookie = await loguear(app, ADMIN.email, ADMIN.password);

    const sieteDiasYUnMinutoDespues = new Date(AHORA.getTime() + (7 * 24 * 60 + 1) * 60 * 1000);
    const appMasTarde = await crearAppDeTest({ reloj: relojFijo(sieteDiasYUnMinutoDespues) });
    const yo = await appMasTarde.inject({ method: 'GET', url: '/api/auth/yo', headers: { cookie } });
    await appMasTarde.close();

    expect(yo.statusCode).toBe(401);
  });
});
