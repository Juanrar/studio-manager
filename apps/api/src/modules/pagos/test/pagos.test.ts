import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Alumno, Pack, UsuarioPublico } from '@studio/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
import { db } from '../../../db/client.ts';
import { alumno, asistencia, cambioEstadoAlumno, pack, pago } from '../../../db/schema.ts';
import { levantarBaseDeTest, type BaseDeTest } from '../../../../test/db.ts';
import {
  crearAlumnoDeTest,
  crearClaseDeTest,
  crearHorarioDeTest,
  crearPackDeTest,
  crearProfesorDeTest,
} from '../../../../test/fabricas.ts';
import { actualizarAlumno } from '../../alumnos/alumnos.service.ts';
import { darDeBajaPorNoComprar } from '../../alumnos/baja-automatica.service.ts';
import { actualizarPack } from '../../packs/packs.service.ts';
import { anularPago, registrarPago as cobrar } from '../pagos.service.ts';

let base: BaseDeTest;
let app: FastifyInstance;
let cookieAdmin: string;
let cookieRecepcion: string;
let admin: UsuarioPublico;
let recepcion: UsuarioPublico;
let martina: Alumno;
let packX8: Pack;

beforeAll(async () => {
  base = await levantarBaseDeTest();
});

afterAll(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  app = await crearAppDeTest();
  admin = await crearUsuarioDeTest(ADMIN);
  recepcion = await crearUsuarioDeTest(RECEPCION);
  cookieAdmin = await loguear(app, ADMIN.email, ADMIN.password);
  cookieRecepcion = await loguear(app, RECEPCION.email, RECEPCION.password);
  martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
  packX8 = await crearPackDeTest({ nombre: 'Pack x8', cantidadClases: 8, precio: 9600 });
});

afterEach(async () => {
  await app.close();
});

function registrarPago(datos: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: '/api/pagos', payload: datos, headers: { cookie: cookieRecepcion } });
}

async function pagosDeMartina(appConsulta: FastifyInstance = app, cookie: string = cookieRecepcion) {
  const respuesta = await appConsulta.inject({
    method: 'GET',
    url: `/api/pagos?alumnoId=${martina.id}`,
    headers: { cookie },
  });
  expect(respuesta.statusCode).toBe(200);
  return respuesta.json().items;
}

describe('POST /api/pagos', () => {
  it('copia precio y clases del pack, vence en un mes y guarda quién cobró', async () => {
    const respuesta = await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' });

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      alumnoId: martina.id,
      pack: { id: packX8.id, nombre: 'Pack x8' },
      cantidadClases: 8,
      clasesUsadas: 0,
      clasesRestantes: 8,
      monto: 9600,
      medio: 'efectivo',
      fecha: '2026-03-10T15:00:00.000Z',
      venceEl: '2026-04-10',
      vencido: false,
      anulado: false,
      motivoAnulacion: null,
      registradoPor: { id: recepcion.id, nombre: 'Rita Recepción' },
    });
  });

  it('un aumento de precio del pack no cambia los pagos ya hechos', async () => {
    await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'transferencia' });

    await app.inject({
      method: 'PATCH',
      url: `/api/packs/${packX8.id}`,
      payload: { precio: 12_000, cantidadClases: 10 },
      headers: { cookie: cookieAdmin },
    });

    const [pago] = await pagosDeMartina();
    expect(pago).toMatchObject({ monto: 9600, cantidadClases: 8 });
  });

  it('un id fuera de tope en el cuerpo o en la consulta responde 400 con el campo', async () => {
    const cobro = await registrarPago({ alumnoId: 99999999999999999999, packId: packX8.id, medio: 'efectivo' });
    const consulta = await app.inject({
      method: 'GET',
      url: '/api/pagos?alumnoId=99999999999999999999',
      headers: { cookie: cookieRecepcion },
    });

    expect(cobro.statusCode).toBe(400);
    expect(cobro.json()).toEqual({
      error: 'Datos inválidos',
      detalles: [{ campo: 'alumnoId', mensaje: 'El id va de 1 a 9007199254740991' }],
    });
    expect(consulta.statusCode).toBe(400);
    expect(consulta.json()).toEqual({
      error: 'Datos inválidos',
      detalles: [{ campo: 'alumnoId', mensaje: 'El id va de 1 a 9007199254740991' }],
    });
  });

  it('responde 422 si el pack está dado de baja', async () => {
    await actualizarPack(packX8.id, { activo: false });

    const respuesta = await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'El pack Pack x8 ya no se vende' });
  });

  it('un alumno dado de baja puede comprar y queda activo de nuevo, con la reactivación a nombre de quien cobró', async () => {
    await actualizarAlumno(martina.id, { activo: false }, recepcion.id, new Date('2026-03-01T15:00:00Z'));

    const respuesta = await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' });

    expect(respuesta.statusCode).toBe(201);
    const [fila] = await base.db.select().from(alumno).where(eq(alumno.id, martina.id));
    expect(fila?.activo).toBe(true);
    const cambios = await base.db
      .select({ activo: cambioEstadoAlumno.activo, registradoPor: cambioEstadoAlumno.registradoPor, registradoEn: cambioEstadoAlumno.registradoEn })
      .from(cambioEstadoAlumno)
      .orderBy(cambioEstadoAlumno.id);
    expect(cambios).toEqual([
      { activo: false, registradoPor: recepcion.id, registradoEn: new Date('2026-03-01T15:00:00Z') },
      { activo: true, registradoPor: recepcion.id, registradoEn: AHORA },
    ]);
  });

  it('un alumno activo que compra no genera cambios de estado', async () => {
    await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' });

    expect(await base.db.select().from(cambioEstadoAlumno)).toEqual([]);
  });

  it('dos compras de Martina que se cruzan terminan las dos bien', async () => {
    const comprar = () => registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' });
    let primera: ReturnType<typeof comprar> | undefined;
    let segunda: ReturnType<typeof comprar> | undefined;

    await db.transaction(async (test) => {
      await test.select({ id: alumno.id }).from(alumno).where(eq(alumno.id, martina.id)).for('key share');
      primera = comprar();
      await esperarConsultasBloqueadas(1);
      segunda = comprar();
      await esperarConsultasBloqueadas(2);
    });

    const respuestas = [await primera!, await segunda!];
    expect(respuestas.map((respuesta) => respuesta.statusCode)).toEqual([201, 201]);
    const pagoDeMartina = (id: number) => ({
      id,
      alumnoId: martina.id,
      pack: { id: packX8.id, nombre: 'Pack x8' },
      cantidadClases: 8,
      clasesUsadas: 0,
      clasesRestantes: 8,
      monto: 9600,
      medio: 'efectivo',
      fecha: '2026-03-10T15:00:00.000Z',
      venceEl: '2026-04-10',
      vencido: false,
      anulado: false,
      motivoAnulacion: null,
      registradoPor: { id: recepcion.id, nombre: 'Rita Recepción' },
    });
    const [idMayor, idMenor] = respuestas.map((respuesta) => respuesta.json().id as number).sort((a, b) => b - a);
    expect(await pagosDeMartina()).toEqual([pagoDeMartina(idMayor!), pagoDeMartina(idMenor!)]);
    expect(await base.db.select().from(cambioEstadoAlumno)).toEqual([]);
  });
});

describe('vencimiento', () => {
  it.each([
    ['el día del vencimiento sigue vigente', '2026-04-10T15:00:00Z', false],
    ['al día siguiente está vencido', '2026-04-11T15:00:00Z', true],
  ])('%s', async (_caso, momento, vencido) => {
    await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' });

    const appMasTarde = await crearAppDeTest({ reloj: relojFijo(new Date(momento)) });
    const cookieMasTarde = await loguear(appMasTarde, RECEPCION.email, RECEPCION.password);
    const [pago] = await pagosDeMartina(appMasTarde, cookieMasTarde);
    await appMasTarde.close();

    expect(pago.vencido).toBe(vencido);
  });

  it('solo admin lo extiende, y nunca a una fecha anterior a la compra', async () => {
    const pago = (await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' })).json();
    const extender = (cookie: string, venceEl: string) =>
      app.inject({
        method: 'PATCH',
        url: `/api/pagos/${pago.id}/vencimiento`,
        payload: { venceEl },
        headers: { cookie },
      });

    const comoRecepcion = await extender(cookieRecepcion, '2026-04-30');
    const antesDeLaCompra = await extender(cookieAdmin, '2026-03-01');
    const valido = await extender(cookieAdmin, '2026-04-30');

    expect(comoRecepcion.statusCode).toBe(403);
    expect(antesDeLaCompra.statusCode).toBe(422);
    expect(antesDeLaCompra.json()).toEqual({
      error: 'El vencimiento tiene que ser posterior a la compra (2026-03-10)',
    });
    expect(valido.json().venceEl).toBe('2026-04-30');
  });

  describe('con Martina anotada el 31 de marzo con ese pago', () => {
    let pagoId: number;

    beforeEach(async () => {
      const erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
      const hipHop = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2 });
      const clase = await crearClaseDeTest(hipHop.id, '2026-03-31');
      pagoId = (await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' })).json().id;
      const anotada = await app.inject({
        method: 'POST',
        url: `/api/clases/${clase.id}/asistencias`,
        payload: { alumnoId: martina.id },
        headers: { cookie: cookieRecepcion },
      });
      expect(anotada.statusCode).toBe(201);
    });

    function pagoAnotado(venceEl: string) {
      return {
        id: pagoId,
        alumnoId: martina.id,
        pack: { id: packX8.id, nombre: 'Pack x8' },
        cantidadClases: 8,
        clasesUsadas: 1,
        clasesRestantes: 7,
        monto: 9600,
        medio: 'efectivo',
        fecha: '2026-03-10T15:00:00.000Z',
        venceEl,
        vencido: false,
        anulado: false,
        motivoAnulacion: null,
        registradoPor: { id: recepcion.id, nombre: 'Rita Recepción' },
      };
    }

    function extender(venceEl: string) {
      return app.inject({
        method: 'PATCH',
        url: `/api/pagos/${pagoId}/vencimiento`,
        payload: { venceEl },
        headers: { cookie: cookieAdmin },
      });
    }

    it('pasar el vencimiento al 20 de marzo responde 422 y no lo cambia', async () => {
      const respuesta = await extender('2026-03-20');

      expect(respuesta.statusCode).toBe(422);
      expect(respuesta.json()).toEqual({
        error: 'El pago tiene una clase anotada el 2026-03-31: el vencimiento no puede ser anterior',
      });
      expect(await pagosDeMartina()).toEqual([pagoAnotado('2026-04-10')]);
    });

    it('pasarlo al 31 de marzo, el día de la clase, responde 200', async () => {
      const respuesta = await extender('2026-03-31');

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual(pagoAnotado('2026-03-31'));
    });
  });

  it('acortarlo al 20 de marzo mientras se anota a Martina el 31 deja el vencimiento y rechaza la asistencia', async () => {
    const erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
    const hipHop = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2 });
    const clase = await crearClaseDeTest(hipHop.id, '2026-03-31');
    const pagoId = (await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' })).json().id;
    const acortar = () =>
      app.inject({
        method: 'PATCH',
        url: `/api/pagos/${pagoId}/vencimiento`,
        payload: { venceEl: '2026-03-20' },
        headers: { cookie: cookieAdmin },
      });
    const anotar = () =>
      app.inject({
        method: 'POST',
        url: `/api/clases/${clase.id}/asistencias`,
        payload: { alumnoId: martina.id },
        headers: { cookie: cookieRecepcion },
      });
    let acortado: ReturnType<typeof acortar> | undefined;
    let anotada: ReturnType<typeof anotar> | undefined;

    await db.transaction(async (test) => {
      await test.execute(sql`lock table ${pago} in share mode`);
      acortado = acortar();
      await esperarConsultasBloqueadas(1);
      anotada = anotar();
      await Promise.race([anotada, esperarConsultasBloqueadas(2)]);
    });

    expect((await acortado!).statusCode).toBe(200);
    const respuesta = await anotada!;
    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'Martina García no tiene clases disponibles para el 2026-03-31',
      codigo: 'SIN_CLASES_DISPONIBLES',
    });
    const [guardado] = await pagosDeMartina();
    expect(guardado).toEqual({
      id: pagoId,
      alumnoId: martina.id,
      pack: { id: packX8.id, nombre: 'Pack x8' },
      cantidadClases: 8,
      clasesUsadas: 0,
      clasesRestantes: 8,
      monto: 9600,
      medio: 'efectivo',
      fecha: '2026-03-10T15:00:00.000Z',
      venceEl: '2026-03-20',
      vencido: false,
      anulado: false,
      motivoAnulacion: null,
      registradoPor: { id: recepcion.id, nombre: 'Rita Recepción' },
    });
  });

  it('acortarlo al 20 de marzo mientras se confirma una asistencia del 31 con el pago responde 422 y lo deja', async () => {
    const erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
    const hipHop = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2 });
    const clase = await crearClaseDeTest(hipHop.id, '2026-03-31');
    const pagoId = (await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' })).json().id;
    const acortar = () =>
      app.inject({
        method: 'PATCH',
        url: `/api/pagos/${pagoId}/vencimiento`,
        payload: { venceEl: '2026-03-20' },
        headers: { cookie: cookieAdmin },
      });
    let acortado: ReturnType<typeof acortar> | undefined;

    await db.transaction(async (test) => {
      await test.select({ id: pago.id }).from(pago).where(eq(pago.id, pagoId)).for('update');
      acortado = acortar();
      await esperarConsultasBloqueadas(1);
      await test.insert(asistencia).values({
        claseId: clase.id,
        alumnoId: martina.id,
        pagoId,
        valorClase: 1200,
        porcentajeBp: 5000,
        registradoPor: recepcion.id,
        registradoEn: AHORA,
      });
    });

    const respuesta = await acortado!;
    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'El pago tiene una clase anotada el 2026-03-31: el vencimiento no puede ser anterior',
    });
    expect(await pagosDeMartina()).toEqual([
      {
        id: pagoId,
        alumnoId: martina.id,
        pack: { id: packX8.id, nombre: 'Pack x8' },
        cantidadClases: 8,
        clasesUsadas: 1,
        clasesRestantes: 7,
        monto: 9600,
        medio: 'efectivo',
        fecha: '2026-03-10T15:00:00.000Z',
        venceEl: '2026-04-10',
        vencido: false,
        anulado: false,
        motivoAnulacion: null,
        registradoPor: { id: recepcion.id, nombre: 'Rita Recepción' },
      },
    ]);
  });
});

describe('POST /api/pagos/:id/anular', () => {
  it('marca el pago anulado con su motivo, y anularlo de nuevo responde 422', async () => {
    const pago = (await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' })).json();
    const anular = () =>
      app.inject({
        method: 'POST',
        url: `/api/pagos/${pago.id}/anular`,
        payload: { motivo: 'Se cargó dos veces' },
        headers: { cookie: cookieRecepcion },
      });

    const primera = await anular();
    const segunda = await anular();

    expect(primera.statusCode).toBe(200);
    expect(primera.json()).toMatchObject({ anulado: true, motivoAnulacion: 'Se cargó dos veces' });
    expect(segunda.statusCode).toBe(422);
    expect(segunda.json()).toEqual({ error: 'El pago ya está anulado' });
  });
});

describe('anular el pago que reactivó a Lucía', () => {
  const DIA_DE_LA_BAJA = new Date('2026-03-01T15:00:00Z');
  const DIA_DE_LA_ANULACION = new Date('2026-03-11T15:00:00Z');
  let lucia: Alumno;
  let appDeLaAnulacion: FastifyInstance;
  let cookieDeLaAnulacion: string;

  beforeEach(async () => {
    lucia = await crearAlumnoDeTest({ nombre: 'Lucía', apellido: 'Paz' }, new Date('2026-01-05T15:00:00Z'));
    await actualizarAlumno(lucia.id, { activo: false }, recepcion.id, DIA_DE_LA_BAJA);
    appDeLaAnulacion = await crearAppDeTest({ reloj: relojFijo(DIA_DE_LA_ANULACION) });
    cookieDeLaAnulacion = await loguear(appDeLaAnulacion, ADMIN.email, ADMIN.password);
  });

  afterEach(async () => {
    await appDeLaAnulacion.close();
  });

  async function comprar(alumnoId: number): Promise<number> {
    const respuesta = await registrarPago({ alumnoId, packId: packX8.id, medio: 'efectivo' });
    expect(respuesta.statusCode).toBe(201);
    return respuesta.json().id;
  }

  function anular(pagoId: number) {
    return appDeLaAnulacion.inject({
      method: 'POST',
      url: `/api/pagos/${pagoId}/anular`,
      payload: { motivo: 'Se cargó a la alumna equivocada' },
      headers: { cookie: cookieDeLaAnulacion },
    });
  }

  async function estadoDe(alumnoId: number) {
    const [fila] = await base.db.select({ activo: alumno.activo }).from(alumno).where(eq(alumno.id, alumnoId));
    const cambios = await base.db
      .select({ activo: cambioEstadoAlumno.activo, registradoPor: cambioEstadoAlumno.registradoPor, registradoEn: cambioEstadoAlumno.registradoEn })
      .from(cambioEstadoAlumno)
      .where(eq(cambioEstadoAlumno.alumnoId, alumnoId))
      .orderBy(cambioEstadoAlumno.id);
    return { activo: fila!.activo, cambios };
  }

  const bajaYReactivacion = () => [
    { activo: false, registradoPor: recepcion.id, registradoEn: DIA_DE_LA_BAJA },
    { activo: true, registradoPor: recepcion.id, registradoEn: AHORA },
  ];

  it('la deja inactiva, con el cambio de estado a nombre de quien anuló', async () => {
    const pagoId = await comprar(lucia.id);

    const respuesta = await anular(pagoId);

    expect(respuesta.statusCode).toBe(200);
    expect(await estadoDe(lucia.id)).toEqual({
      activo: false,
      cambios: [...bajaYReactivacion(), { activo: false, registradoPor: admin.id, registradoEn: DIA_DE_LA_ANULACION }],
    });
  });

  it('si después compró otro pack, anular el primero la deja activa', async () => {
    const primero = await comprar(lucia.id);
    await comprar(lucia.id);

    const respuesta = await anular(primero);

    expect(respuesta.statusCode).toBe(200);
    expect(await estadoDe(lucia.id)).toEqual({ activo: true, cambios: bajaYReactivacion() });
  });

  it('si la baja automática ya la dio de baja, anularlo no agrega otra baja', async () => {
    const pagoId = await comprar(lucia.id);
    const DIA_DE_LA_BAJA_AUTOMATICA = new Date('2026-05-10T15:00:00Z');
    const dadas = await darDeBajaPorNoComprar(DIA_DE_LA_BAJA_AUTOMATICA, '2026-05-10');
    expect(new Set(dadas)).toEqual(new Set([martina.id, lucia.id]));
    const appDeMayo = await crearAppDeTest({ reloj: relojFijo(new Date('2026-05-11T15:00:00Z')) });
    const cookieDeMayo = await loguear(appDeMayo, ADMIN.email, ADMIN.password);

    const respuesta = await appDeMayo.inject({
      method: 'POST',
      url: `/api/pagos/${pagoId}/anular`,
      payload: { motivo: 'Se cargó a la alumna equivocada' },
      headers: { cookie: cookieDeMayo },
    });
    await appDeMayo.close();

    expect(respuesta.statusCode).toBe(200);
    expect(await estadoDe(lucia.id)).toEqual({
      activo: false,
      cambios: [...bajaYReactivacion(), { activo: false, registradoPor: null, registradoEn: DIA_DE_LA_BAJA_AUTOMATICA }],
    });
  });

  it('anular el segundo pack y después el que la reactivó la deja inactiva', async () => {
    const primero = await comprar(lucia.id);
    const segundo = await comprar(lucia.id);
    expect((await anular(segundo)).statusCode).toBe(200);

    const respuesta = await anular(primero);

    expect(respuesta.statusCode).toBe(200);
    expect(await estadoDe(lucia.id)).toEqual({
      activo: false,
      cambios: [...bajaYReactivacion(), { activo: false, registradoPor: admin.id, registradoEn: DIA_DE_LA_ANULACION }],
    });
  });

  it('anular un pago de Martina, que ya estaba activa, no cambia su estado', async () => {
    const pagoId = await comprar(martina.id);

    const respuesta = await anular(pagoId);

    expect(respuesta.statusCode).toBe(200);
    expect(await estadoDe(martina.id)).toEqual({ activo: true, cambios: [] });
  });

  it('anular el primero mientras compra otro pack la deja activa', async () => {
    const primero = await comprar(lucia.id);
    let segundo: ReturnType<typeof registrarPago> | undefined;
    let anulado: ReturnType<typeof anular> | undefined;

    await db.transaction(async (test) => {
      await test.select({ id: pack.id }).from(pack).where(eq(pack.id, packX8.id)).for('update');
      segundo = registrarPago({ alumnoId: lucia.id, packId: packX8.id, medio: 'efectivo' });
      await esperarConsultasBloqueadas(1);
      anulado = anular(primero);
      await Promise.race([anulado, esperarConsultasBloqueadas(2)]);
    });

    expect((await segundo!).statusCode).toBe(201);
    expect((await anulado!).statusCode).toBe(200);
    expect(await estadoDe(lucia.id)).toEqual({ activo: true, cambios: bajaYReactivacion() });
  });
});

describe('GET /api/pagos/compras-de-hoy', () => {
  const AYER_A_LAS_23_30 = new Date('2026-03-10T02:30:00Z');
  const HOY_A_LAS_00_10 = new Date('2026-03-10T03:10:00Z');
  const HOY_A_LAS_10 = new Date('2026-03-10T13:00:00Z');
  const HOY_A_LAS_11 = new Date('2026-03-10T14:00:00Z');
  let lucia: Alumno;
  let packX4: Pack;

  beforeEach(async () => {
    lucia = await crearAlumnoDeTest({ nombre: 'Lucía', apellido: 'Paz' });
    packX4 = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
  });

  async function comprado(alumnoId: number, packId: number, medio: 'efectivo' | 'transferencia', momento: Date) {
    const dia = momento === AYER_A_LAS_23_30 ? '2026-03-09' : '2026-03-10';
    return (await cobrar({ alumnoId, packId, medio }, recepcion.id, momento, dia)).id;
  }

  async function cargarCompras() {
    const deLasOnce = await comprado(lucia.id, packX4.id, 'transferencia', HOY_A_LAS_11);
    await comprado(martina.id, packX8.id, 'efectivo', AYER_A_LAS_23_30);
    const deMedianoche = await comprado(martina.id, packX8.id, 'efectivo', HOY_A_LAS_00_10);
    const anulada = await comprado(lucia.id, packX8.id, 'efectivo', HOY_A_LAS_10);
    await anularPago(anulada, 'Se cargó dos veces', recepcion.id, AHORA, '2026-03-10');
    return { deLasOnce, deMedianoche };
  }

  function itemsEsperados({ deLasOnce, deMedianoche }: { deLasOnce: number; deMedianoche: number }) {
    return [
      {
        id: deLasOnce,
        alumno: { id: lucia.id, nombre: 'Lucía', apellido: 'Paz' },
        pack: 'Pack x4',
        monto: 5200,
        medio: 'transferencia',
        fecha: '2026-03-10T14:00:00.000Z',
      },
      {
        id: deMedianoche,
        alumno: { id: martina.id, nombre: 'Martina', apellido: 'García' },
        pack: 'Pack x8',
        monto: 9600,
        medio: 'efectivo',
        fecha: '2026-03-10T03:10:00.000Z',
      },
    ];
  }

  function consultar(cookie?: string) {
    return app.inject({
      method: 'GET',
      url: '/api/pagos/compras-de-hoy',
      headers: cookie === undefined ? {} : { cookie },
    });
  }

  it('salen de la más nueva a la más vieja, sin las anuladas ni las de otro día', async () => {
    const compras = await cargarCompras();

    const respuesta = await consultar(cookieRecepcion);

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ total: null, items: itemsEsperados(compras) });
  });

  it('el administrador recibe el total y recepción recibe total null', async () => {
    const compras = await cargarCompras();

    const comoAdmin = await consultar(cookieAdmin);
    const comoRecepcion = await consultar(cookieRecepcion);

    expect(comoAdmin.statusCode).toBe(200);
    expect(comoAdmin.json()).toEqual({ total: 14_800, items: itemsEsperados(compras) });
    expect(comoRecepcion.statusCode).toBe(200);
    expect(comoRecepcion.json()).toEqual({ total: null, items: itemsEsperados(compras) });
  });

  it('sin sesión responde 401', async () => {
    const respuesta = await consultar();

    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: 'Tenés que iniciar sesión' });
  });
});
