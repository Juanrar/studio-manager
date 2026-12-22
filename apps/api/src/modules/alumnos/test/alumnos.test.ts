import type { FastifyInstance } from 'fastify';
import type { Alumno, Pack, UsuarioPublico } from '@studio/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, AHORA, RECEPCION, crearAppDeTest, crearUsuarioDeTest, loguear } from '../../../../test/app.ts';
import { levantarBaseDeTest, type BaseDeTest } from '../../../../test/db.ts';
import {
  crearAlumnoDeTest,
  crearClaseDeTest,
  crearHorarioDeTest,
  crearPackDeTest,
  crearProfesorDeTest,
} from '../../../../test/fabricas.ts';
import { registrarAsistencia } from '../../asistencias/asistencias.service.ts';
import { actualizarClase } from '../../clases/clases.service.ts';
import { actualizarHorario } from '../../horarios/horarios.service.ts';
import { anularPago, registrarPago } from '../../pagos/pagos.service.ts';
import { actualizarAlumno } from '../alumnos.service.ts';
import { darDeBajaPorNoComprar } from '../baja-automatica.service.ts';

let base: BaseDeTest;
let app: FastifyInstance;
let cookie: string;
let recepcion: UsuarioPublico;

const HOY = '2026-03-10';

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
  cookie = await loguear(app, RECEPCION.email, RECEPCION.password);
});

afterEach(async () => {
  await app.close();
});

async function crear(datos: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: '/api/alumnos', payload: datos, headers: { cookie } });
}

async function listar(query: string) {
  const respuesta = await app.inject({ method: 'GET', url: `/api/alumnos?${query}`, headers: { cookie } });
  expect(respuesta.statusCode).toBe(200);
  return respuesta.json();
}

async function pagar(alumno: Alumno, pack: Pack, dia: string) {
  return registrarPago(
    { alumnoId: alumno.id, packId: pack.id, medio: 'efectivo' },
    recepcion.id,
    new Date(`${dia}T15:00:00Z`),
    dia,
  );
}

describe('/api/alumnos', () => {
  it('responde 401 sin sesión', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/api/alumnos' });

    expect(respuesta.statusCode).toBe(401);
  });

  it('crea un alumno solo con nombre y apellido, y guarda el resto en null', async () => {
    const respuesta = await crear({ nombre: 'Lucía', apellido: 'Ferreyra', email: '', dni: '' });

    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      id: expect.any(Number),
      nombre: 'Lucía',
      apellido: 'Ferreyra',
      dni: null,
      email: null,
      telefono: null,
      fechaNacimiento: null,
      contactoEmergencia: null,
      notas: null,
      activo: true,
    });
  });

  it('responde 422 si el DNI ya es de otro alumno', async () => {
    await crear({ nombre: 'Lucía', apellido: 'Ferreyra', dni: '40111222' });

    const respuesta = await crear({ nombre: 'Otra', apellido: 'Persona', dni: '40111222' });

    expect(respuesta.statusCode).toBe(422);
    expect(respuesta.json()).toEqual({ error: 'Ya existe un alumno con ese DNI' });
  });
});

describe('GET /api/alumnos', () => {
  it('busca por apellido sin importar tildes ni mayúsculas, y por DNI', async () => {
    await crear({ nombre: 'Martina', apellido: 'García', dni: '38555666' });
    await crear({ nombre: 'Joaquín', apellido: 'Pérez', dni: '41222333' });

    const porApellido = await listar('q=GARCIA');
    const porDni = await listar('q=41222');

    expect(porApellido.items.map((a: { apellido: string }) => a.apellido)).toEqual(['García']);
    expect(porDni.items.map((a: { apellido: string }) => a.apellido)).toEqual(['Pérez']);
  });

  it('busca el _ y el % como texto, sin usarlos de comodín', async () => {
    await crear({ nombre: 'Ana_Paula', apellido: 'Gómez' });
    await crear({ nombre: 'AnaXPaula', apellido: 'Gómez' });
    await crear({ nombre: 'Promo', apellido: '50% Becada' });
    await crear({ nombre: 'Promo', apellido: '500 Becada' });

    const conGuionBajo = await listar('q=Ana_Paula');
    const conPorcentaje = await listar(`q=${encodeURIComponent('50%')}`);

    expect(conGuionBajo.items.map((a: { nombre: string }) => a.nombre)).toEqual(['Ana_Paula']);
    expect(conPorcentaje.items.map((a: { apellido: string }) => a.apellido)).toEqual(['50% Becada']);
  });

  it('no lista a los dados de baja salvo que se pida con incluirInactivos', async () => {
    await crear({ nombre: 'Activa', apellido: 'Alvarez' });
    const baja = (await crear({ nombre: 'Baja', apellido: 'Benitez' })).json();
    await app.inject({
      method: 'PATCH',
      url: `/api/alumnos/${baja.id}`,
      payload: { activo: false },
      headers: { cookie },
    });

    const soloActivos = await listar('');
    const todos = await listar('incluirInactivos=true');

    expect(soloActivos.items.map((a: { apellido: string }) => a.apellido)).toEqual(['Alvarez']);
    expect(todos.items.map((a: { apellido: string }) => a.apellido)).toEqual(['Alvarez', 'Benitez']);
  });

  it('total cuenta todos los resultados aunque la página traiga menos', async () => {
    for (const apellido of ['Acosta', 'Bravo', 'Castro']) {
      await crear({ nombre: 'Alumno', apellido });
    }

    const segundaPagina = await listar('porPagina=2&pagina=2');

    expect(segundaPagina).toEqual({
      items: [expect.objectContaining({ apellido: 'Castro' })],
      total: 3,
      pagina: 2,
      porPagina: 2,
      vigentes: 0,
      hoy: HOY,
    });
  });

  it('un id o una página fuera de tope responden 400 con el campo', async () => {
    const idEnorme = await app.inject({ method: 'GET', url: '/api/alumnos/99999999999999999999', headers: { cookie } });
    const paginaEnorme = await app.inject({ method: 'GET', url: '/api/alumnos?pagina=100001', headers: { cookie } });

    expect(idEnorme.statusCode).toBe(400);
    expect(idEnorme.json()).toEqual({
      error: 'Datos inválidos',
      detalles: [{ campo: 'id', mensaje: 'El id va de 1 a 9007199254740991' }],
    });
    expect(paginaEnorme.statusCode).toBe(400);
    expect(paginaEnorme.json()).toEqual({
      error: 'Datos inválidos',
      detalles: [{ campo: 'pagina', mensaje: 'La página va de 1 a 100000' }],
    });
  });

  it('trae el estado del pack, el pago en uso y la última clase, sin pagos anulados ni clases futuras, y cuenta vigentes entre los activos', async () => {
    const packX8 = await crearPackDeTest({ nombre: 'Pack x8', cantidadClases: 8, precio: 9600 });
    const packX4 = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const hipHop = await crearHorarioDeTest((await crearProfesorDeTest()).id, { diaSemana: 2 });
    const martina = await crearAlumnoDeTest({ nombre: 'Martina', apellido: 'García', dni: '38555666' });
    const lucia = await crearAlumnoDeTest({ nombre: 'Lucía', apellido: 'Fernández' });
    const joaquin = await crearAlumnoDeTest({ nombre: 'Joaquín', apellido: 'Pérez' });
    const paula = await crearAlumnoDeTest({ nombre: 'Paula', apellido: 'Morales' });

    const anulado = await pagar(martina, packX4, '2026-02-25');
    await anularPago(anulado.id, 'Se cargó dos veces', recepcion.id, AHORA, HOY);
    await pagar(martina, packX8, '2026-03-01');
    for (const martes of ['2026-03-03', '2026-03-17']) {
      const clase = await crearClaseDeTest(hipHop.id, martes);
      await registrarAsistencia(clase.id, { alumnoId: martina.id }, recepcion.id, AHORA, HOY);
    }
    await pagar(lucia, packX4, '2026-01-10');
    await pagar(paula, packX8, '2026-03-05');
    await actualizarAlumno(paula.id, { activo: false }, recepcion.id, AHORA);

    const listado = await listar('incluirInactivos=true');

    expect(listado).toEqual({
      items: [
        {
          ...lucia,
          estadoPack: 'vencido',
          pagoActual: { pack: 'Pack x4', cantidadClases: 4, clasesRestantes: 4, venceEl: '2026-02-10' },
          ultimaClase: null,
        },
        {
          ...martina,
          estadoPack: 'vigente',
          pagoActual: { pack: 'Pack x8', cantidadClases: 8, clasesRestantes: 6, venceEl: '2026-04-01' },
          ultimaClase: '2026-03-03',
        },
        {
          ...paula,
          activo: false,
          estadoPack: 'vigente',
          pagoActual: { pack: 'Pack x8', cantidadClases: 8, clasesRestantes: 8, venceEl: '2026-04-05' },
          ultimaClase: null,
        },
        { ...joaquin, estadoPack: 'sin_pack', pagoActual: null, ultimaClase: null },
      ],
      total: 4,
      pagina: 1,
      porPagina: 20,
      vigentes: 1,
      hoy: HOY,
    });
  });
});

describe('GET /api/alumnos/:id', () => {
  it('devuelve la ficha: el alumno, el día de su alta en la zona del estudio y el estado de su pack', async () => {
    const packX8 = await crearPackDeTest({ nombre: 'Pack x8', cantidadClases: 8, precio: 9600 });
    const martina = await crearAlumnoDeTest({}, new Date('2026-03-06T02:30:00Z'));
    await pagar(martina, packX8, '2026-03-06');

    const respuesta = await app.inject({ method: 'GET', url: `/api/alumnos/${martina.id}`, headers: { cookie } });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      ...martina,
      alta: '2026-03-05',
      estadoPack: 'vigente',
      pagoActual: { pack: 'Pack x8', cantidadClases: 8, clasesRestantes: 8, venceEl: '2026-04-06' },
    });
  });
});

describe('GET /api/alumnos/:id/actividad', () => {
  it('junta las clases (las futuras como anotadas) con quien las da, los pagos (también los anulados) y el alta, del más nuevo al más viejo', async () => {
    const packX8 = await crearPackDeTest({ nombre: 'Pack x8', cantidadClases: 8, precio: 9600 });
    const packX4 = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
    const julia = await crearProfesorDeTest({ nombre: 'Julia', apellido: 'Paz' });
    const hipHop = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2 });
    const martina = await crearAlumnoDeTest({}, new Date('2026-02-20T13:00:00Z'));
    const anulado = await pagar(martina, packX4, '2026-02-20');
    await anularPago(anulado.id, 'Se cargó dos veces', recepcion.id, AHORA, HOY);
    await registrarPago(
      { alumnoId: martina.id, packId: packX8.id, medio: 'mercado_pago' },
      recepcion.id,
      new Date('2026-03-03T01:30:00Z'),
      '2026-03-02',
    );
    for (const martes of ['2026-03-03', HOY, '2026-03-17']) {
      const clase = await crearClaseDeTest(hipHop.id, martes);
      if (martes === HOY) await actualizarClase(clase.id, { profesorId: julia.id }, HOY, 'admin');
      await registrarAsistencia(clase.id, { alumnoId: martina.id }, recepcion.id, AHORA, HOY);
    }

    const respuesta = await app.inject({
      method: 'GET',
      url: `/api/alumnos/${martina.id}/actividad`,
      headers: { cookie },
    });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      items: [
        {
          tipo: 'anotado',
          fecha: '2026-03-17',
          clase: 'Hip-Hop',
          profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
        },
        {
          tipo: 'asistencia',
          fecha: HOY,
          clase: 'Hip-Hop',
          profesor: { id: julia.id, nombre: 'Julia', apellido: 'Paz' },
        },
        {
          tipo: 'asistencia',
          fecha: '2026-03-03',
          clase: 'Hip-Hop',
          profesor: { id: erik.id, nombre: 'Erik', apellido: 'Zapata' },
        },
        { tipo: 'pago', fecha: '2026-03-02', pack: 'Pack x8', monto: 9600, medio: 'mercado_pago', anulado: false },
        { tipo: 'pago', fecha: '2026-02-20', pack: 'Pack x4', monto: 5200, medio: 'efectivo', anulado: true },
        { tipo: 'alta', fecha: '2026-02-20' },
      ],
    });
  });

  it('la actividad muestra el estilo que tuvo la clase aunque después cambie el horario', async () => {
    const pack = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const hipHop = await crearHorarioDeTest((await crearProfesorDeTest()).id, { estilo: 'Hip-Hop', diaSemana: 2 });
    const martina = await crearAlumnoDeTest({}, new Date('2026-02-20T13:00:00Z'));
    await pagar(martina, pack, '2026-03-02');
    const clase = await crearClaseDeTest(hipHop.id, '2026-03-03');
    await registrarAsistencia(clase.id, { alumnoId: martina.id }, recepcion.id, AHORA, HOY);
    await actualizarHorario(hipHop.id, { estilo: 'Hip-Hop Avanzado' }, AHORA);

    const respuesta = await app.inject({ method: 'GET', url: `/api/alumnos/${martina.id}/actividad`, headers: { cookie } });

    expect(respuesta.json().items[0]).toMatchObject({ tipo: 'asistencia', fecha: '2026-03-03', clase: 'Hip-Hop' });
  });

  it('las bajas y reactivaciones, a mano o automáticas, aparecen en la actividad por hora dentro del día; editar otros datos no registra nada', async () => {
    const packX4 = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const martina = await crearAlumnoDeTest({}, new Date('2025-12-01T15:00:00Z'));
    await pagar(martina, packX4, '2026-01-05');
    await actualizarAlumno(martina.id, { activo: false }, recepcion.id, new Date('2026-01-05T21:00:00Z'));
    await actualizarAlumno(martina.id, { activo: true }, recepcion.id, new Date('2026-01-08T13:00:00Z'));
    await actualizarAlumno(martina.id, { activo: true, telefono: '11 5555-0000' }, recepcion.id, AHORA);
    await darDeBajaPorNoComprar(AHORA, HOY);

    const respuesta = await app.inject({
      method: 'GET',
      url: `/api/alumnos/${martina.id}/actividad`,
      headers: { cookie },
    });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({
      items: [
        { tipo: 'baja', fecha: HOY, automatica: true },
        { tipo: 'reactivacion', fecha: '2026-01-08' },
        { tipo: 'baja', fecha: '2026-01-05', automatica: false },
        { tipo: 'pago', fecha: '2026-01-05', pack: 'Pack x4', monto: 5200, medio: 'efectivo', anulado: false },
        { tipo: 'alta', fecha: '2025-12-01' },
      ],
    });
  });

  it('la ficha y la actividad de un alumno que no existe responden 404', async () => {
    for (const url of ['/api/alumnos/999', '/api/alumnos/999/actividad', '/api/alumnos/999/resumen']) {
      const respuesta = await app.inject({ method: 'GET', url, headers: { cookie } });

      expect(respuesta.statusCode).toBe(404);
      expect(respuesta.json()).toEqual({ error: 'No existe el alumno 999' });
    }
  });
});

describe('GET /api/alumnos/:id/resumen', () => {
  const MESES = [
    '2025-04',
    '2025-05',
    '2025-06',
    '2025-07',
    '2025-08',
    '2025-09',
    '2025-10',
    '2025-11',
    '2025-12',
    '2026-01',
    '2026-02',
    '2026-03',
  ];
  const mesVacio = (mes: string) => ({ mes, compras: [], tomadas: 0, vencidas: 0, clases: [] });

  async function armarAMartina() {
    const packX8 = await crearPackDeTest({ nombre: 'Pack x8', cantidadClases: 8, precio: 9600 });
    const packX4 = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const erik = await crearProfesorDeTest({ nombre: 'Erik', apellido: 'Zapata' });
    const julia = await crearProfesorDeTest({ nombre: 'Julia', apellido: 'Paz' });
    const hipHop = await crearHorarioDeTest(erik.id, { estilo: 'Hip-Hop', diaSemana: 2, horaInicio: '19:00', horaFin: '20:00' });
    const martina = await crearAlumnoDeTest({}, new Date('2026-02-20T13:00:00Z'));
    const anulado = await pagar(martina, packX4, '2026-02-20');
    await anularPago(anulado.id, 'Se cargó dos veces', recepcion.id, AHORA, HOY);
    await registrarPago(
      { alumnoId: martina.id, packId: packX8.id, medio: 'mercado_pago' },
      recepcion.id,
      new Date('2026-03-01T01:30:00Z'),
      '2026-02-28',
    );
    for (const martes of ['2026-03-03', HOY, '2026-03-17']) {
      const clase = await crearClaseDeTest(hipHop.id, martes);
      if (martes === HOY) await actualizarClase(clase.id, { profesorId: julia.id }, HOY, 'admin');
      await registrarAsistencia(clase.id, { alumnoId: martina.id }, recepcion.id, AHORA, HOY);
    }
    return { martina, erik, julia };
  }

  function resumenEsperadoDeMartina({ erik, julia }: { erik: { id: number }; julia: { id: number } }) {
    const personaErik = { id: erik.id, nombre: 'Erik', apellido: 'Zapata' };
    const personaJulia = { id: julia.id, nombre: 'Julia', apellido: 'Paz' };
    return {
      clasesTomadas: 2,
      clasesEnOchoSemanas: 2,
      ultimaClase: HOY,
      hoy: HOY,
      estiloMasTomado: 'Hip-Hop',
      sueleVenir: { diasSemana: [2], horaInicio: '19:00' },
      vencidasSinUsar: 0,
      totalPagado: 9600,
      profesores: [
        { ...personaJulia, estilo: 'Hip-Hop', clases: 1 },
        { ...personaErik, estilo: 'Hip-Hop', clases: 1 },
      ],
      meses: MESES.map((mes) => {
        if (mes === '2026-02') return { ...mesVacio(mes), compras: [{ pack: 'Pack x8', veces: 1 }] };
        if (mes === '2026-03') {
          return {
            ...mesVacio(mes),
            tomadas: 2,
            clases: [
              { fecha: HOY, estilo: 'Hip-Hop', profesor: personaJulia },
              { fecha: '2026-03-03', estilo: 'Hip-Hop', profesor: personaErik },
            ],
          };
        }
        return mesVacio(mes);
      }),
    };
  }

  it('el administrador recibe el resumen completo: sin pagos anulados, el cobro por su día, la clase anotada fuera de las cuentas y el total pagado', async () => {
    const { martina, erik, julia } = await armarAMartina();
    await crearUsuarioDeTest(ADMIN);
    const cookieAdmin = await loguear(app, ADMIN.email, ADMIN.password);

    const respuesta = await app.inject({
      method: 'GET',
      url: `/api/alumnos/${martina.id}/resumen`,
      headers: { cookie: cookieAdmin },
    });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual(resumenEsperadoDeMartina({ erik, julia }));
  });

  it('recepción recibe el mismo resumen con totalPagado en null', async () => {
    const { martina, erik, julia } = await armarAMartina();

    const respuesta = await app.inject({ method: 'GET', url: `/api/alumnos/${martina.id}/resumen`, headers: { cookie } });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ ...resumenEsperadoDeMartina({ erik, julia }), totalPagado: null });
  });

  it('dos packs distintos comprados el mismo día quedan en el orden del cobro', async () => {
    const packX4 = await crearPackDeTest({ nombre: 'Pack x4', cantidadClases: 4, precio: 5200 });
    const packX8 = await crearPackDeTest({ nombre: 'Pack x8', cantidadClases: 8, precio: 9600 });
    const martina = await crearAlumnoDeTest({}, new Date('2026-02-20T13:00:00Z'));
    await registrarPago({ alumnoId: martina.id, packId: packX4.id, medio: 'efectivo' }, recepcion.id, new Date('2026-03-02T15:00:00Z'), '2026-03-02');
    await registrarPago({ alumnoId: martina.id, packId: packX8.id, medio: 'efectivo' }, recepcion.id, new Date('2026-03-02T16:00:00Z'), '2026-03-02');

    const respuesta = await app.inject({ method: 'GET', url: `/api/alumnos/${martina.id}/resumen`, headers: { cookie } });

    expect(respuesta.statusCode).toBe(200);
    const marzo = respuesta.json().meses.find((mes: { mes: string }) => mes.mes === '2026-03');
    expect(marzo.compras).toEqual([
      { pack: 'Pack x4', veces: 1 },
      { pack: 'Pack x8', veces: 1 },
    ]);
  });
});

describe('PATCH /api/alumnos/:id', () => {
  it('cambia solo los campos enviados', async () => {
    const creado = (
      await crear({
        nombre: 'Lucía',
        apellido: 'Ferreyra',
        email: 'lucia@correo.test',
        telefono: '11 5555-0000',
      })
    ).json();

    const respuesta = await app.inject({
      method: 'PATCH',
      url: `/api/alumnos/${creado.id}`,
      payload: { telefono: '11 5555-9999' },
      headers: { cookie },
    });

    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ ...creado, telefono: '11 5555-9999' });
  });
});
