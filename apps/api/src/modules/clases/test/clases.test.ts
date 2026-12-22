import { and, asc, eq, lte, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Horario, Profesor } from '@studio/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, RECEPCION, crearAppDeTest, crearUsuarioDeTest, loguear } from '../../../../test/app.ts';
import { esperarConsultasBloqueadas } from '../../../../test/bloqueos.ts';
import { levantarBaseDeTest, type BaseDeTest } from '../../../../test/db.ts';
import { crearAlumnoDeTest, crearClaseDeTest, crearHorarioDeTest, crearPackDeTest, crearProfesorDeTest } from '../../../../test/fabricas.ts';
import { db } from '../../../db/client.ts';
import { asistencia, clase, pago, porcentajeProfesor } from '../../../db/schema.ts';
import { registrarAsistencia } from '../../asistencias/asistencias.service.ts';
import { registrarPago } from '../../pagos/pagos.service.ts';
import { actualizarProfesor, agregarPorcentaje } from '../../profesores/profesores.service.ts';
import { actualizarClase } from '../clases.service.ts';
import { generarClases } from '../../horarios/horarios.service.ts';

let base: BaseDeTest;
let app: FastifyInstance;
let cookie: string;
let cookieAdmin: string;
let erik: Profesor;
let hipHopMartes: Horario;

const MARTES = '2026-03-10';
const MIERCOLES = '2026-03-11';
const FIN_DEL_HORIZONTE = '2026-05-03';

beforeAll(async () => {
  base = await levantarBaseDeTest();
});

afterAll(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  app = await crearAppDeTest();
  await crearUsuarioDeTest(RECEPCION);
  await crearUsuarioDeTest(ADMIN);
  cookie = await loguear(app, RECEPCION.email, RECEPCION.password);
  cookieAdmin = await loguear(app, ADMIN.email, ADMIN.password);
  erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
  hipHopMartes = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2, horaInicio: '19:00', horaFin: '20:30' });
});

afterEach(async () => {
  await app.close();
});

function pedirClases(consulta: string) {
  return app.inject({ method: 'GET', url: `/api/clases${consulta}`, headers: { cookie } });
}

async function claseDe(horarioId: number, fecha: string): Promise<number> {
  const [encontrada] = await db
    .select({ id: clase.id })
    .from(clase)
    .where(and(eq(clase.horarioId, horarioId), eq(clase.fecha, fecha)));
  return encontrada!.id;
}

const erikResumen = () => ({ id: erik.id, nombre: 'Erik', apellido: 'Zapata' });

describe('GET /api/clases', () => {
  it('trae las clases del día ordenadas por hora, con las canceladas, el titular, el profesor, los cambios propios y los asistentes', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    const ballet = await crearHorarioDeTest(erik.id, {
      estilo: 'Ballet',
      nivel: null,
      diaSemana: 2,
      horaInicio: '18:00',
      horaFin: '19:00',
    });
    const salsa = await crearHorarioDeTest(erik.id, {
      estilo: 'Salsa',
      nivel: 'Avanzado',
      diaSemana: 2,
      horaInicio: '21:00',
      horaFin: '22:00',
    });
    await crearHorarioDeTest(erik.id, { estilo: 'Jazz', diaSemana: 3 });
    await generarClases(db, MARTES);
    await actualizarClase(await claseDe(ballet.id, MARTES), { estado: 'cancelada' }, MARTES, 'admin');
    await actualizarClase(await claseDe(hipHopMartes.id, MARTES), { profesorId: iaru.id }, MARTES, 'admin');

    const respuesta = await pedirClases(`?desde=${MARTES}&hasta=${MARTES}`);

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      desde: MARTES,
      hasta: MARTES,
      finDelHorizonte: FIN_DEL_HORIZONTE,
      items: [
        {
          id: expect.any(Number),
          horarioId: ballet.id,
          fecha: MARTES,
          horaInicio: '18:00',
          horaFin: '19:00',
          estilo: 'Ballet',
          nivel: null,
          estado: 'cancelada',
          profesor: erikResumen(),
          profesorTitular: erikResumen(),
          tieneCambios: true,
          asistentes: 0,
        },
        {
          id: expect.any(Number),
          horarioId: hipHopMartes.id,
          fecha: MARTES,
          horaInicio: '19:00',
          horaFin: '20:30',
          estilo: 'Hip-Hop',
          nivel: 'Inicial',
          estado: 'programada',
          profesor: { id: iaru.id, nombre: 'Iaru', apellido: 'Speroni' },
          profesorTitular: erikResumen(),
          tieneCambios: true,
          asistentes: 0,
        },
        {
          id: expect.any(Number),
          horarioId: salsa.id,
          fecha: MARTES,
          horaInicio: '21:00',
          horaFin: '22:00',
          estilo: 'Salsa',
          nivel: 'Avanzado',
          estado: 'programada',
          profesor: erikResumen(),
          profesorTitular: erikResumen(),
          tieneCambios: false,
          asistentes: 0,
        },
      ],
    });
  });

  it('un rango de varios días viene ordenado por fecha y después por hora', async () => {
    await crearHorarioDeTest(erik.id, { estilo: 'Jazz', diaSemana: 3, horaInicio: '10:00', horaFin: '11:00' });
    await crearHorarioDeTest(erik.id, { estilo: 'Ballet', diaSemana: 2, horaInicio: '09:00', horaFin: '10:00' });
    await generarClases(db, MARTES);

    const respuesta = await pedirClases(`?desde=${MARTES}&hasta=${MIERCOLES}`);

    const items = respuesta.json().items as { fecha: string; estilo: string }[];
    expect(items.map((c) => `${c.fecha} ${c.estilo}`)).toEqual([
      `${MARTES} Ballet`,
      `${MARTES} Hip-Hop`,
      `${MIERCOLES} Jazz`,
    ]);
  });

  it('sin fechas trae el día de hoy en el estudio', async () => {
    await generarClases(db, MARTES);

    const respuesta = await pedirClases('');

    expect(respuesta.json()).toMatchObject({ desde: MARTES, hasta: MARTES, finDelHorizonte: FIN_DEL_HORIZONTE });
    expect((respuesta.json().items as { estilo: string }[]).map((c) => c.estilo)).toEqual(['Hip-Hop']);
  });

  it('una clase de una semana anterior no marca cambios propios aunque haya tenido suplente', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    const pasada = await crearClaseDeTest(hipHopMartes.id, '2026-03-03');
    await actualizarClase(pasada.id, { profesorId: iaru.id }, MARTES, 'admin');

    const respuesta = await pedirClases('?desde=2026-03-03&hasta=2026-03-03');

    expect(respuesta.json().items).toEqual([
      expect.objectContaining({
        id: pasada.id,
        profesor: { id: iaru.id, nombre: 'Iaru', apellido: 'Speroni' },
        tieneCambios: false,
      }),
    ]);
  });

  it('responde 400 si desde es posterior a hasta', async () => {
    const respuesta = await pedirClases(`?desde=${MIERCOLES}&hasta=${MARTES}`);

    expect(respuesta.statusCode).toBe(400);
  });
});

describe('PATCH /api/clases/:id', () => {
  it('una suplencia cambia el profesor de la clase y no el titular del horario', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    await generarClases(db, MARTES);
    const id = await claseDe(hipHopMartes.id, MARTES);

    const respuesta = await app.inject({
      method: 'PATCH',
      url: `/api/clases/${id}`,
      payload: { profesorId: iaru.id },
      headers: { cookie },
    });
    const horarios = await app.inject({ method: 'GET', url: '/api/horarios', headers: { cookie } });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toMatchObject({
      id,
      profesor: { id: iaru.id, nombre: 'Iaru', apellido: 'Speroni' },
      profesorTitular: erikResumen(),
      tieneCambios: true,
    });
    expect(horarios.json().items[0].profesor).toEqual(erikResumen());
  });
});

describe('PATCH /api/clases/:id para mover una clase', () => {
  beforeEach(async () => {
    await generarClases(db, MARTES);
  });

  function cambiar(id: number, cambios: Record<string, unknown>, conCookie = cookieAdmin) {
    return app.inject({ method: 'PATCH', url: `/api/clases/${id}`, payload: cambios, headers: { cookie: conCookie } });
  }

  async function horaYFechaDe(id: number) {
    const [guardada] = await db.select().from(clase).where(eq(clase.id, id));
    return `${guardada!.fecha} ${guardada!.horaInicio}`;
  }

  it('mover la clase del martes 17 al viernes 21:00 cambia solo esa clase y la marca con cambios propios', async () => {
    const id = await claseDe(hipHopMartes.id, '2026-03-17');
    const siguiente = await claseDe(hipHopMartes.id, '2026-03-24');

    const respuesta = await cambiar(id, { fecha: '2026-03-20', horaInicio: '21:00', horaFin: '22:30' });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toMatchObject({
      id,
      fecha: '2026-03-20',
      horaInicio: '21:00',
      horaFin: '22:30',
      tieneCambios: true,
    });
    expect(await horaYFechaDe(siguiente)).toBe('2026-03-24 19:00:00');
    const horarios = await app.inject({ method: 'GET', url: '/api/horarios', headers: { cookie } });
    expect(horarios.json().items[0]).toMatchObject({ diaSemana: 2, horaInicio: '19:00' });
  });

  it('volverla a mano a su día y su hora la deja sin cambios propios', async () => {
    const id = await claseDe(hipHopMartes.id, '2026-03-17');
    await cambiar(id, { fecha: '2026-03-20', horaInicio: '21:00', horaFin: '22:30' });

    const respuesta = await cambiar(id, { fecha: '2026-03-17', horaInicio: '19:00', horaFin: '20:30' });

    expect(respuesta.json()).toMatchObject({ fecha: '2026-03-17', tieneCambios: false });
  });

  it('cambiar el estilo y el nivel de una semana sola no toca el horario', async () => {
    const id = await claseDe(hipHopMartes.id, '2026-03-17');

    const respuesta = await cambiar(id, { estilo: 'Hip-Hop Workshop', nivel: null });

    expect(respuesta.json()).toMatchObject({ estilo: 'Hip-Hop Workshop', nivel: null, tieneCambios: true });
  });

  it('responde 422 si la fecha nueva cae en otra semana', async () => {
    const id = await claseDe(hipHopMartes.id, '2026-03-17');

    const respuesta = await cambiar(id, { fecha: '2026-03-23' });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'Una clase se mueve dentro de su semana: del 2026-03-16 al 2026-03-22' });
    expect(await horaYFechaDe(id)).toBe('2026-03-17 19:00:00');
  });

  it('responde 422 si la fecha nueva ya pasó', async () => {
    const id = await claseDe(hipHopMartes.id, MARTES);

    const respuesta = await cambiar(id, { fecha: '2026-03-09' });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'No se puede mover una clase a un día que ya pasó' });
  });

  it('responde 422 si la clase ya pasó', async () => {
    const pasada = await crearClaseDeTest(hipHopMartes.id, '2026-03-03');

    const respuesta = await cambiar(pasada.id, { horaInicio: '20:00', horaFin: '21:30' });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La clase del 2026-03-03 ya pasó: se corrige desde la clase, no se mueve' });
  });

  it('responde 422 si la hora de fin no es posterior a la de inicio', async () => {
    const id = await claseDe(hipHopMartes.id, '2026-03-17');

    const respuesta = await cambiar(id, { horaFin: '18:00' });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La hora de fin tiene que ser posterior a la de inicio' });
  });

  it('responde 422 y no cambia nada si un anotado tiene un pack que vence antes de la fecha nueva', async () => {
    const recepcion = await crearUsuarioDeTest({ ...RECEPCION, email: 'otra@estudio.test' });
    const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
    const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const ahora = new Date(`${MARTES}T15:00:00Z`);
    await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES);
    const id = await claseDe(hipHopMartes.id, '2026-04-07');
    await registrarAsistencia(id, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);

    const respuesta = await cambiar(id, { fecha: '2026-04-11' });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'La clase del 2026-04-07 tiene alumnos anotados con un pack que vence antes del 2026-04-11',
    });
    expect(await horaYFechaDe(id)).toBe('2026-04-07 19:00:00');
  });

  it('recepción puede poner un suplente o cancelar, pero no mover ni cambiar la hora o el estilo', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    const id = await claseDe(hipHopMartes.id, '2026-03-17');

    const suplente = await cambiar(id, { profesorId: iaru.id }, cookie);
    const cancelar = await cambiar(id, { estado: 'cancelada' }, cookie);
    const mover = await cambiar(id, { fecha: '2026-03-20' }, cookie);
    const estilo = await cambiar(id, { estilo: 'Otro' }, cookie);

    expect([suplente.statusCode, cancelar.statusCode, mover.statusCode, estilo.statusCode]).toEqual([200, 200, 403, 403]);
    expect(await horaYFechaDe(id)).toBe('2026-03-17 19:00:00');
  });
});

describe('POST /api/clases: una clase única', () => {
  const WORKSHOP = { fecha: '2026-03-14', horaInicio: '18:00', horaFin: '20:00', estilo: 'Tango', nivel: 'Workshop' };

  function crearUnica(datos: Record<string, unknown>, conCookie = cookieAdmin) {
    return app.inject({ method: 'POST', url: '/api/clases', payload: datos, headers: { cookie: conCookie } });
  }

  it('crea una clase sin horario, sin titular y con cambios propios: existe solo esa semana', async () => {
    const respuesta = await crearUnica({ ...WORKSHOP, profesorId: erik.id });

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      horarioId: null,
      fecha: '2026-03-14',
      horaInicio: '18:00',
      horaFin: '20:00',
      estilo: 'Tango',
      nivel: 'Workshop',
      estado: 'programada',
      profesor: erikResumen(),
      profesorTitular: null,
      tieneCambios: true,
      asistentes: 0,
    });
  });

  it('el generador no la repite en otras semanas', async () => {
    await crearUnica({ ...WORKSHOP, profesorId: erik.id });

    await generarClases(db, MARTES);

    const tangos = await db.select({ fecha: clase.fecha }).from(clase).where(eq(clase.estilo, 'Tango'));
    expect(tangos).toEqual([{ fecha: '2026-03-14' }]);
  });

  it('responde 422 en un día que ya pasó, 400 si la hora de fin no es posterior y 403 para recepción', async () => {
    const pasada = await crearUnica({ ...WORKSHOP, fecha: '2026-03-09', profesorId: erik.id });
    const horas = await crearUnica({ ...WORKSHOP, horaFin: '17:00', profesorId: erik.id });
    const recepcion = await crearUnica({ ...WORKSHOP, profesorId: erik.id }, cookie);

    expect([pasada.statusCode, horas.statusCode, recepcion.statusCode]).toEqual([422, 400, 403]);
    expect(pasada.json()).toEqual({ error: 'No se puede crear una clase en un día que ya pasó' });
  });

  it('recibe asistencias con el pack y suma en el detalle de la liquidación del profesor', async () => {
    const workshop = (await crearUnica({ ...WORKSHOP, profesorId: erik.id })).json();
    const recepcion = await crearUsuarioDeTest({ ...RECEPCION, email: 'otra@estudio.test' });
    const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
    const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const ahora = new Date(`${MARTES}T15:00:00Z`);
    await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES);
    await registrarAsistencia(workshop.id, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);

    const detalle = await app.inject({
      method: 'GET',
      url: `/api/liquidaciones/detalle?profesorId=${erik.id}&periodo=2026-03`,
      headers: { cookie: cookieAdmin },
    });

    expect(detalle.json()).toEqual({
      items: [{ claseId: workshop.id, fecha: '2026-03-14', estilo: 'Tango', asistentes: 1, monto: 650 }],
    });
  });
});

describe('PATCH /api/clases/:id en una clase única', () => {
  let iaru: Profesor;
  let workshop: number;

  beforeEach(async () => {
    iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/clases',
      payload: { fecha: '2026-03-14', horaInicio: '18:00', horaFin: '20:00', estilo: 'Tango', nivel: 'Workshop', profesorId: erik.id },
      headers: { cookie: cookieAdmin },
    });
    workshop = respuesta.json().id;
  });

  function cambiar(cambios: Record<string, unknown>, conCookie: string) {
    return app.inject({ method: 'PATCH', url: `/api/clases/${workshop}`, payload: cambios, headers: { cookie: conCookie } });
  }

  async function profesorYEstado() {
    const [fila] = await db
      .select({ profesorId: clase.profesorId, estado: clase.estado })
      .from(clase)
      .where(eq(clase.id, workshop));
    return fila;
  }

  const workshopDe = (profesor: { id: number; nombre: string; apellido: string }, estado: string) => ({
    id: workshop,
    horarioId: null,
    fecha: '2026-03-14',
    horaInicio: '18:00',
    horaFin: '20:00',
    estilo: 'Tango',
    nivel: 'Workshop',
    estado,
    profesor,
    profesorTitular: null,
    tieneCambios: true,
    asistentes: 0,
  });

  it('recepción recibe 403 al cambiarle el profesor, también junto con cancelarla, y no cambia nada', async () => {
    const solo = await cambiar({ profesorId: iaru.id }, cookie);
    const conCancelar = await cambiar({ estado: 'cancelada', profesorId: iaru.id }, cookie);

    expect([solo.statusCode, conCancelar.statusCode]).toEqual([403, 403]);
    expect(solo.json()).toEqual({ error: 'Una clase única no tiene suplencia: solo un administrador le cambia el profesor' });
    expect(conCancelar.json()).toEqual(solo.json());
    expect(await profesorYEstado()).toEqual({ profesorId: erik.id, estado: 'programada' });
  });

  it('el admin le cambia el profesor', async () => {
    const respuesta = await cambiar({ profesorId: iaru.id }, cookieAdmin);

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual(workshopDe({ id: iaru.id, nombre: 'Iaru', apellido: 'Speroni' }, 'programada'));
  });

  it('recepción la cancela', async () => {
    const respuesta = await cambiar({ estado: 'cancelada' }, cookie);

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual(workshopDe(erikResumen(), 'cancelada'));
  });
});

describe('DELETE /api/clases/:id', () => {
  function borrar(id: number, conCookie = cookieAdmin) {
    return app.inject({ method: 'DELETE', url: `/api/clases/${id}`, headers: { cookie: conCookie } });
  }

  async function crearWorkshop() {
    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/clases',
      payload: { fecha: '2026-03-14', horaInicio: '18:00', horaFin: '20:00', estilo: 'Tango', nivel: null, profesorId: erik.id },
      headers: { cookie: cookieAdmin },
    });
    return respuesta.json().id as number;
  }

  it('borra una clase única futura sin asistencias', async () => {
    const id = await crearWorkshop();

    const respuesta = await borrar(id);

    expect(respuesta.statusCode).toBe(204);
    expect(await db.select().from(clase).where(eq(clase.id, id))).toEqual([]);
  });

  it('una clase de un horario no se borra: se cancela', async () => {
    await generarClases(db, MARTES);
    const id = await claseDe(hipHopMartes.id, '2026-03-17');

    const respuesta = await borrar(id);

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'Una clase de un horario no se borra: se cancela' });
  });

  it('una clase única con asistencias no se borra, y recepción no puede borrar', async () => {
    const id = await crearWorkshop();
    const recepcion = await crearUsuarioDeTest({ ...RECEPCION, email: 'otra@estudio.test' });
    const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
    const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const ahora = new Date(`${MARTES}T15:00:00Z`);
    await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES);
    await registrarAsistencia(id, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);

    const conAsistencias = await borrar(id);
    const comoRecepcion = await borrar(id, cookie);

    expect([conAsistencias.statusCode, comoRecepcion.statusCode]).toEqual([422, 403]);
    expect(conAsistencias.json()).toEqual({ error: 'La clase tiene asistencias registradas. Borralas antes de quitarla' });
  });
});

describe('el titular de cada clase', () => {
  const hipHopSinCambios = () => ({
    horarioId: hipHopMartes.id,
    horaInicio: '19:00',
    horaFin: '20:30',
    estilo: 'Hip-Hop',
    nivel: 'Inicial',
    estado: 'programada',
    tieneCambios: false,
    asistentes: 0,
  });

  it('una clase generada guarda el titular de su horario, y una clase única guarda null', async () => {
    await generarClases(db, MARTES);
    const unica = await app.inject({
      method: 'POST',
      url: '/api/clases',
      payload: { fecha: '2026-03-14', horaInicio: '18:00', horaFin: '20:00', estilo: 'Tango', nivel: null, profesorId: erik.id },
      headers: { cookie: cookieAdmin },
    });

    const guardadas = await db
      .select({ id: clase.id, fecha: clase.fecha, profesorTitularId: clase.profesorTitularId })
      .from(clase)
      .where(lte(clase.fecha, '2026-03-17'))
      .orderBy(asc(clase.fecha));

    expect(guardadas).toEqual([
      { id: await claseDe(hipHopMartes.id, MARTES), fecha: MARTES, profesorTitularId: erik.id },
      { id: unica.json().id, fecha: '2026-03-14', profesorTitularId: null },
      { id: await claseDe(hipHopMartes.id, '2026-03-17'), fecha: '2026-03-17', profesorTitularId: erik.id },
    ]);
  });

  it('una clase única que pasa a ser la primera de un horario nuevo toma el titular del horario', async () => {
    const unica = await app.inject({
      method: 'POST',
      url: '/api/clases',
      payload: { fecha: '2026-03-14', horaInicio: '18:00', horaFin: '20:00', estilo: 'Tango', nivel: null, profesorId: erik.id },
      headers: { cookie: cookieAdmin },
    });
    const id = unica.json().id as number;
    const tango = await app.inject({
      method: 'POST',
      url: '/api/horarios',
      payload: { estilo: 'Tango', nivel: null, diaSemana: 6, horaInicio: '18:00', horaFin: '20:00', profesorId: erik.id, claseId: id },
      headers: { cookie: cookieAdmin },
    });

    const respuesta = await app.inject({ method: 'GET', url: `/api/clases/${id}`, headers: { cookie } });

    expect(respuesta.json()).toEqual({
      id,
      horarioId: tango.json().id,
      fecha: '2026-03-14',
      horaInicio: '18:00',
      horaFin: '20:00',
      estilo: 'Tango',
      nivel: null,
      estado: 'programada',
      profesor: erikResumen(),
      profesorTitular: erikResumen(),
      tieneCambios: false,
      asistentes: 0,
    });
  });

  describe('con el horario pasado de Erik a Lucía desde el 24', () => {
    let lucia: Profesor;

    beforeEach(async () => {
      lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz' });
      await crearClaseDeTest(hipHopMartes.id, '2026-03-03');
      await generarClases(db, MARTES);
      const cambio = await app.inject({
        method: 'PATCH',
        url: `/api/horarios/${hipHopMartes.id}`,
        payload: { profesorId: lucia.id, desde: '2026-03-23' },
        headers: { cookie: cookieAdmin },
      });
      expect(cambio.statusCode).toBe(200);
    });

    const luciaResumen = () => ({ id: lucia.id, nombre: 'Lucía', apellido: 'Paz' });

    it('las clases anteriores al 24 siguen con Erik de titular y sin cambios propios, y desde el 24 son de Lucía', async () => {
      const respuesta = await pedirClases('?desde=2026-03-03&hasta=2026-03-31');

      expect(respuesta.json().items).toEqual([
        {
          ...hipHopSinCambios(),
          id: await claseDe(hipHopMartes.id, '2026-03-03'),
          fecha: '2026-03-03',
          profesor: erikResumen(),
          profesorTitular: erikResumen(),
        },
        {
          ...hipHopSinCambios(),
          id: await claseDe(hipHopMartes.id, MARTES),
          fecha: MARTES,
          profesor: erikResumen(),
          profesorTitular: erikResumen(),
        },
        {
          ...hipHopSinCambios(),
          id: await claseDe(hipHopMartes.id, '2026-03-17'),
          fecha: '2026-03-17',
          profesor: erikResumen(),
          profesorTitular: erikResumen(),
        },
        {
          ...hipHopSinCambios(),
          id: await claseDe(hipHopMartes.id, '2026-03-24'),
          fecha: '2026-03-24',
          profesor: luciaResumen(),
          profesorTitular: luciaResumen(),
        },
        {
          ...hipHopSinCambios(),
          id: await claseDe(hipHopMartes.id, '2026-03-31'),
          fecha: '2026-03-31',
          profesor: luciaResumen(),
          profesorTitular: luciaResumen(),
        },
      ]);
    });

    it('cambiar después la hora sin desde no les pasa a Lucía las clases del 10 y del 17', async () => {
      const cambio = await app.inject({
        method: 'PATCH',
        url: `/api/horarios/${hipHopMartes.id}`,
        payload: { horaInicio: '20:00', horaFin: '21:30' },
        headers: { cookie: cookieAdmin },
      });

      expect(cambio.statusCode).toBe(200);
      const respuesta = await pedirClases(`?desde=${MARTES}&hasta=2026-03-31`);
      expect(respuesta.json().items).toEqual([
        {
          ...hipHopSinCambios(),
          id: await claseDe(hipHopMartes.id, MARTES),
          fecha: MARTES,
          profesor: erikResumen(),
          profesorTitular: erikResumen(),
          tieneCambios: true,
        },
        {
          ...hipHopSinCambios(),
          id: await claseDe(hipHopMartes.id, '2026-03-17'),
          fecha: '2026-03-17',
          profesor: erikResumen(),
          profesorTitular: erikResumen(),
          tieneCambios: true,
        },
        {
          ...hipHopSinCambios(),
          id: await claseDe(hipHopMartes.id, '2026-03-24'),
          fecha: '2026-03-24',
          horaInicio: '20:00',
          horaFin: '21:30',
          profesor: luciaResumen(),
          profesorTitular: luciaResumen(),
        },
        {
          ...hipHopSinCambios(),
          id: await claseDe(hipHopMartes.id, '2026-03-31'),
          fecha: '2026-03-31',
          horaInicio: '20:00',
          horaFin: '21:30',
          profesor: luciaResumen(),
          profesorTitular: luciaResumen(),
        },
      ]);
    });

    it('con Iaru de suplente en la clase del 17, volver al titular la devuelve a Erik y Lucía no la cobra', async () => {
      const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
      const recepcion = await crearUsuarioDeTest({ ...RECEPCION, email: 'otra@estudio.test' });
      const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
      const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
      const ahora = new Date(`${MARTES}T15:00:00Z`);
      await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES);
      const id = await claseDe(hipHopMartes.id, '2026-03-17');
      await registrarAsistencia(id, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);
      await actualizarClase(id, { profesorId: iaru.id }, MARTES, 'admin');
      const conSuplente = await app.inject({ method: 'GET', url: `/api/clases/${id}`, headers: { cookie } });

      const respuesta = await app.inject({
        method: 'PATCH',
        url: `/api/clases/${id}`,
        payload: { profesorId: conSuplente.json().profesorTitular.id },
        headers: { cookie },
      });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual({
        id,
        horarioId: hipHopMartes.id,
        fecha: '2026-03-17',
        horaInicio: '19:00',
        horaFin: '20:30',
        estilo: 'Hip-Hop',
        nivel: 'Inicial',
        estado: 'programada',
        profesor: erikResumen(),
        profesorTitular: erikResumen(),
        tieneCambios: false,
        asistentes: 1,
      });
      const detalleDeMarzo = (profesorId: number) =>
        app.inject({
          method: 'GET',
          url: `/api/liquidaciones/detalle?profesorId=${profesorId}&periodo=2026-03`,
          headers: { cookie: cookieAdmin },
        });
      expect((await detalleDeMarzo(lucia.id)).json()).toEqual({ items: [] });
      expect((await detalleDeMarzo(erik.id)).json()).toEqual({
        items: [{ claseId: id, fecha: '2026-03-17', estilo: 'Hip-Hop', asistentes: 1, monto: 650 }],
      });
    });
  });

  describe('con un cambio propio en la clase del 31 antes de pasar el horario a Lucía desde el 24', () => {
    let lucia: Profesor;
    let delTreintaYUno: number;

    beforeEach(async () => {
      lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz' });
      await generarClases(db, MARTES);
      delTreintaYUno = await claseDe(hipHopMartes.id, '2026-03-31');
    });

    const luciaResumen = () => ({ id: lucia.id, nombre: 'Lucía', apellido: 'Paz' });

    function cambiarElHorario(cambios: Record<string, unknown>) {
      return app.inject({
        method: 'PATCH',
        url: `/api/horarios/${hipHopMartes.id}`,
        payload: cambios,
        headers: { cookie: cookieAdmin },
      });
    }

    function cambiarLaClase(cambios: Record<string, unknown>) {
      return app.inject({ method: 'PATCH', url: `/api/clases/${delTreintaYUno}`, payload: cambios, headers: { cookie: cookieAdmin } });
    }

    function pedirLaClase() {
      return app.inject({ method: 'GET', url: `/api/clases/${delTreintaYUno}`, headers: { cookie } });
    }

    function detalleDeMarzo(profesorId: number) {
      return app.inject({
        method: 'GET',
        url: `/api/liquidaciones/detalle?profesorId=${profesorId}&periodo=2026-03`,
        headers: { cookie: cookieAdmin },
      });
    }

    it('con Iaru de suplente, sale suplente de Lucía y volver al titular se la da a Lucía', async () => {
      const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
      const recepcion = await crearUsuarioDeTest({ ...RECEPCION, email: 'otra@estudio.test' });
      const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
      const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
      const ahora = new Date(`${MARTES}T15:00:00Z`);
      await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES);
      await registrarAsistencia(delTreintaYUno, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);
      await cambiarLaClase({ profesorId: iaru.id });
      expect((await cambiarElHorario({ profesorId: lucia.id, desde: '2026-03-23' })).statusCode).toBe(200);

      const conSuplente = await pedirLaClase();
      const respuesta = await cambiarLaClase({ profesorId: conSuplente.json().profesorTitular.id });

      expect(conSuplente.json()).toEqual({
        ...hipHopSinCambios(),
        id: delTreintaYUno,
        fecha: '2026-03-31',
        profesor: { id: iaru.id, nombre: 'Iaru', apellido: 'Speroni' },
        profesorTitular: luciaResumen(),
        tieneCambios: true,
        asistentes: 1,
      });
      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual({
        ...hipHopSinCambios(),
        id: delTreintaYUno,
        fecha: '2026-03-31',
        profesor: luciaResumen(),
        profesorTitular: luciaResumen(),
        asistentes: 1,
      });
      expect((await detalleDeMarzo(erik.id)).json()).toEqual({ items: [] });
      expect((await detalleDeMarzo(lucia.id)).json()).toEqual({
        items: [{ claseId: delTreintaYUno, fecha: '2026-03-31', estilo: 'Hip-Hop', asistentes: 1, monto: 650 }],
      });
    });

    it('con Lucía puesta a mano, queda Lucía de titular sin cambios propios y sigue el cambio de hora siguiente', async () => {
      await cambiarLaClase({ profesorId: lucia.id });
      expect((await cambiarElHorario({ profesorId: lucia.id, desde: '2026-03-23' })).statusCode).toBe(200);

      expect((await cambiarElHorario({ horaInicio: '20:00', horaFin: '21:30' })).statusCode).toBe(200);

      expect((await pedirLaClase()).json()).toEqual({
        ...hipHopSinCambios(),
        id: delTreintaYUno,
        fecha: '2026-03-31',
        horaInicio: '20:00',
        horaFin: '21:30',
        profesor: luciaResumen(),
        profesorTitular: luciaResumen(),
      });
    });

    it('con una hora propia, sale con Lucía de titular y volverla a la hora del horario y a Lucía la deja sin cambios propios', async () => {
      await cambiarLaClase({ horaInicio: '20:00', horaFin: '21:30' });
      expect((await cambiarElHorario({ profesorId: lucia.id, desde: '2026-03-23' })).statusCode).toBe(200);
      const conHoraPropia = await pedirLaClase();

      const respuesta = await cambiarLaClase({ horaInicio: '19:00', horaFin: '20:30', profesorId: lucia.id });

      expect(conHoraPropia.json()).toEqual({
        ...hipHopSinCambios(),
        id: delTreintaYUno,
        fecha: '2026-03-31',
        horaInicio: '20:00',
        horaFin: '21:30',
        profesor: erikResumen(),
        profesorTitular: luciaResumen(),
        tieneCambios: true,
      });
      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual({
        ...hipHopSinCambios(),
        id: delTreintaYUno,
        fecha: '2026-03-31',
        profesor: luciaResumen(),
        profesorTitular: luciaResumen(),
      });
    });
  });

  describe('con Erik dado de baja', () => {
    let delDiecisiete: number;

    beforeEach(async () => {
      await generarClases(db, MARTES);
      delDiecisiete = await claseDe(hipHopMartes.id, '2026-03-17');
    });

    function cambiarLaClase(cambios: Record<string, unknown>) {
      return app.inject({ method: 'PATCH', url: `/api/clases/${delDiecisiete}`, payload: cambios, headers: { cookie } });
    }

    it('con Iaru puesta por error, volver a Erik responde 200 y la asistencia vuelve a su porcentaje', async () => {
      const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni', porcentajeBp: 4000 });
      const recepcion = await crearUsuarioDeTest({ ...RECEPCION, email: 'otra@estudio.test' });
      const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
      const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
      const ahora = new Date(`${MARTES}T15:00:00Z`);
      await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES);
      await registrarAsistencia(delDiecisiete, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);
      await actualizarProfesor(erik.id, { activo: false }, MARTES);
      expect((await cambiarLaClase({ profesorId: iaru.id })).statusCode).toBe(200);

      const respuesta = await cambiarLaClase({ profesorId: erik.id });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual({
        ...hipHopSinCambios(),
        id: delDiecisiete,
        fecha: '2026-03-17',
        profesor: erikResumen(),
        profesorTitular: erikResumen(),
        asistentes: 1,
      });
      const detalleDeMarzo = (profesorId: number) =>
        app.inject({
          method: 'GET',
          url: `/api/liquidaciones/detalle?profesorId=${profesorId}&periodo=2026-03`,
          headers: { cookie: cookieAdmin },
        });
      expect((await detalleDeMarzo(iaru.id)).json()).toEqual({ items: [] });
      expect((await detalleDeMarzo(erik.id)).json()).toEqual({
        items: [{ claseId: delDiecisiete, fecha: '2026-03-17', estilo: 'Hip-Hop', asistentes: 1, monto: 650 }],
      });
    });

    it('asignarle otro profesor dado de baja que no es su titular sigue respondiendo 422', async () => {
      const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
      await actualizarProfesor(erik.id, { activo: false }, MARTES);
      await actualizarProfesor(iaru.id, { activo: false }, MARTES);

      const respuesta = await cambiarLaClase({ profesorId: iaru.id });

      expect(respuesta.statusCode).toBe(422);
      expect(respuesta.json()).toEqual({ error: 'El profesor Iaru Speroni está dado de baja' });
      expect((await app.inject({ method: 'GET', url: `/api/clases/${delDiecisiete}`, headers: { cookie } })).json()).toEqual({
        ...hipHopSinCambios(),
        id: delDiecisiete,
        fecha: '2026-03-17',
        profesor: erikResumen(),
        profesorTitular: erikResumen(),
      });
    });
  });
});

describe('el porcentaje de las asistencias de una clase que cambia', () => {
  let delDiecisiete: number;

  beforeEach(async () => {
    await generarClases(db, MARTES);
    delDiecisiete = await claseDe(hipHopMartes.id, '2026-03-17');
    const recepcion = await crearUsuarioDeTest({ ...RECEPCION, email: 'otra@estudio.test' });
    const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
    const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const ahora = new Date(`${MARTES}T15:00:00Z`);
    await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES);
    await registrarAsistencia(delDiecisiete, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);
  });

  function asistenciasGuardadas() {
    return db
      .select({ fecha: clase.fecha, profesorId: clase.profesorId, porcentajeBp: asistencia.porcentajeBp })
      .from(asistencia)
      .innerJoin(clase, eq(clase.id, asistencia.claseId));
  }

  it('con 5000 hasta el 18 y 6000 desde el 19, mover la clase del 17 al 19 le da 6000 a la asistencia y el detalle del 19 paga 780', async () => {
    await agregarPorcentaje(erik.id, { porcentajeBp: 6000, vigenteDesde: '2026-03-19' }, MARTES);

    const respuesta = await app.inject({
      method: 'PATCH',
      url: `/api/clases/${delDiecisiete}`,
      payload: { fecha: '2026-03-19' },
      headers: { cookie: cookieAdmin },
    });
    const detalle = await app.inject({
      method: 'GET',
      url: `/api/liquidaciones/detalle?profesorId=${erik.id}&periodo=2026-03`,
      headers: { cookie: cookieAdmin },
    });

    expect(respuesta.statusCode).toBe(200);
    expect(await asistenciasGuardadas()).toEqual([{ fecha: '2026-03-19', profesorId: erik.id, porcentajeBp: 6000 }]);
    expect(detalle.json()).toEqual({
      items: [{ claseId: delDiecisiete, fecha: '2026-03-19', estilo: 'Hip-Hop', asistentes: 1, monto: 780 }],
    });
  });

  it('pasar la clase de Erik a Lucía mientras se carga un porcentaje nuevo de Erik deja la asistencia con el de Lucía', async () => {
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz', porcentajeBp: 4000 });
    const cargarPorcentajeDeErik = () =>
      app.inject({
        method: 'POST',
        url: `/api/profesores/${erik.id}/porcentajes`,
        payload: { porcentajeBp: 6000, vigenteDesde: '2026-03-15' },
        headers: { cookie: cookieAdmin },
      });
    let cambio: Promise<void> | undefined;
    let carga: ReturnType<typeof cargarPorcentajeDeErik> | undefined;

    await db.transaction(async (test) => {
      await test.execute(sql`lock table ${clase} in share mode`);
      cambio = actualizarClase(delDiecisiete, { profesorId: lucia.id }, MARTES, 'admin');
      await esperarConsultasBloqueadas(1);
      carga = cargarPorcentajeDeErik();
      await Promise.race([carga, esperarConsultasBloqueadas(2)]);
    });
    await cambio;

    expect((await carga!).statusCode).toBe(201);
    expect(await asistenciasGuardadas()).toEqual([{ fecha: '2026-03-17', profesorId: lucia.id, porcentajeBp: 4000 }]);
  });

  it('pasar la clase a Lucía cuando el porcentaje nuevo de Erik ya bloqueó a Erik espera sin trabarse y deja el de Lucía', async () => {
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz', porcentajeBp: 4000 });
    const cargarPorcentajeDeErik = () =>
      app.inject({
        method: 'POST',
        url: `/api/profesores/${erik.id}/porcentajes`,
        payload: { porcentajeBp: 6000, vigenteDesde: '2026-03-15' },
        headers: { cookie: cookieAdmin },
      });
    const pasarALucia = () =>
      app.inject({
        method: 'PATCH',
        url: `/api/clases/${delDiecisiete}`,
        payload: { profesorId: lucia.id },
        headers: { cookie: cookieAdmin },
      });
    let carga: ReturnType<typeof cargarPorcentajeDeErik> | undefined;
    let cambio: ReturnType<typeof pasarALucia> | undefined;

    await db.transaction(async (test) => {
      await test.execute(sql`lock table ${porcentajeProfesor} in share mode`);
      carga = cargarPorcentajeDeErik();
      await esperarConsultasBloqueadas(1);
      cambio = pasarALucia();
      await esperarConsultasBloqueadas(2);
    });

    expect((await carga!).statusCode).toBe(201);
    expect((await cambio!).statusCode).toBe(200);
    expect(await asistenciasGuardadas()).toEqual([{ fecha: '2026-03-17', profesorId: lucia.id, porcentajeBp: 4000 }]);
  });
});

describe('mover la clase del 17 al 21 mientras se acorta al 18 el pack de Martina', () => {
  let delDiecisiete: number;
  let pagoId: number;

  beforeEach(async () => {
    await generarClases(db, MARTES);
    delDiecisiete = await claseDe(hipHopMartes.id, '2026-03-17');
    const recepcion = await crearUsuarioDeTest({ ...RECEPCION, email: 'otra@estudio.test' });
    const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
    const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const ahora = new Date(`${MARTES}T15:00:00Z`);
    pagoId = (await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES)).id;
    await registrarAsistencia(delDiecisiete, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);
  });

  function mover() {
    return app.inject({
      method: 'PATCH',
      url: `/api/clases/${delDiecisiete}`,
      payload: { fecha: '2026-03-21' },
      headers: { cookie: cookieAdmin },
    });
  }

  function acortar() {
    return app.inject({
      method: 'PATCH',
      url: `/api/pagos/${pagoId}/vencimiento`,
      payload: { venceEl: '2026-03-18' },
      headers: { cookie: cookieAdmin },
    });
  }

  async function claseYVencimiento() {
    const [guardada] = await db.select({ fecha: clase.fecha }).from(clase).where(eq(clase.id, delDiecisiete));
    const [guardado] = await db.select({ venceEl: pago.venceEl }).from(pago).where(eq(pago.id, pagoId));
    return { clase: guardada!.fecha, venceEl: guardado!.venceEl };
  }

  it('si el vencimiento ya tomó el pago, el cambio de la clase lo espera y responde 422', async () => {
    let acortado: ReturnType<typeof acortar> | undefined;
    let movida: ReturnType<typeof mover> | undefined;

    await db.transaction(async (test) => {
      await test.execute(sql`lock table ${pago} in share mode`);
      acortado = acortar();
      await esperarConsultasBloqueadas(1);
      movida = mover();
      await Promise.race([movida, esperarConsultasBloqueadas(2)]);
    });

    expect((await acortado!).statusCode).toBe(200);
    const respuesta = await movida!;
    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'La clase del 2026-03-17 tiene alumnos anotados con un pack que vence antes del 2026-03-21',
    });
    expect(await claseYVencimiento()).toEqual({ clase: '2026-03-17', venceEl: '2026-03-18' });
  });

  it('si el cambio de la clase ya tomó el pago, el vencimiento lo espera y responde 422', async () => {
    let movida: ReturnType<typeof mover> | undefined;
    let acortado: ReturnType<typeof acortar> | undefined;

    await db.transaction(async (test) => {
      await test.execute(sql`lock table ${clase} in share mode`);
      movida = mover();
      await esperarConsultasBloqueadas(1);
      acortado = acortar();
      await Promise.race([acortado, esperarConsultasBloqueadas(2)]);
    });

    expect((await movida!).statusCode).toBe(200);
    const respuesta = await acortado!;
    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'El pago tiene una clase anotada el 2026-03-21: el vencimiento no puede ser anterior',
    });
    expect(await claseYVencimiento()).toEqual({ clase: '2026-03-21', venceEl: '2026-04-10' });
  });
});

describe('GET /api/clases/:id', () => {
  it('devuelve la clase con su hora, su estilo y el titular del horario', async () => {
    await generarClases(db, MARTES);
    const id = await claseDe(hipHopMartes.id, MARTES);

    const respuesta = await app.inject({ method: 'GET', url: `/api/clases/${id}`, headers: { cookie } });

    expect(respuesta.json()).toEqual({
      id,
      horarioId: hipHopMartes.id,
      fecha: MARTES,
      horaInicio: '19:00',
      horaFin: '20:30',
      estilo: 'Hip-Hop',
      nivel: 'Inicial',
      estado: 'programada',
      profesor: erikResumen(),
      profesorTitular: erikResumen(),
      tieneCambios: false,
      asistentes: 0,
    });
  });
});
