import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { SIN_CLASES_DISPONIBLES, type Asistencia, type Clase } from '@studio/shared';
import { unAlumnoEnListado, unaAsistencia, unaClase, unListadoDeAlumnos, unPack, unProfesor } from '../../../../test/datos.ts';
import { RECEPCION, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';
import { celdasDe } from '../../../../test/tabla.ts';

const HIP_HOP_DEL_10 = unaClase();

function claseDeHipHop(asistencias: Asistencia[], clase: Clase = HIP_HOP_DEL_10) {
  conSesion(RECEPCION);
  servidor.use(
    http.get('/api/clases/50', () => HttpResponse.json(clase)),
    http.get('/api/clases/50/asistencias', () => HttpResponse.json({ items: asistencias })),
    http.get('/api/profesores', () =>
      HttpResponse.json({
        items: [unProfesor({ id: 1, nombre: 'Erik', apellido: 'Zapata' }), unProfesor({ id: 2, nombre: 'Iaru', apellido: 'Speroni' })],
      }),
    ),
    http.get('/api/alumnos', () =>
      HttpResponse.json(unListadoDeAlumnos([unAlumnoEnListado({ id: 10, nombre: 'Martina', apellido: 'García' })])),
    ),
    http.get('/api/packs', () =>
      HttpResponse.json({
        items: [
          unPack({ id: 1, nombre: 'Clase suelta', cantidadClases: 1, precio: 1500 }),
          unPack({ id: 3, nombre: 'Pack x8', cantidadClases: 8, precio: 9600 }),
        ],
      }),
    ),
  );
  return renderizarEn('/clases/50');
}

async function buscarYElegirAMartina(usuario: ReturnType<typeof renderizarEn>['usuario']) {
  await usuario.type(await screen.findByRole('searchbox', { name: 'Buscar alumno para anotar' }), 'mart');
  await usuario.click(await screen.findByRole('button', { name: 'García, Martina' }));
}

describe('/clases/:id', () => {
  it('el panel "Anotar en Hip-Hop" tiene el buscador y va antes que la tabla, para quedar arriba en el teléfono', async () => {
    claseDeHipHop([unaAsistencia()]);

    const panel = await screen.findByRole('complementary', { name: 'Anotar en Hip-Hop' });
    const tabla = await screen.findByRole('table');

    expect(within(panel).getByRole('searchbox', { name: 'Buscar alumno para anotar' })).toBeInTheDocument();
    expect(within(panel).queryByRole('table')).toBeNull();
    expect(panel.compareDocumentPosition(tabla)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('una clase cancelada no tiene panel ni buscador para anotar', async () => {
    claseDeHipHop([unaAsistencia()], unaClase({ estado: 'cancelada' }));

    await screen.findByRole('row', { name: /García, Martina/ });

    expect(screen.queryByRole('complementary', { name: 'Anotar en Hip-Hop' })).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('la cantidad de asistencias va al lado del título, fuera del h2', async () => {
    claseDeHipHop([
      unaAsistencia({ id: 900 }),
      unaAsistencia({ id: 901, alumno: { id: 11, nombre: 'Joaquín', apellido: 'Pérez' }, pack: 'Clase suelta' }),
    ]);

    const titulo = await screen.findByRole('heading', { level: 2, name: 'Asistencias' });
    await screen.findByRole('row', { name: /Pérez, Joaquín/ });

    expect(titulo).toHaveTextContent(/^Asistencias$/);
    expect(titulo.nextElementSibling).toHaveTextContent(/^2$/);
    expect(screen.getAllByRole('row').slice(1).map(celdasDe)).toEqual([
      ['García, Martina', 'Pack x8', 'Quitar'],
      ['Pérez, Joaquín', 'Clase suelta', 'Quitar'],
    ]);
  });

  it('anotar a un alumno buscado manda su id y lo muestra en las asistencias', async () => {
    const asistencias: Asistencia[] = [];
    let cuerpoRecibido: unknown;
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        cuerpoRecibido = await request.json();
        asistencias.push(unaAsistencia({ id: 901, pack: 'Pack x8' }));
        return HttpResponse.json(asistencias[0], { status: 201 });
      }),
    );
    const { usuario } = claseDeHipHop(asistencias);

    await buscarYElegirAMartina(usuario);

    const fila = await screen.findByRole('row', { name: /García, Martina/ });
    expect(within(fila).getByText('Pack x8')).toBeInTheDocument();
    expect(cuerpoRecibido).toEqual({ alumnoId: 10 });
  });

  it('la búsqueda para anotar incluye a los alumnos dados de baja, para que puedan comprar y volver', async () => {
    let consulta = '';
    const { usuario } = claseDeHipHop([]);
    servidor.use(
      http.get('/api/alumnos', ({ request }) => {
        consulta = new URL(request.url).search;
        return HttpResponse.json(unListadoDeAlumnos([unAlumnoEnListado({ id: 10, nombre: 'Martina', apellido: 'García' })]));
      }),
    );

    await usuario.type(await screen.findByRole('searchbox', { name: 'Buscar alumno para anotar' }), 'mart');
    await screen.findByRole('button', { name: 'García, Martina' });

    expect(new URLSearchParams(consulta).get('incluirInactivos')).toBe('true');
  });

  it('sin clases disponibles ofrece cobrar, y "Cobrar y anotar" manda el pack y el medio', async () => {
    const cuerpos: unknown[] = [];
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        const cuerpo = (await request.json()) as { cobrar?: unknown };
        cuerpos.push(cuerpo);
        if (cuerpo.cobrar === undefined) {
          return HttpResponse.json(
            { error: 'Martina García no tiene clases disponibles para el 2026-03-10', codigo: SIN_CLASES_DISPONIBLES },
            { status: 422 },
          );
        }
        return HttpResponse.json(unaAsistencia({ pack: 'Clase suelta' }), { status: 201 });
      }),
    );
    const { usuario } = claseDeHipHop([]);

    await buscarYElegirAMartina(usuario);
    const cobro = await screen.findByRole('form', { name: 'Cobrar y anotar' });
    expect(within(cobro).getByText('Martina García no tiene clases disponibles para el 2026-03-10')).toBeInTheDocument();
    await usuario.selectOptions(within(cobro).getByLabelText('Medio de pago'), 'Mercado Pago');
    await usuario.click(within(cobro).getByRole('button', { name: 'Cobrar y anotar' }));

    await waitFor(() =>
      expect(cuerpos).toEqual([{ alumnoId: 10 }, { alumnoId: 10, cobrar: { packId: 1, medio: 'mercado_pago' } }]),
    );
  });

  it('quitar una asistencia llama a la API y la saca de la lista', async () => {
    const asistencias = [unaAsistencia({ id: 900 })];
    let borrada: string | undefined;
    servidor.use(
      http.delete('/api/asistencias/:id', ({ params }) => {
        borrada = String(params.id);
        asistencias.pop();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { usuario } = claseDeHipHop(asistencias);

    const fila = await screen.findByRole('row', { name: /García, Martina/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Quitar' }));

    expect(await screen.findByText('Todavía no hay asistencias.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Asistencias' })).toBeInTheDocument();
    expect(borrada).toBe('900');
  });

  it('una suplencia manda el profesor nuevo', async () => {
    let cuerpoRecibido: unknown;
    servidor.use(
      http.patch('/api/clases/50', async ({ request }) => {
        cuerpoRecibido = await request.json();
        return HttpResponse.json({ ...HIP_HOP_DEL_10, profesor: { id: 2, nombre: 'Iaru', apellido: 'Speroni' } });
      }),
    );
    const { usuario } = claseDeHipHop([]);

    await screen.findByRole('option', { name: 'Iaru Speroni' });
    await usuario.selectOptions(screen.getByLabelText('Profesor que da la clase'), 'Iaru Speroni');
    await usuario.click(screen.getByRole('button', { name: 'Registrar suplencia' }));

    await waitFor(() => expect(cuerpoRecibido).toEqual({ profesorId: 2 }));
  });
});
