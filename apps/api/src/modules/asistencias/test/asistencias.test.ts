import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Alumno, Horario, Pack, Profesor, UsuarioPublico } from '@studio/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, AHORA, RECEPCION, crearAppDeTest, crearUsuarioDeTest, loguear } from '../../../../test/app.ts';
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
import { alumno } from '../../../db/schema.ts';
import { actualizarAlumno } from '../../alumnos/alumnos.service.ts';
import { actualizarClase } from '../../clases/clases.service.ts';
import { anularPago, extenderVencimiento, listarPagosDeAlumno, obtenerPago, registrarPago } from '../../pagos/pagos.service.ts';

let base: BaseDeTest;
let app: FastifyInstance;
let cookie: string;
let cookieAdmin: string;
let recepcion: UsuarioPublico;
let erik: Profesor;
let hipHop: Horario;
let clase: ClaseDeTest;
let martina: Alumno;
let packX4: Pack;
let claseSuelta: Pack;

const MARTES = '2026-03-10';

beforeAll(async () => {
  base = await levantarBaseDeTest();
});

afterAll(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  app = await crearAppDeTest();
  recepcion = await crearUsuarioDeTest(RECEPCION);
  await crearUsuarioDeTest(ADMIN);
  cookie = await loguear(app, RECEPCION.email, RECEPCION.password);
  cookieAdmin = await loguear(app, ADMIN.email, ADMIN.password);
  erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata', porcentajeBp: 5000 });
  hipHop = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2, horaInicio: '19:00', horaFin: '20:30' });
  clase = await crearClaseDeTest(hipHop.id, MARTES);
  martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García' });
  packX4 = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
  claseSuelta = await crearPackDeTest({ nombre: 'Clase suelta', cantidadClases: 1, precio: 1500 });
});

afterEach(async () => {
  await app.close();
});

async function pagar(pack: Pack, dia = MARTES) {
  return registrarPago(
    { alumnoId: martina.id, packId: pack.id, medio: 'efectivo' },
    recepcion.id,
    new Date(`${dia}T15:00:00Z`),
    dia,
  );
}

function registrar(claseId: number, cuerpo: Record<string, unknown>, cookieDeQuienAnota = cookie) {
  return app.inject({
    method: 'POST',
    url: `/api/clases/${claseId}/asistencias`,
    payload: cuerpo,
    headers: { cookie: cookieDeQuienAnota },
  });
}

function pedirAsistencias(claseId: number, cookieDeQuienMira: string) {
  return app.inject({
    method: 'GET',
    url: `/api/clases/${claseId}/asistencias`,
    headers: { cookie: cookieDeQuienMira },
  });
}

async function restantes(pagoId: number) {
  return (await obtenerPago(pagoId, MARTES)).clasesRestantes;
}

async function otraClaseDelMartes() {
  const ballet = await crearHorarioDeTest(erik.id, { estilo: 'Ballet', diaSemana: 2, horaInicio: '18:00', horaFin: '19:00' });
  return await crearClaseDeTest(ballet.id, MARTES);
}

describe('POST /api/clases/:id/asistencias', () => {
  it('con un pack vigente fija valor y porcentaje, y descuenta una clase', async () => {
    const pago = await pagar(packX4);

    const respuesta = await registrar(clase.id, { alumnoId: martina.id }, cookieAdmin);

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      claseId: clase.id,
      alumno: { id: martina.id, nombre: 'Martina', apellido: 'García' },
      pagoId: pago.id,
      pack: 'Pack x4',
      valorClase: 1300,
      porcentajeBp: 5000,
      cobro: null,
    });
    expect(await restantes(pago.id)).toBe(3);
  });

  it('con dos pagos válidos usa el que vence primero', async () => {
    const venceEl20DeMarzo = await pagar(packX4, '2026-02-20');
    await pagar(packX4, MARTES);

    const respuesta = await registrar(clase.id, { alumnoId: martina.id });

    expect(respuesta.json().pagoId).toBe(venceEl20DeMarzo.id);
  });

  it('usa el que vence primero aunque se haya comprado después', async () => {
    const vencePrimeroElDeAntes = await pagar(packX4, '2026-02-20');
    const comprado = await pagar(packX4, '2026-03-01');
    await extenderVencimiento(vencePrimeroElDeAntes.id, '2026-04-30', MARTES);
    await extenderVencimiento(comprado.id, '2026-03-20', MARTES);

    const respuesta = await registrar(clase.id, { alumnoId: martina.id });

    expect(respuesta.json().pagoId).toBe(comprado.id);
  });

  it('no usa pagos vencidos, anulados ni sin clases restantes', async () => {
    await pagar(packX4, '2026-02-01');
    await pagar(claseSuelta);
    await registrar((await otraClaseDelMartes()).id, { alumnoId: martina.id });
    const anulado = await pagar(packX4);
    await anularPago(anulado.id, 'Error de carga', recepcion.id, AHORA, MARTES);

    const respuesta = await registrar(clase.id, { alumnoId: martina.id });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'Martina García no tiene clases disponibles para el 2026-03-10',
      codigo: 'SIN_CLASES_DISPONIBLES',
    });
  });

  it('sin pago válido y con cobrar, registra una clase suelta en el acto y la usa', async () => {
    const respuesta = await registrar(clase.id, {
      alumnoId: martina.id,
      cobrar: { packId: claseSuelta.id, medio: 'transferencia' },
    });

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      claseId: clase.id,
      alumno: { id: martina.id, nombre: 'Martina', apellido: 'García' },
      pagoId: expect.any(Number),
      pack: 'Clase suelta',
      valorClase: 1500,
      cobro: { monto: 1500, medio: 'transferencia' },
    });
    expect(await restantes(respuesta.json().pagoId)).toBe(0);
  });

  it('sin pago válido y con cobrar un pack de varias clases, informa el monto del pack', async () => {
    const respuesta = await registrar(clase.id, {
      alumnoId: martina.id,
      cobrar: { packId: packX4.id, medio: 'mercado_pago' },
    });

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      claseId: clase.id,
      alumno: { id: martina.id, nombre: 'Martina', apellido: 'García' },
      pagoId: expect.any(Number),
      pack: 'Pack x4',
      valorClase: 1300,
      cobro: { monto: 5200, medio: 'mercado_pago' },
    });
  });

  it('con un pago válido para la fecha y con cobrar, usa ese pago sin cobrar otro', async () => {
    const pago = await pagar(packX4);

    const respuesta = await registrar(clase.id, {
      alumnoId: martina.id,
      cobrar: { packId: claseSuelta.id, medio: 'efectivo' },
    });

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      claseId: clase.id,
      alumno: { id: martina.id, nombre: 'Martina', apellido: 'García' },
      pagoId: pago.id,
      pack: 'Pack x4',
      valorClase: 1300,
      cobro: null,
    });
    expect((await listarPagosDeAlumno(martina.id, MARTES)).map((p) => p.id)).toEqual([pago.id]);
  });

  it.each([
    {
      caso: 'una clase suelta ya usada',
      pagoViejo: async () => {
        const usado = await pagar(claseSuelta);
        await registrar((await otraClaseDelMartes()).id, { alumnoId: martina.id });
        return { id: usado.id, pack: 'Clase suelta', clasesUsadas: 1 };
      },
    },
    {
      caso: 'un pack vencido',
      pagoViejo: async () => {
        const vencido = await pagar(packX4, '2026-02-01');
        return { id: vencido.id, pack: 'Pack x4', clasesUsadas: 0 };
      },
    },
    {
      caso: 'un pack anulado',
      pagoViejo: async () => {
        const anulado = await pagar(packX4);
        await anularPago(anulado.id, 'Error de carga', recepcion.id, AHORA, MARTES);
        return { id: anulado.id, pack: 'Pack x4', clasesUsadas: 0 };
      },
    },
  ])('con $caso y con cobrar, cobra una clase suelta nueva y la usa', async ({ pagoViejo }) => {
    const viejo = await pagoViejo();

    const respuesta = await registrar(clase.id, {
      alumnoId: martina.id,
      cobrar: { packId: claseSuelta.id, medio: 'efectivo' },
    });

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      claseId: clase.id,
      alumno: { id: martina.id, nombre: 'Martina', apellido: 'García' },
      pagoId: expect.any(Number),
      pack: 'Clase suelta',
      valorClase: 1500,
      cobro: { monto: 1500, medio: 'efectivo' },
    });
    expect(
      (await listarPagosDeAlumno(martina.id, MARTES)).map((p) => ({ id: p.id, pack: p.pack.nombre, clasesUsadas: p.clasesUsadas })),
    ).toEqual([{ id: respuesta.json().pagoId, pack: 'Clase suelta', clasesUsadas: 1 }, viejo]);
  });

  it('si Martina compra un pack mientras se le cobra la clase, el cobro responde 422 y no cobra otra vez', async () => {
    const usado = await pagar(claseSuelta);
    await registrar((await otraClaseDelMartes()).id, { alumnoId: martina.id });
    const comprar = () =>
      app.inject({
        method: 'POST',
        url: '/api/pagos',
        payload: { alumnoId: martina.id, packId: packX4.id, medio: 'efectivo' },
        headers: { cookie },
      });
    const cobrarYAnotar = () =>
      registrar(clase.id, { alumnoId: martina.id, cobrar: { packId: claseSuelta.id, medio: 'efectivo' } });
    let compra: ReturnType<typeof comprar> | undefined;
    let cobro: ReturnType<typeof cobrarYAnotar> | undefined;

    await db.transaction(async (test) => {
      await test.select({ id: alumno.id }).from(alumno).where(eq(alumno.id, martina.id)).for('update');
      compra = comprar();
      await esperarConsultasBloqueadas(1);
      cobro = cobrarYAnotar();
      await esperarConsultasBloqueadas(2);
    });

    const respuestaDeLaCompra = await compra!;
    const respuestaDelCobro = await cobro!;
    expect(respuestaDeLaCompra.statusCode).toBe(201);
    expect(respuestaDelCobro.statusCode).toBe(422);
    expect(respuestaDelCobro.json()).toEqual({
      error: 'Martina García ya tiene clases disponibles para el 2026-03-10. Anotá la asistencia sin cobrar',
      codigo: 'YA_TIENE_CLASES_DISPONIBLES',
    });
    expect(
      (await listarPagosDeAlumno(martina.id, MARTES)).map((p) => ({ id: p.id, pack: p.pack.nombre, clasesUsadas: p.clasesUsadas })),
    ).toEqual([
      { id: respuestaDeLaCompra.json().id, pack: 'Pack x4', clasesUsadas: 0 },
      { id: usado.id, pack: 'Clase suelta', clasesUsadas: 1 },
    ]);
    expect((await pedirAsistencias(clase.id, cookie)).json()).toEqual({ items: [] });
  });

  it('un alumno dado de baja que paga la clase queda activo de nuevo', async () => {
    await actualizarAlumno(martina.id, { activo: false }, recepcion.id, AHORA);

    const respuesta = await registrar(clase.id, {
      alumnoId: martina.id,
      cobrar: { packId: claseSuelta.id, medio: 'efectivo' },
    });

    expect(respuesta.statusCode).toBe(201);
    const [fila] = await base.db.select().from(alumno).where(eq(alumno.id, martina.id));
    expect(fila?.activo).toBe(true);
  });

  it('cobrar para una clase posterior al vencimiento que tendría el pack responde 422 y no deja pago ni asistencia', async () => {
    const claseDel14DeAbril = await crearClaseDeTest(hipHop.id, '2026-04-14');

    const respuesta = await registrar(claseDel14DeAbril.id, {
      alumnoId: martina.id,
      cobrar: { packId: packX4.id, medio: 'efectivo' },
    });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La clase es el 2026-04-14 y el pack vencería el 2026-04-10' });
    expect(await listarPagosDeAlumno(martina.id, MARTES)).toEqual([]);
    expect((await pedirAsistencias(claseDel14DeAbril.id, cookie)).json()).toEqual({ items: [] });
  });

  it('cobrar para una clase el día en que vencería el pack la registra', async () => {
    const jazz = await crearHorarioDeTest(erik.id, { estilo: 'Jazz', diaSemana: 5, horaInicio: '18:00', horaFin: '19:00' });
    const claseDel10DeAbril = await crearClaseDeTest(jazz.id, '2026-04-10');

    const respuesta = await registrar(claseDel10DeAbril.id, {
      alumnoId: martina.id,
      cobrar: { packId: packX4.id, medio: 'efectivo' },
    });

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      claseId: claseDel10DeAbril.id,
      alumno: { id: martina.id, nombre: 'Martina', apellido: 'García' },
      pagoId: expect.any(Number),
      pack: 'Pack x4',
      valorClase: 1300,
      cobro: { monto: 5200, medio: 'efectivo' },
    });
    expect((await obtenerPago(respuesta.json().pagoId, MARTES)).venceEl).toBe('2026-04-10');
  });

  it('responde 422 si el alumno ya tiene asistencia en esa clase', async () => {
    await pagar(packX4);
    await registrar(clase.id, { alumnoId: martina.id });

    const repetida = await registrar(clase.id, { alumnoId: martina.id });

    expect(repetida.statusCode).toBe(422);
    expect(repetida.json()).toEqual({ error: 'Martina García ya tiene la asistencia registrada en esta clase' });
  });

  it('anotar otra vez a quien gastó su última clase en esa misma clase responde que ya está anotada', async () => {
    await pagar(claseSuelta);
    await registrar(clase.id, { alumnoId: martina.id });

    const repetida = await registrar(clase.id, { alumnoId: martina.id });

    expect(repetida.statusCode).toBe(422);
    expect(repetida.json()).toEqual({ error: 'Martina García ya tiene la asistencia registrada en esta clase' });
  });

  it('responde 422 si la clase está cancelada', async () => {
    await pagar(packX4);
    await actualizarClase(clase.id, { estado: 'cancelada' }, MARTES, 'admin');

    const respuesta = await registrar(clase.id, { alumnoId: martina.id });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'La clase está cancelada' });
  });

  it('registros simultáneos no pueden usar la misma última clase', async () => {
    await pagar(claseSuelta);
    const clases = [clase];
    for (const hora of ['10', '11', '12', '13', '14']) {
      const horario = await crearHorarioDeTest(erik.id, { estilo: `Clase ${hora}`, horaInicio: `${hora}:00`, horaFin: `${hora}:50` });
      clases.push(await crearClaseDeTest(horario.id, MARTES));
    }

    const respuestas = await Promise.all(clases.map((s) => registrar(s.id, { alumnoId: martina.id })));

    expect(respuestas.filter((r) => r.statusCode === 201)).toHaveLength(1);
    expect(respuestas.filter((r) => r.statusCode === 422)).toHaveLength(5);
  });
});

describe('GET /api/clases/:id/asistencias', () => {
  it('lista primero al último que llegó', async () => {
    const sofia = await crearAlumnoDeTest({ nombre: 'Sofía', apellido: 'Pérez' });
    const lucas = await crearAlumnoDeTest({ nombre: 'Lucas', apellido: 'Acosta' });
    for (const llegada of [martina, sofia, lucas]) {
      await registrar(clase.id, { alumnoId: llegada.id, cobrar: { packId: claseSuelta.id, medio: 'efectivo' } });
    }

    const respuesta = await pedirAsistencias(clase.id, cookie);

    const asistente = (alumno: Alumno) => ({
      id: expect.any(Number),
      claseId: clase.id,
      alumno: { id: alumno.id, nombre: alumno.nombre, apellido: alumno.apellido },
      pagoId: expect.any(Number),
      pack: 'Clase suelta',
      valorClase: 1500,
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ items: [asistente(lucas), asistente(sofia), asistente(martina)] });
  });

  it('recepción recibe las asistencias sin porcentajeBp, y el admin las recibe completas', async () => {
    const pago = await pagar(packX4);
    const anotada = await registrar(clase.id, { alumnoId: martina.id });

    const deRecepcion = await pedirAsistencias(clase.id, cookie);
    const delAdmin = await pedirAsistencias(clase.id, cookieAdmin);

    const paraRecepcion = {
      id: expect.any(Number),
      claseId: clase.id,
      alumno: { id: martina.id, nombre: 'Martina', apellido: 'García' },
      pagoId: pago.id,
      pack: 'Pack x4',
      valorClase: 1300,
    };
    expect(anotada.json()).toEqual({ ...paraRecepcion, cobro: null });
    expect(deRecepcion.json()).toEqual({ items: [paraRecepcion] });
    expect(delAdmin.json()).toEqual({ items: [{ ...paraRecepcion, porcentajeBp: 5000 }] });
  });
});

describe('DELETE /api/asistencias/:id', () => {
  it('devuelve la clase al pack', async () => {
    const pago = await pagar(packX4);
    const asistencia = (await registrar(clase.id, { alumnoId: martina.id })).json();

    const respuesta = await app.inject({
      method: 'DELETE',
      url: `/api/asistencias/${asistencia.id}`,
      headers: { cookie },
    });

    expect(respuesta.statusCode).toBe(204);
    expect(await restantes(pago.id)).toBe(4);
  });
});

describe('reglas que dependen de las asistencias', () => {
  it('no se cancela una clase con asistencias', async () => {
    await pagar(packX4);
    await registrar(clase.id, { alumnoId: martina.id });

    const respuesta = await app.inject({
      method: 'PATCH',
      url: `/api/clases/${clase.id}`,
      payload: { estado: 'cancelada' },
      headers: { cookie },
    });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'La clase tiene asistencias registradas. Borralas antes de cancelarla',
    });
  });

  it('una suplencia recalcula el porcentaje de las asistencias ya tomadas', async () => {
    const iaru = await crearProfesorDeTest({ nombre: 'Iaru', apellido: 'Speroni', porcentajeBp: 6000 });
    await pagar(packX4);
    await registrar(clase.id, { alumnoId: martina.id });

    await app.inject({
      method: 'PATCH',
      url: `/api/clases/${clase.id}`,
      payload: { profesorId: iaru.id },
      headers: { cookie },
    });
    const asistencias = await pedirAsistencias(clase.id, cookieAdmin);

    expect(asistencias.json().items.map((a: { porcentajeBp: number }) => a.porcentajeBp)).toEqual([6000]);
  });

  it('no se anula un pago con asistencias', async () => {
    const pago = await pagar(packX4);
    await registrar(clase.id, { alumnoId: martina.id });

    const respuesta = await app.inject({
      method: 'POST',
      url: `/api/pagos/${pago.id}/anular`,
      payload: { motivo: 'Error de carga' },
      headers: { cookie },
    });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({
      error: 'El pago tiene asistencias registradas. Borralas antes de anularlo',
    });
  });
});
