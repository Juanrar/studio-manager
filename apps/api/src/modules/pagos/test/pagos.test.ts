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
import { alumno, asistencia, cambioEstadoAlumno, pago } from '../../../db/schema.ts';
import { levantarBaseDeTest, type BaseDeTest } from '../../../../test/db.ts';
import {
  crearAlumnoDeTest,
  crearClaseDeTest,
  crearHorarioDeTest,
  crearPackDeTest,
  crearProfesorDeTest,
} from '../../../../test/fabricas.ts';
import { actualizarAlumno } from '../../alumnos/alumnos.service.ts';
import { actualizarPack } from '../../packs/packs.service.ts';

let base: BaseDeTest;
let app: FastifyInstance;
let cookieAdmin: string;
let cookieRecepcion: string;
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
  await crearUsuarioDeTest(ADMIN);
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
