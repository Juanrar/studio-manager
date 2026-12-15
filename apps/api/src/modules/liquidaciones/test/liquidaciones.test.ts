import type { FastifyInstance } from 'fastify';
import type { Alumno, Asistencia, Pack, Profesor, UsuarioPublico } from '@studio/shared';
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
import { levantarBaseDeTest, type BaseDeTest } from '../../../../test/db.ts';
import {
  crearAlumnoDeTest,
  crearClaseDeTest,
  crearHorarioDeTest,
  type ClaseDeTest,
  crearPackDeTest,
  crearProfesorDeTest,
} from '../../../../test/fabricas.ts';
import { hoyEnEstudio } from '../../../lib/fechas.ts';
import { registrarAsistencia } from '../../asistencias/asistencias.service.ts';
import { actualizarHorario, listarHorarios } from '../../horarios/horarios.service.ts';
import { registrarPago } from '../../pagos/pagos.service.ts';

const CINCO_DE_ABRIL = new Date('2026-04-05T15:00:00Z');

let base: BaseDeTest;
let app: FastifyInstance;
let cookieAdmin: string;
let recepcion: UsuarioPublico;
let erik: Profesor;
let iaru: Profesor;
let martina: Alumno;
let joaquin: Alumno;
let packX4: Pack;
let claseSuelta: Pack;
let clase3DeMarzo: ClaseDeTest;
let clase10DeMarzo: ClaseDeTest;
let asistenciaDeMartinaEl10: Asistencia;

beforeAll(async () => {
  base = await levantarBaseDeTest();
});

afterAll(async () => {
  await base.cerrar();
});

async function pagar(alumno: Alumno, pack: Pack, dia: string, medio: 'efectivo' | 'transferencia' = 'efectivo') {
  return registrarPago({ alumnoId: alumno.id, packId: pack.id, medio }, recepcion.id, new Date(`${dia}T15:00:00Z`), dia);
}

async function asistir(clase: ClaseDeTest, alumno: Alumno) {
  return registrarAsistencia(clase.id, { alumnoId: alumno.id }, recepcion.id, AHORA, '2026-03-10');
}

beforeEach(async () => {
  await base.limpiar();
  app = await crearAppDeTest({ reloj: relojFijo(CINCO_DE_ABRIL) });
  await crearUsuarioDeTest(ADMIN);
  recepcion = await crearUsuarioDeTest(RECEPCION);
  cookieAdmin = await loguear(app, ADMIN.email, ADMIN.password);

  erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata', porcentajeBp: 5000 });
  iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni', porcentajeBp: 6000 });
  const hipHop = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2 });
  const clase24DeFebrero = await crearClaseDeTest(hipHop.id, '2026-02-24');
  clase3DeMarzo = await crearClaseDeTest(hipHop.id, '2026-03-03');
  clase10DeMarzo = await crearClaseDeTest(hipHop.id, '2026-03-10');

  martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
  joaquin = await crearAlumnoDeTest({ nombre: 'Joaquín', apellido: 'Pérez' });
  packX4 = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
  claseSuelta = await crearPackDeTest({ nombre: 'Clase suelta', cantidadClases: 1, precio: 1500 });

  await pagar(martina, packX4, '2026-02-20');
  await pagar(joaquin, claseSuelta, '2026-03-10');
  await asistir(clase24DeFebrero, martina);
  await asistir(clase3DeMarzo, martina);
  asistenciaDeMartinaEl10 = await asistir(clase10DeMarzo, martina);
  await asistir(clase10DeMarzo, joaquin);
});

afterEach(async () => {
  await app.close();
});

function get(url: string, cookie = cookieAdmin) {
  return app.inject({ method: 'GET', url, headers: { cookie } });
}

function cerrar(periodo: string, appCierre = app, cookie = cookieAdmin) {
  return appCierre.inject({
    method: 'POST',
    url: '/api/liquidaciones',
    payload: { profesorId: erik.id, periodo },
    headers: { cookie },
  });
}

describe('GET /api/liquidaciones', () => {
  it('suma por profesor solo las asistencias del mes, e incluye a los profesores sin asistencias', async () => {
    const respuesta = await get('/api/liquidaciones?periodo=2026-03');

    expect(respuesta.json()).toEqual({
      periodo: '2026-03',
      items: [
        {
          profesor: { id: iaru.id, nombre: 'Iaru', apellido: 'Speroni' },
          asistencias: 0,
          montoCalculado: 0,
          liquidacion: null,
        },
        {
          profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
          asistencias: 3,
          montoCalculado: 2050,
          liquidacion: null,
        },
      ],
    });
  });

  it('el detalle agrupa por clase con su monto', async () => {
    const respuesta = await get(`/api/liquidaciones/detalle?profesorId=${erik.id}&periodo=2026-03`);

    expect(respuesta.json()).toEqual({
      items: [
        { claseId: clase3DeMarzo.id, fecha: '2026-03-03', estilo: 'Hip-Hop', asistentes: 1, monto: 650 },
        { claseId: clase10DeMarzo.id, fecha: '2026-03-10', estilo: 'Hip-Hop', asistentes: 2, monto: 1400 },
      ],
    });
  });

  it('el detalle muestra el estilo que tuvo cada clase aunque después cambie el horario', async () => {
    const [hipHop] = await listarHorarios({ incluirInactivos: false });
    await actualizarHorario(hipHop!.id, { estilo: 'Hip-Hop Avanzado' }, hoyEnEstudio(CINCO_DE_ABRIL));

    const respuesta = await get(`/api/liquidaciones/detalle?profesorId=${erik.id}&periodo=2026-03`);

    expect(respuesta.json().items.map((item: { estilo: string }) => item.estilo)).toEqual(['Hip-Hop', 'Hip-Hop']);
  });

  it('recepción no accede a liquidaciones ni a ingresos', async () => {
    const cookieRecepcion = await loguear(app, RECEPCION.email, RECEPCION.password);

    const liquidaciones = await get('/api/liquidaciones?periodo=2026-03', cookieRecepcion);
    const ingresos = await get('/api/pagos/ingresos?periodo=2026-03', cookieRecepcion);

    expect([liquidaciones.statusCode, ingresos.statusCode]).toEqual([403, 403]);
  });

  it('un período con año 0100 responde 400', async () => {
    const respuesta = await get('/api/liquidaciones?periodo=0100-01');

    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({
      error: 'Datos inválidos',
      detalles: [{ campo: 'periodo', mensaje: 'El año tiene que estar entre 1900 y 2200' }],
    });
  });
});

describe('POST /api/liquidaciones', () => {
  it('guarda el monto calculado, y cerrar de nuevo responde 422', async () => {
    const primera = await cerrar('2026-03');
    const segunda = await cerrar('2026-03');

    expect(primera.statusCode).toBe(201);
    expect(primera.json()).toEqual({
      id: expect.any(Number),
      profesorId: erik.id,
      periodo: '2026-03',
      monto: 2050,
      pagadoEn: null,
    });
    expect(segunda.statusCode).toBe(422);
    expect(segunda.json()).toEqual({ error: 'La liquidación de 2026-03 de Erik Zapata ya está cerrada' });
  });

  it('no cierra un mes que todavía no terminó', async () => {
    const appDelDiez = await crearAppDeTest({ reloj: relojFijo(AHORA) });
    const cookie = await loguear(appDelDiez, ADMIN.email, ADMIN.password);

    const respuesta = await cerrar('2026-03', appDelDiez, cookie);
    await appDelDiez.close();

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'El período 2026-03 todavía no terminó' });
  });
});

describe('con el mes liquidado', () => {
  const MENSAJE = { error: 'La liquidación de 2026-03 de Erik Zapata ya está cerrada' };
  let cookieRecepcion: string;

  beforeEach(async () => {
    await cerrar('2026-03');
    cookieRecepcion = await loguear(app, RECEPCION.email, RECEPCION.password);
  });

  it('no se registran asistencias de ese profesor', async () => {
    const respuesta = await app.inject({
      method: 'POST',
      url: `/api/clases/${clase3DeMarzo.id}/asistencias`,
      payload: { alumnoId: joaquin.id, cobrar: { packId: claseSuelta.id, medio: 'efectivo' } },
      headers: { cookie: cookieRecepcion },
    });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual(MENSAJE);
  });

  it('no se borran asistencias de ese profesor', async () => {
    const respuesta = await app.inject({
      method: 'DELETE',
      url: `/api/asistencias/${asistenciaDeMartinaEl10.id}`,
      headers: { cookie: cookieRecepcion },
    });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual(MENSAJE);
  });

  it('no se cambia el profesor de una clase', async () => {
    const respuesta = await app.inject({
      method: 'PATCH',
      url: `/api/clases/${clase10DeMarzo.id}`,
      payload: { profesorId: iaru.id },
      headers: { cookie: cookieRecepcion },
    });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual(MENSAJE);
  });
});

describe('GET /api/pagos/ingresos', () => {
  it('suma por medio los pagos del mes según el día del estudio, sin los anulados', async () => {
    await registrarPago(
      { alumnoId: martina.id, packId: packX4.id, medio: 'transferencia' },
      recepcion.id,
      new Date('2026-04-01T02:00:00Z'),
      '2026-03-31',
    );
    const anulado = await pagar(martina, claseSuelta, '2026-03-15');
    await app.inject({
      method: 'POST',
      url: `/api/pagos/${anulado.id}/anular`,
      payload: { motivo: 'Se cobró dos veces' },
      headers: { cookie: cookieAdmin },
    });

    const respuesta = await get('/api/pagos/ingresos?periodo=2026-03');

    expect(respuesta.json()).toEqual({
      periodo: '2026-03',
      total: 6700,
      porMedio: [
        { medio: 'efectivo', cantidad: 1, total: 1500 },
        { medio: 'transferencia', cantidad: 1, total: 5200 },
      ],
    });
  });

  it('un período con año 0100 responde 400', async () => {
    const respuesta = await get('/api/pagos/ingresos?periodo=0100-01');

    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({
      error: 'Datos inválidos',
      detalles: [{ campo: 'periodo', mensaje: 'El año tiene que estar entre 1900 y 2200' }],
    });
  });
});
