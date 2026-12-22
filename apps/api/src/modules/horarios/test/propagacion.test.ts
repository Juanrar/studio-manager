import { asc, eq, sql } from 'drizzle-orm';
import type { Clase, Profesor } from '@studio/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { ADMIN, RECEPCION, crearAppDeTest, crearUsuarioDeTest, loguear, relojFijo } from '../../../../test/app.ts';
import { esperarConsultasBloqueadas } from '../../../../test/bloqueos.ts';
import { levantarBaseDeTest, type BaseDeTest } from '../../../../test/db.ts';
import { crearAlumnoDeTest, crearClaseDeTest, crearHorarioDeTest, crearPackDeTest, crearProfesorDeTest } from '../../../../test/fabricas.ts';
import { db } from '../../../db/client.ts';
import { asistencia, clase, pago, porcentajeProfesor } from '../../../db/schema.ts';
import { registrarAsistencia } from '../../asistencias/asistencias.service.ts';
import { actualizarClase } from '../../clases/clases.service.ts';
import { registrarPago } from '../../pagos/pagos.service.ts';
import { agregarPorcentaje } from '../../profesores/profesores.service.ts';
import { actualizarHorario, generarClases } from '../horarios.service.ts';

let base: BaseDeTest;
let erik: Profesor;

const HOY = '2026-10-08';
const JUEVES_DEL_HORIZONTE = [
  '2026-10-08',
  '2026-10-15',
  '2026-10-22',
  '2026-10-29',
  '2026-11-05',
  '2026-11-12',
  '2026-11-19',
  '2026-11-26',
  '2026-12-03',
];

beforeAll(async () => {
  base = await levantarBaseDeTest();
});

afterAll(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
});

const salsaDelJueves = (hoy?: string) =>
  crearHorarioDeTest(erik.id, { estilo: 'Salsa', nivel: 'Inicial', diaSemana: 4, horaInicio: '20:00', horaFin: '21:00' }, hoy);

function clasesGuardadas() {
  return db.select().from(clase).orderBy(asc(clase.fecha), asc(clase.id));
}

describe('generarClases', () => {
  it('crea una clase por semana del horizonte, el día del horario y con sus datos copiados', async () => {
    const salsa = await salsaDelJueves();

    const creadas = await generarClases(db, HOY);

    const guardadas = await clasesGuardadas();
    expect(creadas).toBe(9);
    expect(guardadas.map((c) => c.fecha)).toEqual(JUEVES_DEL_HORIZONTE);
    expect(guardadas[0]).toEqual({
      id: expect.any(Number),
      horarioId: salsa.id,
      semana: '2026-10-05',
      fecha: '2026-10-08',
      horaInicio: '20:00:00',
      horaFin: '21:00:00',
      estilo: 'Salsa',
      nivel: 'Inicial',
      profesorId: erik.id,
      profesorTitularId: erik.id,
      estado: 'programada',
    });
    expect(guardadas.at(-1)?.semana).toBe('2026-11-30');
  });

  it('correrlo dos veces deja las mismas clases', async () => {
    await salsaDelJueves();

    await generarClases(db, HOY);
    const segunda = await generarClases(db, HOY);

    expect(segunda).toBe(0);
    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(JUEVES_DEL_HORIZONTE);
  });

  it('una clase movida a otro día de su semana no hace que se cree otra en el día del horario', async () => {
    await salsaDelJueves();
    await generarClases(db, HOY);
    await db.update(clase).set({ fecha: '2026-10-16' }).where(eq(clase.fecha, '2026-10-15'));

    await generarClases(db, HOY);

    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual([
      '2026-10-08',
      '2026-10-16',
      ...JUEVES_DEL_HORIZONTE.slice(2),
    ]);
  });

  it('un horario que rige desde la semana del 19 de octubre no tiene clases antes', async () => {
    await salsaDelJueves('2026-10-19');

    await generarClases(db, HOY);

    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(JUEVES_DEL_HORIZONTE.slice(2));
  });

  it('no crea clases en semanas pasadas, aunque el horario rija desde antes', async () => {
    await salsaDelJueves();

    await generarClases(db, HOY);

    expect((await clasesGuardadas())[0]?.fecha).toBe('2026-10-08');
  });

  it('un horario dado de baja no genera clases', async () => {
    const salsa = await salsaDelJueves();
    await actualizarHorario(salsa.id, { activo: false }, new Date(`${HOY}T15:00:00Z`));

    expect(await generarClases(db, HOY)).toBe(0);
    expect(await clasesGuardadas()).toEqual([]);
  });

  it('con un horario elegido, genera solo las clases de ese horario', async () => {
    const salsa = await salsaDelJueves();
    await crearHorarioDeTest(erik.id, { estilo: 'Tango', diaSemana: 5 });

    await generarClases(db, HOY, salsa.id);

    expect(new Set((await clasesGuardadas()).map((c) => c.estilo))).toEqual(new Set(['Salsa']));
  });
});

describe('POST /api/horarios', () => {
  it('crea las clases del horizonte del horario sin esperar a la tarea', async () => {
    const app = await crearAppDeTest();
    await crearUsuarioDeTest(ADMIN);
    const cookie = await loguear(app, ADMIN.email, ADMIN.password);

    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/horarios',
      payload: { estilo: 'Hip-Hop', nivel: null, diaSemana: 2, horaInicio: '19:00', horaFin: '20:30', profesorId: erik.id },
      headers: { cookie },
    });
    await app.close();

    expect(respuesta.statusCode).toBe(201);
    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual([
      '2026-03-10',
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

describe('PATCH /api/horarios/:id', () => {
  const MARTES = '2026-03-10';
  const MARTES_DEL_HORIZONTE = [
    '2026-03-10',
    '2026-03-17',
    '2026-03-24',
    '2026-03-31',
    '2026-04-07',
    '2026-04-14',
    '2026-04-21',
    '2026-04-28',
  ];
  const JUEVES_DESDE_EL_12 = [
    '2026-03-12',
    '2026-03-19',
    '2026-03-26',
    '2026-04-02',
    '2026-04-09',
    '2026-04-16',
    '2026-04-23',
    '2026-04-30',
  ];
  let app: FastifyInstance;
  let cookie: string;
  let hipHop: { id: number };

  beforeEach(async () => {
    app = await crearAppDeTest();
    await crearUsuarioDeTest(ADMIN);
    cookie = await loguear(app, ADMIN.email, ADMIN.password);
    hipHop = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2, horaInicio: '19:00', horaFin: '20:30' });
    await crearClaseDeTest(hipHop.id, '2026-03-03');
    await generarClases(db, MARTES);
  });

  afterEach(async () => {
    await app.close();
  });

  function cambiarHorario(cambios: Record<string, unknown>) {
    return app.inject({ method: 'PATCH', url: `/api/horarios/${hipHop.id}`, payload: cambios, headers: { cookie } });
  }

  async function claseDel(fecha: string) {
    const [encontrada] = await db.select().from(clase).where(eq(clase.fecha, fecha));
    return encontrada!;
  }

  async function anotarAMartinaEl(fecha: string): Promise<number> {
    const recepcion = await crearUsuarioDeTest(RECEPCION);
    const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
    const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const ahora = new Date(`${MARTES}T15:00:00Z`);
    const pago = await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES);
    await registrarAsistencia((await claseDel(fecha)).id, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);
    return pago.id;
  }

  function asistenciasGuardadas() {
    return db
      .select({ fecha: clase.fecha, profesorId: clase.profesorId, porcentajeBp: asistencia.porcentajeBp })
      .from(asistencia)
      .innerJoin(clase, eq(clase.id, asistencia.claseId))
      .orderBy(asc(clase.fecha));
  }

  function detalleDeMarzo(profesorId: number) {
    return app.inject({
      method: 'GET',
      url: `/api/liquidaciones/detalle?profesorId=${profesorId}&periodo=2026-03`,
      headers: { cookie },
    });
  }

  it('cambiar la hora cambia las clases desde hoy, salvo la que tiene suplente y la de la semana pasada', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    await actualizarClase((await claseDel('2026-03-17')).id, { profesorId: iaru.id }, MARTES, 'admin');

    const respuesta = await cambiarHorario({ horaInicio: '20:00', horaFin: '21:30' });

    expect(respuesta.statusCode).toBe(200);
    expect((await clasesGuardadas()).map((c) => `${c.fecha} ${c.horaInicio}`)).toEqual([
      '2026-03-03 19:00:00',
      '2026-03-10 20:00:00',
      '2026-03-17 19:00:00',
      ...MARTES_DEL_HORIZONTE.slice(2).map((fecha) => `${fecha} 20:00:00`),
    ]);
  });

  it('cambiar el día mueve cada clase a ese día de su semana, sin pasar a días que ya pasaron', async () => {
    const respuesta = await cambiarHorario({ diaSemana: 1 });

    expect(respuesta.statusCode).toBe(200);
    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual([
      '2026-03-03',
      '2026-03-10',
      '2026-03-16',
      '2026-03-23',
      '2026-03-30',
      '2026-04-06',
      '2026-04-13',
      '2026-04-20',
      '2026-04-27',
    ]);
  });

  it('cambiar el día con un alumno anotado cuyo pack vence antes de la fecha nueva da 422 y no cambia nada', async () => {
    await anotarAMartinaEl('2026-04-07');

    const respuesta = await cambiarHorario({ diaSemana: 6 });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'La clase del 2026-04-07 tiene alumnos anotados con un pack que vence antes del 2026-04-11',
    });
    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(['2026-03-03', ...MARTES_DEL_HORIZONTE]);
    const horarios = await app.inject({ method: 'GET', url: '/api/horarios', headers: { cookie } });
    expect(horarios.json().items[0].diaSemana).toBe(2);
  });

  describe('pasar el horario al sábado mientras se acorta al 12 el pack de Martina, anotada el martes 10', () => {
    let pagoId: number;

    beforeEach(async () => {
      pagoId = await anotarAMartinaEl(MARTES);
    });

    function acortar() {
      return app.inject({
        method: 'PATCH',
        url: `/api/pagos/${pagoId}/vencimiento`,
        payload: { venceEl: '2026-03-12' },
        headers: { cookie },
      });
    }

    async function anotadaYVencimiento() {
      const [guardado] = await db.select({ venceEl: pago.venceEl }).from(pago).where(eq(pago.id, pagoId));
      return { asistencias: await asistenciasGuardadas(), venceEl: guardado!.venceEl };
    }

    it('si el vencimiento ya tomó el pago, el cambio del horario lo espera y responde 422', async () => {
      let acortado: ReturnType<typeof acortar> | undefined;
      let cambio: ReturnType<typeof cambiarHorario> | undefined;

      await db.transaction(async (test) => {
        await test.execute(sql`lock table ${pago} in share mode`);
        acortado = acortar();
        await esperarConsultasBloqueadas(1);
        cambio = cambiarHorario({ diaSemana: 6 });
        await Promise.race([cambio, esperarConsultasBloqueadas(2)]);
      });

      expect((await acortado!).statusCode).toBe(200);
      const respuesta = await cambio!;
      expect(respuesta.statusCode).toBe(422);
      expect(respuesta.json()).toEqual({
        error: 'La clase del 2026-03-10 tiene alumnos anotados con un pack que vence antes del 2026-03-14',
      });
      expect(await anotadaYVencimiento()).toEqual({
        asistencias: [{ fecha: MARTES, profesorId: erik.id, porcentajeBp: 5000 }],
        venceEl: '2026-03-12',
      });
    });

    it('si el cambio del horario ya tomó el pago, el vencimiento lo espera y responde 422', async () => {
      let cambio: ReturnType<typeof cambiarHorario> | undefined;
      let acortado: ReturnType<typeof acortar> | undefined;

      await db.transaction(async (test) => {
        await test.execute(sql`lock table ${asistencia} in share mode`);
        cambio = cambiarHorario({ diaSemana: 6 });
        await esperarConsultasBloqueadas(1);
        acortado = acortar();
        await Promise.race([acortado, esperarConsultasBloqueadas(2)]);
      });

      expect((await cambio!).statusCode).toBe(200);
      const respuesta = await acortado!;
      expect(respuesta.statusCode).toBe(422);
      expect(respuesta.json()).toEqual({
        error: 'El pago tiene una clase anotada el 2026-03-14: el vencimiento no puede ser anterior',
      });
      expect(await anotadaYVencimiento()).toEqual({
        asistencias: [{ fecha: '2026-03-14', profesorId: erik.id, porcentajeBp: 5000 }],
        venceEl: '2026-04-10',
      });
    });
  });

  it('pasar el horario al sábado mientras se anota en Salsa el 19 a Martina, con su segundo pack el 17 y el primero el 24, responde a los dos', async () => {
    const recepcion = await crearUsuarioDeTest(RECEPCION);
    const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
    const ahora = new Date(`${MARTES}T15:00:00Z`);
    const comprar = async (nombre: string, cantidadClases: number, precio: number) => {
      const pack = await crearPackDeTest({ nombre, cantidadClases, precio });
      return (await registrarPago({ alumnoId: martina.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES)).id;
    };
    const packX1 = await comprar('Pack x1', 1, 1500);
    const packX4 = await comprar('Pack x4', 4, 5200);
    await registrarAsistencia((await claseDel('2026-03-24')).id, { alumnoId: martina.id }, recepcion.id, ahora, MARTES);
    const delDiecisiete = await registrarAsistencia(
      (await claseDel('2026-03-17')).id,
      { alumnoId: martina.id },
      recepcion.id,
      ahora,
      MARTES,
    );
    const salsa = await crearHorarioDeTest(erik.id, { estilo: 'Salsa', diaSemana: 4, horaInicio: '20:00', horaFin: '21:00' });
    const salsaDel19 = await crearClaseDeTest(salsa.id, '2026-03-19');
    const anotarEnSalsa = () =>
      app.inject({
        method: 'POST',
        url: `/api/clases/${salsaDel19.id}/asistencias`,
        payload: { alumnoId: martina.id },
        headers: { cookie },
      });
    let cambio: ReturnType<typeof cambiarHorario> | undefined;
    let anotada: ReturnType<typeof anotarEnSalsa> | undefined;

    await db.transaction(async (test) => {
      await test.select({ id: asistencia.id }).from(asistencia).where(eq(asistencia.id, delDiecisiete.id)).for('update');
      cambio = cambiarHorario({ diaSemana: 6 });
      await esperarConsultasBloqueadas(1);
      anotada = anotarEnSalsa();
      await Promise.race([anotada, esperarConsultasBloqueadas(2)]);
    });

    expect((await cambio!).statusCode).toBe(200);
    expect((await anotada!).statusCode).toBe(201);
    expect(
      await db
        .select({ fecha: clase.fecha, estilo: clase.estilo, pagoId: asistencia.pagoId })
        .from(asistencia)
        .innerJoin(clase, eq(clase.id, asistencia.claseId))
        .orderBy(asc(clase.fecha)),
    ).toEqual([
      { fecha: '2026-03-19', estilo: 'Salsa', pagoId: packX4 },
      { fecha: '2026-03-21', estilo: 'Hip-Hop', pagoId: packX4 },
      { fecha: '2026-03-28', estilo: 'Hip-Hop', pagoId: packX1 },
    ]);
  });

  it('dar de baja un horario borra sus clases desde hoy sin asistencias y conserva la de la semana pasada', async () => {
    const respuesta = await cambiarHorario({ activo: false });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json().activo).toBe(false);
    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(['2026-03-03']);
  });

  it('dar de baja un horario con un alumno anotado en una clase futura da 422 y no borra nada', async () => {
    await anotarAMartinaEl('2026-03-24');

    const respuesta = await cambiarHorario({ activo: false });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'El horario de Hip-Hop tiene alumnos anotados el 2026-03-24. Quitalos antes de darlo de baja',
    });
    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(['2026-03-03', ...MARTES_DEL_HORIZONTE]);
  });

  it('aplicar a todas desde una semana cambia esa semana y las siguientes; las anteriores y la que tiene suplente quedan', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    await actualizarClase((await claseDel('2026-04-07')).id, { profesorId: iaru.id }, MARTES, 'admin');
    const delVeinticuatro = (await claseDel('2026-03-24')).id;
    await actualizarClase(delVeinticuatro, { horaInicio: '20:00', horaFin: '21:30' }, MARTES, 'admin');

    const respuesta = await cambiarHorario({ horaInicio: '20:00', horaFin: '21:30', desde: '2026-03-23' });

    expect(respuesta.statusCode).toBe(200);
    expect((await clasesGuardadas()).map((c) => `${c.fecha} ${c.horaInicio}`)).toEqual([
      '2026-03-03 19:00:00',
      '2026-03-10 19:00:00',
      '2026-03-17 19:00:00',
      '2026-03-24 20:00:00',
      '2026-03-31 20:00:00',
      '2026-04-07 19:00:00',
      '2026-04-14 20:00:00',
      '2026-04-21 20:00:00',
      '2026-04-28 20:00:00',
    ]);
    const semana = await app.inject({ method: 'GET', url: '/api/clases?desde=2026-03-23&hasta=2026-03-29', headers: { cookie } });
    expect(semana.json().items).toEqual([expect.objectContaining({ id: delVeinticuatro, tieneCambios: false })]);
  });

  it('con una clase por cada cambio propio, siguen al horario exactamente las que la grilla mostraba sin cambios', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz' });
    const cambiarClaseDel = async (fecha: string, cambios: Record<string, unknown>) => {
      const { id } = await claseDel(fecha);
      const respuesta = await app.inject({ method: 'PATCH', url: `/api/clases/${id}`, payload: cambios, headers: { cookie } });
      expect(respuesta.statusCode).toBe(200);
    };
    const clasesDeLaGrilla = async () => {
      const respuesta = await app.inject({ method: 'GET', url: '/api/clases?desde=2026-03-02&hasta=2026-05-03', headers: { cookie } });
      return (respuesta.json().items as Clase[]).map((c) => ({
        fecha: c.fecha,
        horaInicio: c.horaInicio,
        horaFin: c.horaFin,
        estilo: c.estilo,
        nivel: c.nivel,
        profesor: c.profesor.apellido,
        estado: c.estado,
        tieneCambios: c.tieneCambios,
      }));
    };
    const igualAlHorario = { horaInicio: '19:00', horaFin: '20:30', estilo: 'Hip-Hop', nivel: 'Inicial', profesor: 'Zapata', estado: 'programada' };

    await cambiarClaseDel('2026-03-10', { fecha: '2026-03-11' });
    await cambiarClaseDel('2026-03-17', { horaInicio: '18:00' });
    await cambiarClaseDel('2026-03-24', { horaFin: '21:00' });
    await cambiarClaseDel('2026-03-31', { estilo: 'Urbano' });
    await cambiarClaseDel('2026-04-07', { nivel: 'Avanzado' });
    await cambiarClaseDel('2026-04-14', { profesorId: iaru.id });
    await cambiarClaseDel('2026-04-21', { estado: 'cancelada' });

    const conCambiosPropios = [
      { ...igualAlHorario, fecha: '2026-03-11', tieneCambios: true },
      { ...igualAlHorario, fecha: '2026-03-17', horaInicio: '18:00', tieneCambios: true },
      { ...igualAlHorario, fecha: '2026-03-24', horaFin: '21:00', tieneCambios: true },
      { ...igualAlHorario, fecha: '2026-03-31', estilo: 'Urbano', tieneCambios: true },
      { ...igualAlHorario, fecha: '2026-04-07', nivel: 'Avanzado', tieneCambios: true },
      { ...igualAlHorario, fecha: '2026-04-14', profesor: 'Speroni', tieneCambios: true },
      { ...igualAlHorario, fecha: '2026-04-21', estado: 'cancelada', tieneCambios: true },
    ];
    const semanaPasada = { ...igualAlHorario, fecha: '2026-03-03', tieneCambios: false };
    expect(await clasesDeLaGrilla()).toEqual([
      semanaPasada,
      ...conCambiosPropios,
      { ...igualAlHorario, fecha: '2026-04-28', tieneCambios: false },
    ]);

    const respuesta = await cambiarHorario({
      diaSemana: 4,
      horaInicio: '20:00',
      horaFin: '21:30',
      estilo: 'Dancehall',
      nivel: 'Intermedio',
      profesorId: lucia.id,
    });

    expect(respuesta.statusCode).toBe(200);
    expect(await clasesDeLaGrilla()).toEqual([
      semanaPasada,
      ...conCambiosPropios,
      {
        fecha: '2026-04-30',
        horaInicio: '20:00',
        horaFin: '21:30',
        estilo: 'Dancehall',
        nivel: 'Intermedio',
        profesor: 'Paz',
        estado: 'programada',
        tieneCambios: false,
      },
    ]);
  });

  it('un suplente puesto mientras el cambio de hora esperaba la clase conserva su clase y su hora', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni' });
    const del24 = await claseDel('2026-03-24');
    const cambiarLaHora = async () => cambiarHorario({ horaInicio: '20:00', horaFin: '21:30' });
    let cambio: ReturnType<typeof cambiarLaHora> | undefined;

    await db.transaction(async (suplencia) => {
      await suplencia.select({ id: clase.id }).from(clase).where(eq(clase.id, del24.id)).for('update');
      await suplencia.update(clase).set({ profesorId: iaru.id }).where(eq(clase.id, del24.id));
      cambio = cambiarLaHora();
      await esperarConsultasBloqueadas();
    });

    expect((await cambio!).statusCode).toBe(200);
    const claseDeHipHop = (semana: string, fecha: string, horaInicio: string, horaFin: string) => ({
      id: expect.any(Number),
      horarioId: hipHop.id,
      semana,
      fecha,
      horaInicio,
      horaFin,
      estilo: 'Hip-Hop',
      nivel: 'Inicial',
      profesorId: erik.id,
      profesorTitularId: erik.id,
      estado: 'programada',
    });
    expect(await clasesGuardadas()).toEqual([
      claseDeHipHop('2026-03-02', '2026-03-03', '19:00:00', '20:30:00'),
      claseDeHipHop('2026-03-09', '2026-03-10', '20:00:00', '21:30:00'),
      claseDeHipHop('2026-03-16', '2026-03-17', '20:00:00', '21:30:00'),
      { ...claseDeHipHop('2026-03-23', '2026-03-24', '19:00:00', '20:30:00'), id: del24.id, profesorId: iaru.id },
      claseDeHipHop('2026-03-30', '2026-03-31', '20:00:00', '21:30:00'),
      claseDeHipHop('2026-04-06', '2026-04-07', '20:00:00', '21:30:00'),
      claseDeHipHop('2026-04-13', '2026-04-14', '20:00:00', '21:30:00'),
      claseDeHipHop('2026-04-20', '2026-04-21', '20:00:00', '21:30:00'),
      claseDeHipHop('2026-04-27', '2026-04-28', '20:00:00', '21:30:00'),
    ]);
  });

  it('pasar el horario a Lucía mientras se carga un porcentaje nuevo de Erik deja las asistencias con el de Lucía', async () => {
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz', porcentajeBp: 4000 });
    const recepcion = await crearUsuarioDeTest(RECEPCION);
    const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const ahora = new Date(`${MARTES}T15:00:00Z`);
    const anotar = async (nombre: string, fecha: string) => {
      const alumna = await crearAlumnoDeTest({ nombre, apellido: 'García' });
      await registrarPago({ alumnoId: alumna.id, packId: pack.id, medio: 'efectivo' }, recepcion.id, ahora, MARTES);
      return registrarAsistencia((await claseDel(fecha)).id, { alumnoId: alumna.id }, recepcion.id, ahora, MARTES);
    };
    await anotar('Martina', '2026-03-17');
    const deSofia = await anotar('Sofía', '2026-03-24');
    await agregarPorcentaje(erik.id, { porcentajeBp: 7000, vigenteDesde: '2026-03-24' }, MARTES);
    const cargarPorcentajeDeErik = () =>
      app.inject({
        method: 'POST',
        url: `/api/profesores/${erik.id}/porcentajes`,
        payload: { porcentajeBp: 6000, vigenteDesde: '2026-03-15' },
        headers: { cookie },
      });
    let cambio: ReturnType<typeof cambiarHorario> | undefined;
    let carga: ReturnType<typeof cargarPorcentajeDeErik> | undefined;

    await db.transaction(async (test) => {
      await test.select({ id: asistencia.id }).from(asistencia).where(eq(asistencia.id, deSofia.id)).for('update');
      cambio = cambiarHorario({ profesorId: lucia.id });
      await esperarConsultasBloqueadas(1);
      carga = cargarPorcentajeDeErik();
      await Promise.race([carga, esperarConsultasBloqueadas(2)]);
    });

    expect((await cambio!).statusCode).toBe(200);
    expect((await carga!).statusCode).toBe(201);
    expect(await asistenciasGuardadas()).toEqual([
      { fecha: '2026-03-17', profesorId: lucia.id, porcentajeBp: 4000 },
      { fecha: '2026-03-24', profesorId: lucia.id, porcentajeBp: 4000 },
    ]);
  });

  it('pasar el horario a Lucía cuando el porcentaje nuevo de Erik ya bloqueó a Erik espera sin trabarse y deja el de Lucía', async () => {
    const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz', porcentajeBp: 4000 });
    await anotarAMartinaEl(MARTES);
    const cargarPorcentajeDeErik = () =>
      app.inject({
        method: 'POST',
        url: `/api/profesores/${erik.id}/porcentajes`,
        payload: { porcentajeBp: 6000, vigenteDesde: MARTES },
        headers: { cookie },
      });
    let carga: ReturnType<typeof cargarPorcentajeDeErik> | undefined;
    let cambio: ReturnType<typeof cambiarHorario> | undefined;

    await db.transaction(async (test) => {
      await test.execute(sql`lock table ${porcentajeProfesor} in share mode`);
      carga = cargarPorcentajeDeErik();
      await esperarConsultasBloqueadas(1);
      cambio = cambiarHorario({ profesorId: lucia.id });
      await esperarConsultasBloqueadas(2);
    });

    expect((await carga!).statusCode).toBe(201);
    expect((await cambio!).statusCode).toBe(200);
    expect(await asistenciasGuardadas()).toEqual([{ fecha: MARTES, profesorId: lucia.id, porcentajeBp: 4000 }]);
  });

  it('el martes 10 a las 12, pasar el horario al jueves mueve la clase de las 19 al 12 con su asistencia', async () => {
    await anotarAMartinaEl(MARTES);

    const respuesta = await cambiarHorario({ diaSemana: 4 });

    expect(respuesta.statusCode).toBe(200);
    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(['2026-03-03', ...JUEVES_DESDE_EL_12]);
    expect(await asistenciasGuardadas()).toEqual([{ fecha: '2026-03-12', profesorId: erik.id, porcentajeBp: 5000 }]);
  });

  it('con 6000 desde el jueves 19, pasar el horario al jueves le da 6000 a la asistencia de la clase que pasa del 17 al 19', async () => {
    await anotarAMartinaEl('2026-03-17');
    await agregarPorcentaje(erik.id, { porcentajeBp: 6000, vigenteDesde: '2026-03-19' }, MARTES);

    const respuesta = await cambiarHorario({ diaSemana: 4 });

    expect(respuesta.statusCode).toBe(200);
    expect(await asistenciasGuardadas()).toEqual([{ fecha: '2026-03-19', profesorId: erik.id, porcentajeBp: 6000 }]);
    expect((await detalleDeMarzo(erik.id)).json()).toEqual({
      items: [{ claseId: (await claseDel('2026-03-19')).id, fecha: '2026-03-19', estilo: 'Hip-Hop', asistentes: 1, monto: 780 }],
    });
  });

  it('el martes 10 a las 12, adelantar la hora a las 11 deja la clase del 10 a las 19', async () => {
    const respuesta = await cambiarHorario({ horaInicio: '11:00', horaFin: '12:30' });

    expect(respuesta.statusCode).toBe(200);
    expect((await clasesGuardadas()).map((c) => `${c.fecha} ${c.horaInicio}`)).toEqual([
      '2026-03-03 19:00:00',
      '2026-03-10 19:00:00',
      ...MARTES_DEL_HORIZONTE.slice(1).map((fecha) => `${fecha} 11:00:00`),
    ]);
  });

  describe('el martes 10 a las 22, con la clase de las 19 ya dada', () => {
    beforeEach(async () => {
      await app.close();
      app = await crearAppDeTest({ reloj: relojFijo(new Date('2026-03-11T01:00:00Z')) });
      cookie = await loguear(app, ADMIN.email, ADMIN.password);
    });

    it('pasar el horario al jueves deja la clase del 10 con la asistencia de Martina y pasa al jueves las clases desde el 17', async () => {
      await anotarAMartinaEl(MARTES);

      const respuesta = await cambiarHorario({ diaSemana: 4 });

      expect(respuesta.statusCode).toBe(200);
      expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(['2026-03-03', MARTES, ...JUEVES_DESDE_EL_12.slice(1)]);
      expect(await asistenciasGuardadas()).toEqual([{ fecha: MARTES, profesorId: erik.id, porcentajeBp: 5000 }]);
    });

    it('cambiar el titular a Lucía deja la clase del 10 y su asistencia con Erik, y su liquidación de marzo', async () => {
      const lucia = await crearProfesorDeTest({ nombre: 'Lucía', apellido: 'Paz', porcentajeBp: 6000 });
      await anotarAMartinaEl(MARTES);
      const delDiez = await claseDel(MARTES);

      const respuesta = await cambiarHorario({ profesorId: lucia.id });

      expect(respuesta.statusCode).toBe(200);
      expect(await claseDel(MARTES)).toEqual({
        id: delDiez.id,
        horarioId: hipHop.id,
        semana: '2026-03-09',
        fecha: MARTES,
        horaInicio: '19:00:00',
        horaFin: '20:30:00',
        estilo: 'Hip-Hop',
        nivel: 'Inicial',
        profesorId: erik.id,
        profesorTitularId: erik.id,
        estado: 'programada',
      });
      expect(await asistenciasGuardadas()).toEqual([{ fecha: MARTES, profesorId: erik.id, porcentajeBp: 5000 }]);
      expect((await detalleDeMarzo(erik.id)).json()).toEqual({
        items: [{ claseId: delDiez.id, fecha: MARTES, estilo: 'Hip-Hop', asistentes: 1, monto: 650 }],
      });
      expect((await detalleDeMarzo(lucia.id)).json()).toEqual({ items: [] });
    });

    it('dar de baja el horario conserva la clase del 10 con su asistencia y borra las clases desde el 17', async () => {
      await anotarAMartinaEl(MARTES);

      const respuesta = await cambiarHorario({ activo: false });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual({
        id: hipHop.id,
        estilo: 'Hip-Hop',
        nivel: 'Inicial',
        diaSemana: 2,
        horaInicio: '19:00',
        horaFin: '20:30',
        profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
        activo: false,
      });
      expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(['2026-03-03', MARTES]);
      expect(await asistenciasGuardadas()).toEqual([{ fecha: MARTES, profesorId: erik.id, porcentajeBp: 5000 }]);
    });

    it('cambiar la hora de inicio no cambia la de la clase del 10', async () => {
      const respuesta = await cambiarHorario({ horaInicio: '20:00' });

      expect(respuesta.statusCode).toBe(200);
      expect((await clasesGuardadas()).map((c) => `${c.fecha} ${c.horaInicio}`)).toEqual([
        '2026-03-03 19:00:00',
        '2026-03-10 19:00:00',
        ...MARTES_DEL_HORIZONTE.slice(1).map((fecha) => `${fecha} 20:00:00`),
      ]);
    });
  });

  it('quitar de todas desde una semana borra esa semana y las siguientes, y deja las anteriores', async () => {
    const respuesta = await cambiarHorario({ activo: false, desde: '2026-03-23' });

    expect(respuesta.statusCode).toBe(200);
    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(['2026-03-03', '2026-03-10', '2026-03-17']);
  });

  it('desde tiene que ser un lunes', async () => {
    const respuesta = await cambiarHorario({ horaInicio: '20:00', horaFin: '21:30', desde: '2026-03-24' });

    expect(respuesta.statusCode).toBe(400);
  });

  it('agregar a todas convierte la clase única en la primera de un horario nuevo y crea las semanas siguientes', async () => {
    const unica = await app.inject({
      method: 'POST',
      url: '/api/clases',
      payload: { fecha: '2026-03-21', horaInicio: '11:00', horaFin: '12:00', estilo: 'Jazz', nivel: null, profesorId: erik.id },
      headers: { cookie },
    });

    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/horarios',
      payload: {
        estilo: 'Jazz',
        nivel: null,
        diaSemana: 6,
        horaInicio: '11:00',
        horaFin: '12:00',
        profesorId: erik.id,
        desde: '2026-03-16',
        claseId: unica.json().id,
      },
      headers: { cookie },
    });

    expect(respuesta.statusCode).toBe(201);
    const jazz = (await clasesGuardadas()).filter((c) => c.estilo === 'Jazz');
    expect(jazz.map((c) => [c.fecha, c.horarioId])).toEqual(
      ['2026-03-21', '2026-03-28', '2026-04-04', '2026-04-11', '2026-04-18', '2026-04-25', '2026-05-02'].map((fecha) => [
        fecha,
        respuesta.json().id,
      ]),
    );
    expect(jazz[0]?.id).toBe(unica.json().id);
  });

  it('un horario nuevo no puede regir desde una semana pasada', async () => {
    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/horarios',
      payload: { estilo: 'Jazz', nivel: null, diaSemana: 6, horaInicio: '11:00', horaFin: '12:00', profesorId: erik.id, desde: '2026-03-02' },
      headers: { cookie },
    });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'Un horario nuevo rige desde esta semana o una posterior' });
  });

  it('reactivar un horario vuelve a crear sus clases desde esta semana', async () => {
    await cambiarHorario({ activo: false });

    const respuesta = await cambiarHorario({ activo: true });

    expect(respuesta.statusCode).toBe(200);
    expect((await clasesGuardadas()).map((c) => c.fecha)).toEqual(['2026-03-03', ...MARTES_DEL_HORIZONTE]);
  });
});
