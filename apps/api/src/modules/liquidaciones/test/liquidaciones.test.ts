import { eq, sql } from 'drizzle-orm';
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
import { esperarConsultasBloqueadas } from '../../../../test/bloqueos.ts';
import { levantarBaseDeTest, type BaseDeTest } from '../../../../test/db.ts';
import {
  crearAlumnoDeTest,
  crearClaseDeTest,
  crearHorarioDeTest,
  type ClaseDeTest,
  crearPackDeTest,
  crearProfesorDeTest,
} from '../../../../test/fabricas.ts';
import { db } from '../../../db/client.ts';
import { asistencia, clase as tablaClase, liquidacion, profesor as tablaProfesor } from '../../../db/schema.ts';
import { registrarAsistencia } from '../../asistencias/asistencias.service.ts';
import { actualizarHorario, listarHorarios } from '../../horarios/horarios.service.ts';
import { registrarPago } from '../../pagos/pagos.service.ts';
import { actualizarProfesor } from '../../profesores/profesores.service.ts';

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

function cerrar(periodo: string, monto: number, appCierre = app, cookie = cookieAdmin, profesor = erik) {
  return appCierre.inject({
    method: 'POST',
    url: '/api/liquidaciones',
    payload: { profesorId: profesor.id, periodo, monto },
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

  it('lista a un profesor desde el mes de su alta, aunque sea el último día, y no antes', async () => {
    const pedro = await crearProfesorDeTest({ nombre: 'Pedro', apellido: 'Luna' }, '2026-04-03');
    const vera = await crearProfesorDeTest({ nombre: 'Vera', apellido: 'Ponce' }, '2026-03-31');

    const marzo = await get('/api/liquidaciones?periodo=2026-03');
    const abril = await get('/api/liquidaciones?periodo=2026-04');

    const sinAsistencias = { asistencias: 0, montoCalculado: 0, liquidacion: null };
    expect(marzo.json()).toEqual({
      periodo: '2026-03',
      items: [
        { profesor: { id: vera.id, nombre: 'Vera', apellido: 'Ponce' }, ...sinAsistencias },
        { profesor: { id: iaru.id, nombre: 'Iaru', apellido: 'Speroni' }, ...sinAsistencias },
        {
          profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
          asistencias: 3,
          montoCalculado: 2050,
          liquidacion: null,
        },
      ],
    });
    expect(abril.json()).toEqual({
      periodo: '2026-04',
      items: [
        { profesor: { id: pedro.id, nombre: 'Pedro', apellido: 'Luna' }, ...sinAsistencias },
        { profesor: { id: vera.id, nombre: 'Vera', apellido: 'Ponce' }, ...sinAsistencias },
        { profesor: { id: iaru.id, nombre: 'Iaru', apellido: 'Speroni' }, ...sinAsistencias },
        { profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' }, ...sinAsistencias },
      ],
    });
  });

  it('un profesor dado de alta el día 1 del mes siguiente no sale en el mes ni se puede cerrar su liquidación', async () => {
    const pedro = await crearProfesorDeTest({ nombre: 'Pedro', apellido: 'Luna' }, '2026-04-01');

    const marzo = await get('/api/liquidaciones?periodo=2026-03');
    const cierre = await cerrar('2026-03', 0, app, cookieAdmin, pedro);

    expect(marzo.json()).toEqual({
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
    expect(cierre.statusCode).toBe(422);
    expect(cierre.json()).toEqual({ error: 'El profesor todavía no estaba dado de alta en 2026-03' });
  });

  it('un profesor dado de baja sale en el mes en que tuvo asistencias y no en los otros', async () => {
    await actualizarProfesor(erik.id, { activo: false }, '2026-04-05');

    const enero = await get('/api/liquidaciones?periodo=2026-01');
    const marzo = await get('/api/liquidaciones?periodo=2026-03');

    const deIaru = {
      profesor: { id: iaru.id, nombre: 'Iaru', apellido: 'Speroni' },
      asistencias: 0,
      montoCalculado: 0,
      liquidacion: null,
    };
    expect(enero.json()).toEqual({ periodo: '2026-01', items: [deIaru] });
    expect(marzo.json()).toEqual({
      periodo: '2026-03',
      items: [
        deIaru,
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
    await actualizarHorario(hipHop!.id, { estilo: 'Hip-Hop Avanzado' }, CINCO_DE_ABRIL);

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
    const primera = await cerrar('2026-03', 2050);
    const segunda = await cerrar('2026-03', 2050);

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

  it('con un monto distinto del calculado responde 422 con el nuevo y no cierra, y con el calculado cierra', async () => {
    const conElMontoViejo = await cerrar('2026-03', 1400);
    const resumen = await get('/api/liquidaciones?periodo=2026-03');
    const conElMontoNuevo = await cerrar('2026-03', 2050);

    expect(conElMontoViejo.statusCode).toBe(422);
    expect(conElMontoViejo.json()).toEqual({ error: 'El sueldo cambió: ahora es $2.050. Revisalo antes de cerrar' });
    expect(resumen.json().items).toEqual([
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
    ]);
    expect(conElMontoNuevo.statusCode).toBe(201);
    expect(conElMontoNuevo.json()).toEqual({
      id: expect.any(Number),
      profesorId: erik.id,
      periodo: '2026-03',
      monto: 2050,
      pagadoEn: null,
    });
  });

  it('cerrar un mes ya cerrado con otro monto avisa que está cerrado, no que cambió el sueldo', async () => {
    await cerrar('2026-03', 2050);

    const respuesta = await cerrar('2026-03', 1400);

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La liquidación de 2026-03 de Erik Zapata ya está cerrada' });
  });

  it('dos cierres a la vez del mismo profesor: uno cierra y el otro responde que ya está cerrada', async () => {
    let cierres: ReturnType<typeof cerrar>[] = [];

    await db.transaction(async (test) => {
      await test.select({ id: tablaProfesor.id }).from(tablaProfesor).where(eq(tablaProfesor.id, erik.id)).for('update');
      cierres = [cerrar('2026-03', 2050), cerrar('2026-03', 2050)];
      await esperarConsultasBloqueadas(2);
    });

    const respuestas = (await Promise.all(cierres)).toSorted((a, b) => a.statusCode - b.statusCode);
    expect(respuestas.map((respuesta) => [respuesta.statusCode, respuesta.json()])).toEqual([
      [201, { id: expect.any(Number), profesorId: erik.id, periodo: '2026-03', monto: 2050, pagadoEn: null }],
      [422, { error: 'La liquidación de 2026-03 de Erik Zapata ya está cerrada' }],
    ]);
  });

  it('no cierra un mes anterior al alta del profesor, y sí el mes del alta', async () => {
    const pedro = await crearProfesorDeTest({ nombre: 'Pedro', apellido: 'Luna' }, '2026-03-31');

    const antesDelAlta = await cerrar('2026-02', 0, app, cookieAdmin, pedro);
    const mesDelAlta = await cerrar('2026-03', 0, app, cookieAdmin, pedro);

    expect(antesDelAlta.statusCode).toBe(422);
    expect(antesDelAlta.json()).toEqual({ error: 'El profesor todavía no estaba dado de alta en 2026-02' });
    expect(mesDelAlta.statusCode).toBe(201);
    expect(mesDelAlta.json()).toEqual({
      id: expect.any(Number),
      profesorId: pedro.id,
      periodo: '2026-03',
      monto: 0,
      pagadoEn: null,
    });
  });

  it('no cierra un mes que todavía no terminó', async () => {
    const appDelDiez = await crearAppDeTest({ reloj: relojFijo(AHORA) });
    const cookie = await loguear(appDelDiez, ADMIN.email, ADMIN.password);

    const respuesta = await cerrar('2026-03', 2050, appDelDiez, cookie);
    await appDelDiez.close();

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'El período 2026-03 todavía no terminó' });
  });
});

describe('con el mes liquidado', () => {
  const MENSAJE = { error: 'La liquidación de 2026-03 de Erik Zapata ya está cerrada' };
  let cookieRecepcion: string;

  beforeEach(async () => {
    await cerrar('2026-03', 2050);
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

describe('un cierre y un cambio de asistencias al mismo tiempo', () => {
  type Respuesta = ReturnType<typeof get>;

  function anotarAJoaquinEl3() {
    return app.inject({
      method: 'POST',
      url: `/api/clases/${clase3DeMarzo.id}/asistencias`,
      payload: { alumnoId: joaquin.id, cobrar: { packId: claseSuelta.id, medio: 'efectivo' } },
      headers: { cookie: cookieAdmin },
    });
  }

  function borrarLaDeMartinaEl10() {
    return app.inject({
      method: 'DELETE',
      url: `/api/asistencias/${asistenciaDeMartinaEl10.id}`,
      headers: { cookie: cookieAdmin },
    });
  }

  function pasarLaDel10AIaru() {
    return app.inject({
      method: 'PATCH',
      url: `/api/clases/${clase10DeMarzo.id}`,
      payload: { profesorId: iaru.id },
      headers: { cookie: cookieAdmin },
    });
  }

  async function detalleDeMarzo(profesor: Profesor) {
    return (await get(`/api/liquidaciones/detalle?profesorId=${profesor.id}&periodo=2026-03`)).json();
  }

  async function lanzarDuranteElCierreDe(profesor: Profesor, monto: number, operacion: () => Respuesta) {
    let respuesta: Respuesta | undefined;
    await db.transaction(async (cierre) => {
      await cierre.select({ id: tablaProfesor.id }).from(tablaProfesor).where(eq(tablaProfesor.id, profesor.id)).for('update');
      respuesta = operacion();
      await Promise.race([respuesta, esperarConsultasBloqueadas(1)]);
      await cierre
        .insert(liquidacion)
        .values({ profesorId: profesor.id, periodo: '2026-03-01', monto, registradoPor: recepcion.id });
    });
    return (await respuesta)!;
  }

  const marzoDeErikSinCambios = () => ({
    items: [
      { claseId: clase3DeMarzo.id, fecha: '2026-03-03', estilo: 'Hip-Hop', asistentes: 1, monto: 650 },
      { claseId: clase10DeMarzo.id, fecha: '2026-03-10', estilo: 'Hip-Hop', asistentes: 2, monto: 1400 },
    ],
  });

  it('un cierre que llega mientras se borra una asistencia espera y cierra por las que quedaron', async () => {
    let cierre: Respuesta | undefined;

    await db.transaction(async (borrado) => {
      await borrado.select({ id: tablaProfesor.id }).from(tablaProfesor).where(eq(tablaProfesor.id, erik.id)).for('key share');
      await borrado.delete(asistencia).where(eq(asistencia.id, asistenciaDeMartinaEl10.id));
      cierre = cerrar('2026-03', 1400);
      await Promise.race([cierre, esperarConsultasBloqueadas(1)]);
    });

    const respuesta = (await cierre)!;
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      profesorId: erik.id,
      periodo: '2026-03',
      monto: 1400,
      pagadoEn: null,
    });
  });

  it('una asistencia que se registra durante el cierre responde 422 y no queda anotada', async () => {
    const respuesta = await lanzarDuranteElCierreDe(erik, 2050, anotarAJoaquinEl3);

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La liquidación de 2026-03 de Erik Zapata ya está cerrada' });
    expect(await detalleDeMarzo(erik)).toEqual(marzoDeErikSinCambios());
  });

  it('una asistencia que se borra durante el cierre responde 422 y sigue anotada', async () => {
    const respuesta = await lanzarDuranteElCierreDe(erik, 2050, borrarLaDeMartinaEl10);

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La liquidación de 2026-03 de Erik Zapata ya está cerrada' });
    expect(await detalleDeMarzo(erik)).toEqual(marzoDeErikSinCambios());
  });

  it('una suplencia que se carga durante el cierre del profesor que tenía la clase responde 422 y no la cambia', async () => {
    const respuesta = await lanzarDuranteElCierreDe(erik, 2050, pasarLaDel10AIaru);

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La liquidación de 2026-03 de Erik Zapata ya está cerrada' });
    expect(await detalleDeMarzo(erik)).toEqual(marzoDeErikSinCambios());
    expect(await detalleDeMarzo(iaru)).toEqual({ items: [] });
  });

  it('una suplencia que se carga durante el cierre del suplente responde 422 y no la cambia', async () => {
    const respuesta = await lanzarDuranteElCierreDe(iaru, 0, pasarLaDel10AIaru);

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La liquidación de 2026-03 de Iaru Speroni ya está cerrada' });
    expect(await detalleDeMarzo(erik)).toEqual(marzoDeErikSinCambios());
    expect(await detalleDeMarzo(iaru)).toEqual({ items: [] });
  });

  it('una asistencia que se borra mientras su clase pasa a un profesor con el mes cerrado responde 422 y sigue anotada', async () => {
    let borrado: Respuesta | undefined;

    await db.transaction(async (suplencia) => {
      await suplencia.update(tablaClase).set({ profesorId: iaru.id }).where(eq(tablaClase.id, clase10DeMarzo.id));
      borrado = borrarLaDeMartinaEl10();
      await Promise.race([borrado, esperarConsultasBloqueadas(1)]);
      await suplencia
        .insert(liquidacion)
        .values({ profesorId: iaru.id, periodo: '2026-03-01', monto: 1400, registradoPor: recepcion.id });
    });

    const respuesta = (await borrado)!;
    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La liquidación de 2026-03 de Iaru Speroni ya está cerrada' });
    expect(await detalleDeMarzo(iaru)).toEqual({
      items: [{ claseId: clase10DeMarzo.id, fecha: '2026-03-10', estilo: 'Hip-Hop', asistentes: 2, monto: 1400 }],
    });
  });

  it('los cierres de los dos profesores esperan a la suplencia sin trabarse y la clase se paga una sola vez', async () => {
    let suplencia: Respuesta | undefined;
    let cierreDeErik: Respuesta | undefined;
    let cierreDeIaru: Respuesta | undefined;

    await db.transaction(async (test) => {
      await test.execute(sql`lock table ${tablaClase} in share mode`);
      suplencia = pasarLaDel10AIaru();
      await esperarConsultasBloqueadas(1);
      cierreDeErik = cerrar('2026-03', 650);
      await Promise.race([cierreDeErik, esperarConsultasBloqueadas(2)]);
      cierreDeIaru = cerrar('2026-03', 1680, app, cookieAdmin, iaru);
      await Promise.race([cierreDeIaru, esperarConsultasBloqueadas(3)]);
    });

    expect((await suplencia)!.statusCode).toBe(200);
    expect((await cierreDeErik)!.json()).toEqual({
      id: expect.any(Number),
      profesorId: erik.id,
      periodo: '2026-03',
      monto: 650,
      pagadoEn: null,
    });
    expect((await cierreDeIaru)!.json()).toEqual({
      id: expect.any(Number),
      profesorId: iaru.id,
      periodo: '2026-03',
      monto: 1680,
      pagadoEn: null,
    });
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
