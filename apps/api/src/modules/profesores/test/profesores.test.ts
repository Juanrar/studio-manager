import { asc, eq } from 'drizzle-orm';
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
  crearPackDeTest,
  crearProfesorDeTest,
  type ClaseDeTest,
} from '../../../../test/fabricas.ts';
import { db } from '../../../db/client.ts';
import { alumno, asistencia, clase } from '../../../db/schema.ts';
import { hoyEnEstudio } from '../../../lib/fechas.ts';
import { registrarAsistencia } from '../../asistencias/asistencias.service.ts';
import { actualizarClase } from '../../clases/clases.service.ts';
import { actualizarHorario } from '../../horarios/horarios.service.ts';
import { registrarPago } from '../../pagos/pagos.service.ts';
import { actualizarProfesor } from '../profesores.service.ts';

let base: BaseDeTest;
let app: FastifyInstance;
let cookieAdmin: string;
let cookieRecepcion: string;
let recepcion: UsuarioPublico;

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
});

afterEach(async () => {
  await app.close();
});

const MALENA = { nombre: 'Malena', apellido: 'Rosas', aliasCbu: 'malena.rosas.mp', porcentajeBp: 5250 };

function crearProfesor(cookie: string, datos: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: '/api/profesores', payload: datos, headers: { cookie } });
}

function pedirProfesores(cookie: string, consulta = '') {
  return app.inject({ method: 'GET', url: `/api/profesores${consulta}`, headers: { cookie } });
}

describe('/api/profesores', () => {
  it('admin crea un profesor con 52,5% y el listado lo muestra vigente', async () => {
    const creado = await crearProfesor(cookieAdmin, MALENA);
    const listado = await app.inject({ method: 'GET', url: '/api/profesores', headers: { cookie: cookieAdmin } });

    expect(creado.statusCode).toBe(201);
    expect(listado.json()).toEqual({
      items: [
        {
          id: expect.any(Number),
          nombre: 'Malena',
          apellido: 'Rosas',
          dni: null,
          email: null,
          telefono: null,
          aliasCbu: 'malena.rosas.mp',
          activo: true,
          porcentajeVigenteBp: 5250,
          clasesPorSemana: 0,
          diasConClase: [],
        },
      ],
    });
  });

  it('cada profesor trae su propio porcentaje vigente, en el listado y en GET /api/profesores/:id', async () => {
    const erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata', porcentajeBp: 5000 });
    const malena = (await crearProfesor(cookieAdmin, MALENA)).json();

    const listado = await pedirProfesores(cookieAdmin);
    const fichaDeErik = await app.inject({
      method: 'GET',
      url: `/api/profesores/${erik.id}`,
      headers: { cookie: cookieAdmin },
    });

    const datosDeErik = {
      id: erik.id,
      nombre: 'Erik',
      apellido: 'Zapata',
      dni: null,
      email: null,
      telefono: null,
      aliasCbu: null,
      activo: true,
      porcentajeVigenteBp: 5000,
    };
    expect(listado.json()).toEqual({
      items: [
        {
          id: malena.id,
          nombre: 'Malena',
          apellido: 'Rosas',
          dni: null,
          email: null,
          telefono: null,
          aliasCbu: 'malena.rosas.mp',
          activo: true,
          porcentajeVigenteBp: 5250,
          clasesPorSemana: 0,
          diasConClase: [],
        },
        { ...datosDeErik, clasesPorSemana: 0, diasConClase: [] },
      ],
    });
    expect(fichaDeErik.statusCode).toBe(200);
    expect(fichaDeErik.json()).toEqual(datosDeErik);
  });

  it('recepción puede listar profesores pero no crearlos', async () => {
    const listado = await pedirProfesores(cookieRecepcion);
    const alta = await crearProfesor(cookieRecepcion, MALENA);

    expect(listado.statusCode).toBe(200);
    expect(alta.statusCode).toBe(403);
  });

  it('recepción recibe solo id, nombre, apellido y activo, y el admin recibe todo', async () => {
    const malena = await crearProfesorDeTest({
      nombre: 'Malena',
      apellido: 'Rosas',
      dni: '30123456',
      email: 'malena@estudio.test',
      telefono: '11 5555-0001',
      aliasCbu: 'malena.rosas.mp',
      porcentajeBp: 5250,
    });
    await crearHorarioDeTest(malena.id, { estilo: 'Jazz', diaSemana: 1, horaInicio: '21:00', horaFin: '22:30' });
    const pedirFicha = (cookie: string) =>
      app.inject({ method: 'GET', url: `/api/profesores/${malena.id}`, headers: { cookie } });

    const listadoDeRecepcion = await pedirProfesores(cookieRecepcion);
    const fichaDeRecepcion = await pedirFicha(cookieRecepcion);
    const listadoDelAdmin = await pedirProfesores(cookieAdmin);
    const fichaDelAdmin = await pedirFicha(cookieAdmin);

    const paraRecepcion = { id: malena.id, nombre: 'Malena', apellido: 'Rosas', activo: true };
    const completa = {
      id: malena.id,
      nombre: 'Malena',
      apellido: 'Rosas',
      dni: '30123456',
      email: 'malena@estudio.test',
      telefono: '11 5555-0001',
      aliasCbu: 'malena.rosas.mp',
      activo: true,
      porcentajeVigenteBp: 5250,
    };
    expect(listadoDeRecepcion.json()).toEqual({ items: [paraRecepcion] });
    expect(fichaDeRecepcion.json()).toEqual(paraRecepcion);
    expect(listadoDelAdmin.json()).toEqual({ items: [{ ...completa, clasesPorSemana: 1, diasConClase: [1] }] });
    expect(fichaDelAdmin.json()).toEqual(completa);
  });

  it('responde 400 con un porcentaje de más de 10000 puntos básicos', async () => {
    const respuesta = await crearProfesor(cookieAdmin, { ...MALENA, porcentajeBp: 10_001 });

    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json().detalles.map((d: { campo: string }) => d.campo)).toEqual(['porcentajeBp']);
  });

  it('responde 422 si ya hay un profesor con ese DNI', async () => {
    const primero = await crearProfesor(cookieAdmin, { ...MALENA, dni: '30123456' });
    const repetido = await crearProfesor(cookieAdmin, { ...MALENA, nombre: 'Erik', apellido: 'Zapata', dni: '30123456' });

    expect(primero.statusCode).toBe(201);
    expect(repetido.statusCode).toBe(422);
    expect(repetido.json()).toEqual({ error: 'Ya existe un profesor con ese DNI' });
  });

  it('responde 422 al editar un profesor con el DNI de otro y no cambia nada', async () => {
    await crearProfesorDeTest({ nombre: 'Malena', apellido: 'Rosas', dni: '30123456', porcentajeBp: 5250 });
    const erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata', dni: '28999111', porcentajeBp: 5000 });

    const edicion = await app.inject({
      method: 'PATCH',
      url: `/api/profesores/${erik.id}`,
      payload: { nombre: 'Erik Daniel', dni: '30123456' },
      headers: { cookie: cookieAdmin },
    });
    const ficha = await app.inject({ method: 'GET', url: `/api/profesores/${erik.id}`, headers: { cookie: cookieAdmin } });

    expect(edicion.statusCode).toBe(422);
    expect(edicion.json()).toEqual({ error: 'Ya existe un profesor con ese DNI' });
    expect(ficha.json()).toEqual({
      id: erik.id,
      nombre: 'Erik',
      apellido: 'Zapata',
      dni: '28999111',
      email: null,
      telefono: null,
      aliasCbu: null,
      activo: true,
      porcentajeVigenteBp: 5000,
    });
  });

  it('responde 422 si ya hay un porcentaje con la misma fecha', async () => {
    const profesor = (await crearProfesor(cookieAdmin, MALENA)).json();
    const cargar = () =>
      app.inject({
        method: 'POST',
        url: `/api/profesores/${profesor.id}/porcentajes`,
        payload: { porcentajeBp: 6000, vigenteDesde: '2026-04-01' },
        headers: { cookie: cookieAdmin },
      });

    const primero = await cargar();
    const repetido = await cargar();

    expect(primero.statusCode).toBe(201);
    expect(repetido.statusCode).toBe(422);
    expect(repetido.json()).toEqual({ error: 'El profesor ya tiene un porcentaje desde el 2026-04-01' });
  });
});

describe('GET /api/profesores con las clases de la semana', () => {
  it('trae clasesPorSemana y diasConClase sin repetir y ordenados, y en 0 y [] para quien no tiene clases', async () => {
    const erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz' });
    await crearHorarioDeTest(erik.id, {
      estilo: 'Contemporáneo',
      diaSemana: 3,
      horaInicio: '20:00',
      horaFin: '21:30',
    });
    await crearHorarioDeTest(erik.id, { estilo: 'Jazz', diaSemana: 1, horaInicio: '21:00', horaFin: '22:30' });
    await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 1, horaInicio: '18:00', horaFin: '19:30' });
    const breakViernes = await crearHorarioDeTest(erik.id, {
      estilo: 'Break',
      diaSemana: 5,
      horaInicio: '19:00',
      horaFin: '20:30',
    });
    await actualizarHorario(breakViernes.id, { activo: false }, AHORA);

    const respuesta = await pedirProfesores(cookieAdmin);

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      items: [
        {
          id: lucia.id,
          nombre: 'Lucía',
          apellido: 'Paz',
          dni: null,
          email: null,
          telefono: null,
          aliasCbu: null,
          activo: true,
          porcentajeVigenteBp: 5000,
          clasesPorSemana: 0,
          diasConClase: [],
        },
        {
          id: erik.id,
          nombre: 'Erik',
          apellido: 'Zapata',
          dni: null,
          email: null,
          telefono: null,
          aliasCbu: null,
          activo: true,
          porcentajeVigenteBp: 5000,
          clasesPorSemana: 3,
          diasConClase: [1, 3],
        },
      ],
    });
  });

  it('no cuenta las clases dadas de baja aunque el listado pida incluirInactivos=true', async () => {
    const erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz' });
    await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2, horaInicio: '19:00', horaFin: '20:30' });
    const breakLunes = await crearHorarioDeTest(erik.id, {
      estilo: 'Break',
      diaSemana: 1,
      horaInicio: '19:30',
      horaFin: '21:00',
    });
    await actualizarHorario(breakLunes.id, { activo: false }, AHORA);
    const salsaViernes = await crearHorarioDeTest(lucia.id, {
      estilo: 'Salsa',
      diaSemana: 5,
      horaInicio: '19:00',
      horaFin: '20:30',
    });
    await actualizarHorario(salsaViernes.id, { activo: false }, AHORA);
    await actualizarProfesor(lucia.id, { activo: false }, hoyEnEstudio(AHORA));

    const respuesta = await pedirProfesores(cookieAdmin, '?incluirInactivos=true');

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      items: [
        {
          id: lucia.id,
          nombre: 'Lucía',
          apellido: 'Paz',
          dni: null,
          email: null,
          telefono: null,
          aliasCbu: null,
          activo: false,
          porcentajeVigenteBp: 5000,
          clasesPorSemana: 0,
          diasConClase: [],
        },
        {
          id: erik.id,
          nombre: 'Erik',
          apellido: 'Zapata',
          dni: null,
          email: null,
          telefono: null,
          aliasCbu: null,
          activo: true,
          porcentajeVigenteBp: 5000,
          clasesPorSemana: 1,
          diasConClase: [2],
        },
      ],
    });
  });
});

describe('POST /api/profesores/:id/porcentajes con alumnas ya anotadas', () => {
  const UNO_DE_ABRIL = new Date('2026-04-01T15:00:00Z');

  let erik: Profesor;
  let martina: Alumno;
  let sofia: Alumno;
  let hipHopDeLosMartes: number;
  let clase12DeMarzo: ClaseDeTest;
  let clase17DeMarzo: ClaseDeTest;

  async function pagar(alumna: Alumno, pack: Pack) {
    return registrarPago({ alumnoId: alumna.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, AHORA, '2026-03-10');
  }

  async function anotar(claseDeTest: ClaseDeTest, alumna: Alumno): Promise<Asistencia> {
    return registrarAsistencia(claseDeTest.id, { alumnoId: alumna.id }, recepcion.id, AHORA, '2026-03-10');
  }

  function cargarPorcentaje(
    porcentajeBp: number,
    vigenteDesde: string,
    appDelDia = app,
    cookie = cookieAdmin,
    profesorId = erik.id,
  ) {
    return appDelDia.inject({
      method: 'POST',
      url: `/api/profesores/${profesorId}/porcentajes`,
      payload: { porcentajeBp, vigenteDesde },
      headers: { cookie },
    });
  }

  async function porcentajesAnotados() {
    return db
      .select({ fecha: clase.fecha, alumna: alumno.nombre, porcentajeBp: asistencia.porcentajeBp })
      .from(asistencia)
      .innerJoin(clase, eq(clase.id, asistencia.claseId))
      .innerJoin(alumno, eq(alumno.id, asistencia.alumnoId))
      .orderBy(asc(clase.fecha), asc(alumno.nombre));
  }

  async function porcentajesDeErik() {
    const respuesta = await app.inject({
      method: 'GET',
      url: `/api/profesores/${erik.id}/porcentajes`,
      headers: { cookie: cookieAdmin },
    });
    return respuesta.json();
  }

  beforeEach(async () => {
    erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata', porcentajeBp: 5000 });
    const hipHop = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2 });
    const jazz = await crearHorarioDeTest(erik.id, { estilo: 'Jazz', diaSemana: 4 });
    hipHopDeLosMartes = hipHop.id;
    clase12DeMarzo = await crearClaseDeTest(jazz.id, '2026-03-12');
    clase17DeMarzo = await crearClaseDeTest(hipHop.id, '2026-03-17');
    martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
    sofia = await crearAlumnoDeTest({ nombre: 'Sofía', apellido: 'Ruiz' });
    const packX4 = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    await pagar(martina, packX4);
    await pagar(sofia, packX4);
    await anotar(clase17DeMarzo, martina);
  });

  it('pasa al porcentaje nuevo a Martina, anotada antes, y la clase del 17 paga 6000 por las dos alumnas', async () => {
    const respuesta = await cargarPorcentaje(6000, '2026-03-15');
    const despuesDeCargarlo = await porcentajesAnotados();
    await anotar(clase17DeMarzo, sofia);
    const detalle = await app.inject({
      method: 'GET',
      url: `/api/liquidaciones/detalle?profesorId=${erik.id}&periodo=2026-03`,
      headers: { cookie: cookieAdmin },
    });

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({ id: expect.any(Number), porcentajeBp: 6000, vigenteDesde: '2026-03-15' });
    expect(despuesDeCargarlo).toEqual([{ fecha: '2026-03-17', alumna: 'Martina', porcentajeBp: 6000 }]);
    expect(detalle.json()).toEqual({
      items: [{ claseId: clase17DeMarzo.id, fecha: '2026-03-17', estilo: 'Hip-Hop', asistentes: 2, monto: 1560 }],
    });
  });

  it('una asistencia de una clase del mismo día de vigenteDesde pasa al porcentaje nuevo', async () => {
    const respuesta = await cargarPorcentaje(6000, '2026-03-17');

    expect(respuesta.statusCode).toBe(201);
    expect(await porcentajesAnotados()).toEqual([{ fecha: '2026-03-17', alumna: 'Martina', porcentajeBp: 6000 }]);
  });

  it('cambian solo las clases que da Erik: la de otra profesora conserva su porcentaje y la que Erik suple pasa al nuevo', async () => {
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz', porcentajeBp: 4000 });
    const salsa = await crearHorarioDeTest(lucia.id, { estilo: 'Salsa', diaSemana: 2, horaInicio: '20:30', horaFin: '22:00' });
    const tango = await crearHorarioDeTest(lucia.id, { estilo: 'Tango', diaSemana: 4 });
    const salsaDel17 = await crearClaseDeTest(salsa.id, '2026-03-17');
    const tangoDel19 = await crearClaseDeTest(tango.id, '2026-03-19');
    await actualizarClase(tangoDel19.id, { profesorId: erik.id }, '2026-03-10', 'admin');
    await anotar(salsaDel17, sofia);
    await anotar(tangoDel19, martina);

    const respuesta = await cargarPorcentaje(6000, '2026-03-15');

    expect(respuesta.statusCode).toBe(201);
    expect(await porcentajesAnotados()).toEqual([
      { fecha: '2026-03-17', alumna: 'Martina', porcentajeBp: 6000 },
      { fecha: '2026-03-17', alumna: 'Sofía', porcentajeBp: 4000 },
      { fecha: '2026-03-19', alumna: 'Martina', porcentajeBp: 6000 },
    ]);
  });

  it('una asistencia de una clase anterior a vigenteDesde conserva el porcentaje que tenía', async () => {
    await anotar(clase12DeMarzo, martina);

    const respuesta = await cargarPorcentaje(6000, '2026-03-15');

    expect(respuesta.statusCode).toBe(201);
    expect(await porcentajesAnotados()).toEqual([
      { fecha: '2026-03-12', alumna: 'Martina', porcentajeBp: 5000 },
      { fecha: '2026-03-17', alumna: 'Martina', porcentajeBp: 6000 },
    ]);
  });

  it('con un porcentaje ya cargado desde el 1 de abril, el nuevo llega hasta el 31 de marzo y no cambia abril', async () => {
    const contemporaneo = await crearHorarioDeTest(erik.id, { estilo: 'Contemporáneo', diaSemana: 3 });
    const deAbril = await cargarPorcentaje(7000, '2026-04-01');
    await anotar(await crearClaseDeTest(hipHopDeLosMartes, '2026-03-31'), martina);
    await anotar(await crearClaseDeTest(contemporaneo.id, '2026-04-01'), martina);
    await anotar(await crearClaseDeTest(hipHopDeLosMartes, '2026-04-07'), martina);

    const respuesta = await cargarPorcentaje(6000, '2026-03-15');

    expect(deAbril.statusCode).toBe(201);
    expect(respuesta.statusCode).toBe(201);
    expect(await porcentajesAnotados()).toEqual([
      { fecha: '2026-03-17', alumna: 'Martina', porcentajeBp: 6000 },
      { fecha: '2026-03-31', alumna: 'Martina', porcentajeBp: 6000 },
      { fecha: '2026-04-01', alumna: 'Martina', porcentajeBp: 7000 },
      { fecha: '2026-04-07', alumna: 'Martina', porcentajeBp: 7000 },
    ]);
  });

  it('un vigenteDesde anterior a hoy responde 422 y no cambia nada', async () => {
    const respuesta = await cargarPorcentaje(6000, '2026-03-09');

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'Un porcentaje nuevo rige desde hoy o desde un día posterior: el 2026-03-09 ya pasó',
    });
    expect(await porcentajesAnotados()).toEqual([{ fecha: '2026-03-17', alumna: 'Martina', porcentajeBp: 5000 }]);
    expect(await porcentajesDeErik()).toEqual({
      items: [{ id: expect.any(Number), porcentajeBp: 5000, vigenteDesde: '2026-01-01' }],
    });
  });

  it('un profesor que no existe responde 404 aunque la fecha ya haya pasado', async () => {
    const respuesta = await cargarPorcentaje(6000, '2026-03-09', app, cookieAdmin, erik.id + 1000);

    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: `No existe el profesor ${erik.id + 1000}` });
  });

  it('el 1 de abril, con marzo liquidado para Erik, un porcentaje desde el 31 de marzo responde 422 y uno desde hoy no cambia marzo', async () => {
    const clase31DeMarzo = await crearClaseDeTest(hipHopDeLosMartes, '2026-03-31');
    await anotar(clase31DeMarzo, martina);
    const appDel1 = await crearAppDeTest({ reloj: relojFijo(UNO_DE_ABRIL) });
    try {
      const cookieDel1 = await loguear(appDel1, ADMIN.email, ADMIN.password);
      const cierre = await appDel1.inject({
        method: 'POST',
        url: '/api/liquidaciones',
        payload: { profesorId: erik.id, periodo: '2026-03', monto: 1300 },
        headers: { cookie: cookieDel1 },
      });

      const desdeEl31 = await cargarPorcentaje(6000, '2026-03-31', appDel1, cookieDel1);
      const desdeHoy = await cargarPorcentaje(6000, '2026-04-01', appDel1, cookieDel1);
      const detalle = await appDel1.inject({
        method: 'GET',
        url: `/api/liquidaciones/detalle?profesorId=${erik.id}&periodo=2026-03`,
        headers: { cookie: cookieDel1 },
      });

      expect(cierre.statusCode).toBe(201);
      expect(cierre.json()).toEqual({
        id: expect.any(Number),
        profesorId: erik.id,
        periodo: '2026-03',
        monto: 1300,
        pagadoEn: null,
      });
      expect(desdeEl31.statusCode).toBe(422);
      expect(desdeEl31.json()).toEqual({
        error: 'Un porcentaje nuevo rige desde hoy o desde un día posterior: el 2026-03-31 ya pasó',
      });
      expect(desdeHoy.statusCode).toBe(201);
      expect(await porcentajesAnotados()).toEqual([
        { fecha: '2026-03-17', alumna: 'Martina', porcentajeBp: 5000 },
        { fecha: '2026-03-31', alumna: 'Martina', porcentajeBp: 5000 },
      ]);
      expect(detalle.json()).toEqual({
        items: [
          { claseId: clase17DeMarzo.id, fecha: '2026-03-17', estilo: 'Hip-Hop', asistentes: 1, monto: 650 },
          { claseId: clase31DeMarzo.id, fecha: '2026-03-31', estilo: 'Hip-Hop', asistentes: 1, monto: 650 },
        ],
      });
    } finally {
      await appDel1.close();
    }
  });

  it('un alta de asistencia que leyó el porcentaje viejo y confirma mientras se carga el nuevo termina con el nuevo', async () => {
    let alta: Promise<Asistencia> | undefined;
    let carga: ReturnType<typeof cargarPorcentaje> | undefined;

    await db.transaction(async (test) => {
      await test.select({ id: alumno.id }).from(alumno).where(eq(alumno.id, sofia.id)).for('update');
      alta = anotar(clase17DeMarzo, sofia);
      await esperarConsultasBloqueadas(1);
      carga = cargarPorcentaje(6000, '2026-03-15');
      await Promise.race([carga, esperarConsultasBloqueadas(2)]);
    });
    await alta;

    expect((await carga!).statusCode).toBe(201);
    expect(await porcentajesAnotados()).toEqual([
      { fecha: '2026-03-17', alumna: 'Martina', porcentajeBp: 6000 },
      { fecha: '2026-03-17', alumna: 'Sofía', porcentajeBp: 6000 },
    ]);
  });
});
