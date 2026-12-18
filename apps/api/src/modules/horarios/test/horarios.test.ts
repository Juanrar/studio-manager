import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Profesor } from '@studio/shared';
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
import { db } from '../../../db/client.ts';
import { asistencia as tablaAsistencia, clase as tablaClase, horario as tablaHorario } from '../../../db/schema.ts';
import { esperarConsultasBloqueadas } from '../../../../test/bloqueos.ts';
import {
  crearAlumnoDeTest,
  crearClaseDeTest,
  crearHorarioDeTest,
  crearPackDeTest,
  crearProfesorDeTest,
} from '../../../../test/fabricas.ts';
import { hoyEnEstudio } from '../../../lib/fechas.ts';
import { registrarAsistencia } from '../../asistencias/asistencias.service.ts';
import { crearClasesQueFaltan } from '../../clases/clases.service.ts';
import { elegirPagoParaAsistencia, registrarPago } from '../../pagos/pagos.service.ts';
import { actualizarProfesor } from '../../profesores/profesores.service.ts';
import { actualizarHorario, generarClases } from '../horarios.service.ts';

let base: BaseDeTest;
let app: FastifyInstance;
let cookieAdmin: string;
let cookieRecepcion: string;
let recepcionId: number;
let erik: Profesor;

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
  recepcionId = (await crearUsuarioDeTest(RECEPCION)).id;
  cookieAdmin = await loguear(app, ADMIN.email, ADMIN.password);
  cookieRecepcion = await loguear(app, RECEPCION.email, RECEPCION.password);
  erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
});

afterEach(async () => {
  await app.close();
});

function crearHorario(cookie: string, datos: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: '/api/horarios', payload: datos, headers: { cookie } });
}

function pedirHorarios(consulta: string) {
  return app.inject({ method: 'GET', url: `/api/horarios?${consulta}`, headers: { cookie: cookieRecepcion } });
}

const HIP_HOP_MARTES = { estilo: 'Hip-Hop', nivel: 'Inicial', diaSemana: 2, horaInicio: '19:00', horaFin: '20:30' };

describe('POST /api/horarios', () => {
  it('admin crea un horario con las horas en HH:MM y recepción no puede', async () => {
    const comoAdmin = await crearHorario(cookieAdmin, { ...HIP_HOP_MARTES, profesorId: erik.id });
    const comoRecepcion = await crearHorario(cookieRecepcion, { ...HIP_HOP_MARTES, profesorId: erik.id });

    expect(comoAdmin.statusCode).toBe(201);
    expect(comoAdmin.json()).toEqual({
      id: expect.any(Number),
      estilo: 'Hip-Hop',
      nivel: 'Inicial',
      diaSemana: 2,
      horaInicio: '19:00',
      horaFin: '20:30',
      profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
      activo: true,
    });
    expect(comoRecepcion.statusCode).toBe(403);
  });

  it('el horario rige desde el lunes de la semana en que se crea', async () => {
    const respuesta = await crearHorario(cookieAdmin, { ...HIP_HOP_MARTES, profesorId: erik.id });

    const [guardado] = await db.select().from(tablaHorario).where(eq(tablaHorario.id, respuesta.json().id));
    expect(guardado?.vigenteDesde).toBe('2026-03-09');
  });

  it('responde 400 si la hora de fin no es posterior al inicio', async () => {
    const respuesta = await crearHorario(cookieAdmin, {
      ...HIP_HOP_MARTES,
      horaFin: '19:00',
      profesorId: erik.id,
    });

    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json().detalles.map((d: { campo: string }) => d.campo)).toEqual(['horaFin']);
  });

  it('responde 422 si el profesor está dado de baja', async () => {
    await actualizarProfesor(erik.id, { activo: false }, hoyEnEstudio(AHORA));

    const respuesta = await crearHorario(cookieAdmin, { ...HIP_HOP_MARTES, profesorId: erik.id });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'El profesor Erik Zapata está dado de baja' });
  });
});

describe('PATCH /api/horarios/:id', () => {
  it('responde 422 si el cambio deja la hora de fin antes del inicio', async () => {
    const horario = await crearHorarioDeTest(erik.id, { horaInicio: '19:00', horaFin: '20:30' });

    const respuesta = await app.inject({
      method: 'PATCH',
      url: `/api/horarios/${horario.id}`,
      payload: { horaFin: '18:00' },
      headers: { cookie: cookieAdmin },
    });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La hora de fin tiene que ser posterior a la de inicio' });
  });

  it('con el titular dado de baja, editar el horario mandando su profesorId responde 200', async () => {
    const horario = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    await actualizarProfesor(erik.id, { activo: false }, hoyEnEstudio(AHORA));

    const respuesta = await app.inject({
      method: 'PATCH',
      url: `/api/horarios/${horario.id}`,
      payload: { profesorId: erik.id, horaFin: '21:00' },
      headers: { cookie: cookieAdmin },
    });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      id: horario.id,
      estilo: 'Hip-Hop',
      nivel: 'Inicial',
      diaSemana: 2,
      horaInicio: '19:00',
      horaFin: '21:00',
      profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
      activo: true,
    });
  });

  it('pasar el horario a otro profesor dado de baja responde 422 y no lo cambia', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    const horario = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    await actualizarProfesor(erik.id, { activo: false }, hoyEnEstudio(AHORA));
    await actualizarProfesor(iaru.id, { activo: false }, hoyEnEstudio(AHORA));

    const respuesta = await app.inject({
      method: 'PATCH',
      url: `/api/horarios/${horario.id}`,
      payload: { profesorId: iaru.id, horaFin: '21:00' },
      headers: { cookie: cookieAdmin },
    });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'El profesor Iaru Speroni está dado de baja' });
    expect((await pedirHorarios(`profesorId=${erik.id}`)).json()).toEqual({
      items: [
        {
          id: horario.id,
          estilo: 'Hip-Hop',
          nivel: 'Inicial',
          diaSemana: 2,
          horaInicio: '19:00',
          horaFin: '20:30',
          profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
          activo: true,
        },
      ],
    });
  });
});

describe('la baja de un horario y la tarea de cada hora', () => {
  async function darDeBaja(horarioId: number) {
    return app.inject({
      method: 'PATCH',
      url: `/api/horarios/${horarioId}`,
      payload: { activo: false },
      headers: { cookie: cookieAdmin },
    });
  }

  it('un horario dado de baja mientras generarClases esperaba su bloqueo no vuelve a tener clases', async () => {
    const horario = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    let generacion: Promise<number> | undefined;

    await db.transaction(async (baja) => {
      await baja.select({ id: tablaHorario.id }).from(tablaHorario).where(eq(tablaHorario.id, horario.id)).for('update');
      await baja.update(tablaHorario).set({ activo: false }).where(eq(tablaHorario.id, horario.id));
      generacion = generarClases(db, '2026-03-10');
      await esperarConsultasBloqueadas();
    });

    expect(await generacion).toBe(0);
    expect(await db.select().from(tablaClase)).toEqual([]);
  });

  it('una baja que llega mientras generarClases inserta espera a que la generación confirme y borra sus clases', async () => {
    const horario = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    let generacion: Promise<number> | undefined;
    let baja: ReturnType<typeof darDeBaja> | undefined;

    await db.transaction(async (test) => {
      await test.execute(sql`lock table clase in share mode`);
      generacion = generarClases(db, '2026-03-10');
      await esperarConsultasBloqueadas(1);
      baja = darDeBaja(horario.id);
      await Promise.race([baja, esperarConsultasBloqueadas(2)]);
    });

    expect(await generacion).toBe(8);
    expect((await baja!).statusCode).toBe(200);
    expect(await db.select().from(tablaClase)).toEqual([]);
  });

  it('una baja que espera a la generación borra también la clase que la generación insertó', async () => {
    const horario = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    let baja: ReturnType<typeof darDeBaja> | undefined;

    await db.transaction(async (generacion) => {
      const [fila] = await generacion.select().from(tablaHorario).where(eq(tablaHorario.id, horario.id)).for('share');
      baja = darDeBaja(horario.id);
      await esperarConsultasBloqueadas();
      await crearClasesQueFaltan(generacion, [fila!], ['2026-05-04']);
    });
    const respuesta = await baja!;

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      id: horario.id,
      estilo: 'Hip-Hop',
      nivel: 'Inicial',
      diaSemana: 2,
      horaInicio: '19:00',
      horaFin: '20:30',
      profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
      activo: false,
    });
    expect(await db.select().from(tablaClase)).toEqual([]);
  });

  it('dar de baja un horario inactivo que tiene clases futuras sin asistencias responde 200 y las borra', async () => {
    const horario = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    const pasada = await crearClaseDeTest(horario.id, '2026-03-03');
    await generarClases(db, '2026-03-10');
    await db.update(tablaHorario).set({ activo: false }).where(eq(tablaHorario.id, horario.id));

    const respuesta = await app.inject({
      method: 'PATCH',
      url: `/api/horarios/${horario.id}`,
      payload: { activo: false },
      headers: { cookie: cookieAdmin },
    });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      id: horario.id,
      estilo: 'Hip-Hop',
      nivel: 'Inicial',
      diaSemana: 2,
      horaInicio: '19:00',
      horaFin: '20:30',
      profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
      activo: false,
    });
    expect(await db.select({ id: tablaClase.id, fecha: tablaClase.fecha }).from(tablaClase)).toEqual([pasada]);
  });

  it('una asistencia registrada mientras la baja esperaba hace que la baja responda 422 con el mensaje de anotados y no borre nada', async () => {
    const horario = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    await generarClases(db, '2026-03-10');
    const [del24] = await db.select({ id: tablaClase.id }).from(tablaClase).where(eq(tablaClase.fecha, '2026-03-24'));
    const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
    const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const pago = await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcionId, AHORA, '2026-03-10');
    let anotacion: Promise<unknown> | undefined;
    let baja: ReturnType<typeof darDeBaja> | undefined;

    await db.transaction(async (cobro) => {
      await elegirPagoParaAsistencia(cobro, martina.id, '2026-03-24');
      anotacion = registrarAsistencia(del24!.id, { alumnoId: martina.id }, recepcionId, AHORA, '2026-03-10');
      await esperarConsultasBloqueadas(1);
      baja = darDeBaja(horario.id);
      await esperarConsultasBloqueadas(2);
    });
    await anotacion;
    const respuesta = await baja!;

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'El horario de Hip-Hop tiene alumnos anotados el 2026-03-24. Quitalos antes de darlo de baja',
    });
    const claseDeHipHop = (semana: string, fecha: string) => ({
      id: expect.any(Number),
      horarioId: horario.id,
      semana,
      fecha,
      horaInicio: '19:00:00',
      horaFin: '20:30:00',
      estilo: 'Hip-Hop',
      nivel: 'Inicial',
      profesorId: erik.id,
      profesorTitularId: erik.id,
      estado: 'programada',
    });
    expect(await db.select().from(tablaClase).orderBy(tablaClase.fecha)).toEqual([
      claseDeHipHop('2026-03-09', '2026-03-10'),
      claseDeHipHop('2026-03-16', '2026-03-17'),
      { ...claseDeHipHop('2026-03-23', '2026-03-24'), id: del24!.id },
      claseDeHipHop('2026-03-30', '2026-03-31'),
      claseDeHipHop('2026-04-06', '2026-04-07'),
      claseDeHipHop('2026-04-13', '2026-04-14'),
      claseDeHipHop('2026-04-20', '2026-04-21'),
      claseDeHipHop('2026-04-27', '2026-04-28'),
    ]);
    expect(await db.select().from(tablaAsistencia)).toEqual([
      {
        id: expect.any(Number),
        claseId: del24!.id,
        alumnoId: martina.id,
        pagoId: pago.id,
        valorClase: 1300,
        porcentajeBp: 5000,
        registradoPor: recepcionId,
        registradoEn: AHORA,
      },
    ]);
    expect((await pedirHorarios(`profesorId=${erik.id}`)).json()).toEqual({
      items: [
        {
          id: horario.id,
          estilo: 'Hip-Hop',
          nivel: 'Inicial',
          diaSemana: 2,
          horaInicio: '19:00',
          horaFin: '20:30',
          profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
          activo: true,
        },
      ],
    });
  });
});

describe('un horario nuevo el miércoles 11 no crea clases en días que ya pasaron', () => {
  const MIERCOLES_11 = new Date('2026-03-11T15:00:00Z');
  let appDelMiercoles: FastifyInstance;
  let cookieDelMiercoles: string;

  beforeEach(async () => {
    appDelMiercoles = await crearAppDeTest({ reloj: relojFijo(MIERCOLES_11) });
    cookieDelMiercoles = await loguear(appDelMiercoles, ADMIN.email, ADMIN.password);
  });

  afterEach(async () => {
    await appDelMiercoles.close();
  });

  async function fechasGuardadas(horarioId: number) {
    const filas = await db
      .select({ fecha: tablaClase.fecha })
      .from(tablaClase)
      .where(eq(tablaClase.horarioId, horarioId))
      .orderBy(tablaClase.fecha);
    return filas.map((fila) => fila.fecha);
  }

  async function clasesDeLasDosSemanas() {
    const respuesta = await appDelMiercoles.inject({
      method: 'GET',
      url: '/api/clases?desde=2026-03-09&hasta=2026-03-22',
      headers: { cookie: cookieDelMiercoles },
    });
    return respuesta.json().items;
  }

  const claseDeHipHop = (horarioId: number, fecha: string) => ({
    id: expect.any(Number),
    horarioId,
    fecha,
    horaInicio: '19:00',
    horaFin: '20:30',
    estilo: 'Hip-Hop',
    nivel: 'Inicial',
    estado: 'programada',
    profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
    profesorTitular: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
    tieneCambios: false,
    asistentes: 0,
  });

  it('un horario de los martes no crea la clase del 10: la primera es la del 17', async () => {
    const respuesta = await appDelMiercoles.inject({
      method: 'POST',
      url: '/api/horarios',
      payload: { ...HIP_HOP_MARTES, profesorId: erik.id },
      headers: { cookie: cookieDelMiercoles },
    });

    expect(respuesta.statusCode).toBe(201);
    const id = respuesta.json().id;
    const [guardado] = await db.select().from(tablaHorario).where(eq(tablaHorario.id, id));
    expect(guardado?.vigenteDesde).toBe('2026-03-09');
    expect(await clasesDeLasDosSemanas()).toEqual([claseDeHipHop(id, '2026-03-17')]);
    expect(await fechasGuardadas(id)).toEqual([
      '2026-03-17',
      '2026-03-24',
      '2026-03-31',
      '2026-04-07',
      '2026-04-14',
      '2026-04-21',
      '2026-04-28',
    ]);
  });

  it('un horario de los miércoles crea la clase del 11 aunque su hora ya haya pasado', async () => {
    const respuesta = await appDelMiercoles.inject({
      method: 'POST',
      url: '/api/horarios',
      payload: { ...HIP_HOP_MARTES, diaSemana: 3, horaInicio: '09:00', horaFin: '10:30', profesorId: erik.id },
      headers: { cookie: cookieDelMiercoles },
    });

    expect(respuesta.statusCode).toBe(201);
    const id = respuesta.json().id;
    const aLasNueve = { horaInicio: '09:00', horaFin: '10:30' };
    expect(await clasesDeLasDosSemanas()).toEqual([
      { ...claseDeHipHop(id, '2026-03-11'), ...aLasNueve },
      { ...claseDeHipHop(id, '2026-03-18'), ...aLasNueve },
    ]);
    expect(await fechasGuardadas(id)).toEqual([
      '2026-03-11',
      '2026-03-18',
      '2026-03-25',
      '2026-04-01',
      '2026-04-08',
      '2026-04-15',
      '2026-04-22',
      '2026-04-29',
    ]);
  });

  it('reactivar un horario de los martes no crea la clase del 10', async () => {
    const horario = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    await db.update(tablaHorario).set({ activo: false }).where(eq(tablaHorario.id, horario.id));

    const respuesta = await appDelMiercoles.inject({
      method: 'PATCH',
      url: `/api/horarios/${horario.id}`,
      payload: { activo: true },
      headers: { cookie: cookieDelMiercoles },
    });

    expect(respuesta.statusCode).toBe(200);
    const [guardado] = await db.select().from(tablaHorario).where(eq(tablaHorario.id, horario.id));
    expect(guardado?.vigenteDesde).toBe('2026-03-09');
    expect(await clasesDeLasDosSemanas()).toEqual([claseDeHipHop(horario.id, '2026-03-17')]);
    expect(await fechasGuardadas(horario.id)).toEqual([
      '2026-03-17',
      '2026-03-24',
      '2026-03-31',
      '2026-04-07',
      '2026-04-14',
      '2026-04-21',
      '2026-04-28',
    ]);
  });
});

describe('GET /api/horarios', () => {
  it('con profesorId trae solo los horarios activos de ese profesor, ordenados por día y hora', async () => {
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz' });
    const hipHopMartes = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    const jazzLunes = await crearHorarioDeTest(erik.id, {
      estilo: 'Jazz',
      nivel: 'Avanzado',
      diaSemana: 1,
      horaInicio: '21:00',
      horaFin: '22:30',
    });
    const contemporaneoLunes = await crearHorarioDeTest(erik.id, {
      estilo: 'Contemporáneo',
      nivel: 'Intermedio',
      diaSemana: 1,
      horaInicio: '18:00',
      horaFin: '19:30',
    });
    const breakLunes = await crearHorarioDeTest(erik.id, {
      estilo: 'Break',
      diaSemana: 1,
      horaInicio: '19:30',
      horaFin: '21:00',
    });
    await actualizarHorario(breakLunes.id, { activo: false }, AHORA);
    await crearHorarioDeTest(lucia.id, { estilo: 'Salsa', diaSemana: 1, horaInicio: '19:00', horaFin: '20:30' });

    const respuesta = await pedirHorarios(`profesorId=${erik.id}`);

    const erikResumen = { id: erik.id, nombre: 'Erik', apellido: 'Zapata' };
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      items: [
        {
          id: contemporaneoLunes.id,
          estilo: 'Contemporáneo',
          nivel: 'Intermedio',
          diaSemana: 1,
          horaInicio: '18:00',
          horaFin: '19:30',
          profesor: erikResumen,
          activo: true,
        },
        {
          id: jazzLunes.id,
          estilo: 'Jazz',
          nivel: 'Avanzado',
          diaSemana: 1,
          horaInicio: '21:00',
          horaFin: '22:30',
          profesor: erikResumen,
          activo: true,
        },
        {
          id: hipHopMartes.id,
          estilo: 'Hip-Hop',
          nivel: 'Inicial',
          diaSemana: 2,
          horaInicio: '19:00',
          horaFin: '20:30',
          profesor: erikResumen,
          activo: true,
        },
      ],
    });
  });

  it('con incluirInactivos=true suma los dados de baja de ese profesor y sigue sin traer los de otro', async () => {
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz' });
    const hipHopMartes = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    const breakLunes = await crearHorarioDeTest(erik.id, {
      estilo: 'Break',
      nivel: null,
      diaSemana: 1,
      horaInicio: '19:30',
      horaFin: '21:00',
    });
    await actualizarHorario(breakLunes.id, { activo: false }, AHORA);
    await crearHorarioDeTest(lucia.id, { estilo: 'Salsa', diaSemana: 1, horaInicio: '19:00', horaFin: '20:30' });

    const respuesta = await pedirHorarios(`profesorId=${erik.id}&incluirInactivos=true`);

    const erikResumen = { id: erik.id, nombre: 'Erik', apellido: 'Zapata' };
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      items: [
        {
          id: breakLunes.id,
          estilo: 'Break',
          nivel: null,
          diaSemana: 1,
          horaInicio: '19:30',
          horaFin: '21:00',
          profesor: erikResumen,
          activo: false,
        },
        {
          id: hipHopMartes.id,
          estilo: 'Hip-Hop',
          nivel: 'Inicial',
          diaSemana: 2,
          horaInicio: '19:00',
          horaFin: '20:30',
          profesor: erikResumen,
          activo: true,
        },
      ],
    });
  });

  it('sin profesorId trae los activos de todos los profesores, y con incluirInactivos=true también los dados de baja', async () => {
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz' });
    const hipHopMartes = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    const breakLunes = await crearHorarioDeTest(erik.id, {
      estilo: 'Break',
      nivel: null,
      diaSemana: 1,
      horaInicio: '19:30',
      horaFin: '21:00',
    });
    await actualizarHorario(breakLunes.id, { activo: false }, AHORA);
    const salsaLunes = await crearHorarioDeTest(lucia.id, {
      estilo: 'Salsa',
      nivel: null,
      diaSemana: 1,
      horaInicio: '19:00',
      horaFin: '20:30',
    });

    const activas = await app.inject({ method: 'GET', url: '/api/horarios', headers: { cookie: cookieRecepcion } });
    const todas = await pedirHorarios('incluirInactivos=true');

    const salsa = {
      id: salsaLunes.id,
      estilo: 'Salsa',
      nivel: null,
      diaSemana: 1,
      horaInicio: '19:00',
      horaFin: '20:30',
      profesor: { id: lucia.id, nombre: 'Lucía', apellido: 'Paz' },
      activo: true,
    };
    const hipHop = {
      id: hipHopMartes.id,
      estilo: 'Hip-Hop',
      nivel: 'Inicial',
      diaSemana: 2,
      horaInicio: '19:00',
      horaFin: '20:30',
      profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
      activo: true,
    };
    expect(activas.statusCode).toBe(200);
    expect(activas.json()).toEqual({ items: [salsa, hipHop] });
    expect(todas.statusCode).toBe(200);
    expect(todas.json()).toEqual({
      items: [
        salsa,
        {
          id: breakLunes.id,
          estilo: 'Break',
          nivel: null,
          diaSemana: 1,
          horaInicio: '19:30',
          horaFin: '21:00',
          profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
          activo: false,
        },
        hipHop,
      ],
    });
  });

  it('no valida al profesor: uno dado de baja trae sus horarios y uno que no existe, una lista vacía', async () => {
    const hipHopMartes = await crearHorarioDeTest(erik.id, HIP_HOP_MARTES);
    await actualizarProfesor(erik.id, { activo: false }, hoyEnEstudio(AHORA));

    const dadoDeBaja = await pedirHorarios(`profesorId=${erik.id}`);
    const inexistente = await pedirHorarios('profesorId=999999');

    expect(dadoDeBaja.statusCode).toBe(200);
    expect(dadoDeBaja.json()).toEqual({
      items: [
        {
          id: hipHopMartes.id,
          estilo: 'Hip-Hop',
          nivel: 'Inicial',
          diaSemana: 2,
          horaInicio: '19:00',
          horaFin: '20:30',
          profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
          activo: true,
        },
      ],
    });
    expect(inexistente.statusCode).toBe(200);
    expect(inexistente.json()).toEqual({ items: [] });
  });
});
