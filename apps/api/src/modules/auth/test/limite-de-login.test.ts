import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, AHORA, RECEPCION, crearAppDeTest, crearUsuarioDeTest, relojFijo } from '../../../../test/app.ts';
import { levantarBaseDeTest, type BaseDeTest } from '../../../../test/db.ts';

let base: BaseDeTest;
let app: FastifyInstance;
let momento: Date;

beforeAll(async () => {
  base = await levantarBaseDeTest();
});

afterAll(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  momento = AHORA;
  app = await crearAppDeTest({ reloj: () => relojFijo(momento)() });
});

afterEach(async () => {
  await app.close();
});

function pasaron(minutos: number, segundos = 0): void {
  momento = new Date(AHORA.getTime() + (minutos * 60 + segundos) * 1000);
}

function pedirLogin(email: string, password: string) {
  return app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
}

async function fallar(veces: number, email = 'ana@estudio.test'): Promise<number[]> {
  const estados: number[] = [];
  for (let intento = 0; intento < veces; intento += 1) {
    estados.push((await pedirLogin(email, 'clave-equivocada')).statusCode);
  }
  return estados;
}

function respuestaCompleta(respuesta: Awaited<ReturnType<typeof pedirLogin>>) {
  return {
    estado: respuesta.statusCode,
    cuerpo: respuesta.json(),
    reintentarEn: respuesta.headers['retry-after'],
    cookies: respuesta.cookies.length,
  };
}

function bloqueado(minutos: string, segundos: string) {
  return {
    estado: 429,
    cuerpo: {
      error: `Demasiados intentos fallidos. Probá de nuevo en ${minutos}.`,
      codigo: 'DEMASIADOS_INTENTOS',
    },
    reintentarEn: segundos,
    cookies: 0,
  };
}

const DIEZ_RECHAZOS = [401, 401, 401, 401, 401, 401, 401, 401, 401, 401];

describe('el límite de intentos de login', () => {
  beforeEach(async () => {
    await crearUsuarioDeTest(ADMIN);
  });

  it('después de 10 fallos responde 429 aunque la contraseña sea la correcta', async () => {
    expect(await fallar(10)).toEqual(DIEZ_RECHAZOS);

    const conClaveMala = await pedirLogin('ana@estudio.test', 'clave-equivocada');
    const conClaveBuena = await pedirLogin('ana@estudio.test', 'clave-de-ana-1');

    expect(respuestaCompleta(conClaveMala)).toEqual(bloqueado('15 minutos', '900'));
    expect(respuestaCompleta(conClaveBuena)).toEqual(bloqueado('15 minutos', '900'));
  });

  it('se puede entrar a los 15 minutos del primer fallo, y los intentos bloqueados no lo alargan', async () => {
    await fallar(1);
    pasaron(5);
    await fallar(9);

    pasaron(14, 0.5);
    const casi = await pedirLogin('ana@estudio.test', 'clave-de-ana-1');
    pasaron(15);
    const despues = await pedirLogin('ana@estudio.test', 'clave-de-ana-1');

    expect(respuestaCompleta(casi)).toEqual(bloqueado('1 minuto', '60'));
    expect(despues.statusCode).toBe(200);
  });

  it('un login correcto después de 9 fallos vuelve la cuenta a cero', async () => {
    await fallar(9);
    const correcto = await pedirLogin('ana@estudio.test', 'clave-de-ana-1');

    expect(correcto.statusCode).toBe(200);
    expect(await fallar(11)).toEqual([...DIEZ_RECHAZOS, 429]);
  });

  it('bloquear un email no impide entrar con otro', async () => {
    await crearUsuarioDeTest(RECEPCION);
    await fallar(10);

    expect((await pedirLogin('rita@estudio.test', 'clave-de-rita-1')).statusCode).toBe(200);
  });

  it('un email que no existe se bloquea igual', async () => {
    expect(await fallar(10, 'nadie@estudio.test')).toEqual(DIEZ_RECHAZOS);

    const respuesta = await pedirLogin('nadie@estudio.test', 'clave-equivocada');

    expect(respuestaCompleta(respuesta)).toEqual(bloqueado('15 minutos', '900'));
  });

  it('las mayúsculas y los espacios no abren otra cuenta', async () => {
    await fallar(5, 'ANA@estudio.test');
    await fallar(5, '  Ana@Estudio.Test ');

    const respuesta = await pedirLogin('ana@estudio.test', 'clave-de-ana-1');

    expect(respuestaCompleta(respuesta)).toEqual(bloqueado('15 minutos', '900'));
  });

  it('de 15 pedidos simultáneos, 10 responden 401 y 5 responden 429', async () => {
    const respuestas = await Promise.all(
      Array.from({ length: 15 }, () => pedirLogin('ana@estudio.test', 'clave-equivocada')),
    );

    expect(respuestas.map((respuesta) => respuesta.statusCode).toSorted()).toEqual([
      ...DIEZ_RECHAZOS,
      429,
      429,
      429,
      429,
      429,
    ]);
  });

  it('un intento que termina en 500 no cuenta', async () => {
    await fallar(9);
    await base.db.execute(sql`alter table sesion_usuario add constraint sin_altas check (false) not valid`);
    let caido: Awaited<ReturnType<typeof pedirLogin>>;
    try {
      caido = await pedirLogin('ana@estudio.test', 'clave-de-ana-1');
    } finally {
      await base.db.execute(sql`alter table sesion_usuario drop constraint sin_altas`);
    }

    expect(caido.statusCode).toBe(500);
    expect(await fallar(2)).toEqual([401, 429]);
  });
});
