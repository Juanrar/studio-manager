import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SIN_CLASES_DISPONIBLES,
  type Alumno,
  YA_TIENE_CLASES_DISPONIBLES,
  type AlumnoEnListado,
  type AsistenciaParaRecepcion,
  type AsistenciaRegistradaParaRecepcion,
  type Clase,
  type Pack,
  type PersonaResumen,
  type ProfesorParaRecepcion,
  type RegistrarAsistenciaInput,
} from '@studio/shared';
import { unAlumno, unAlumnoEnListado, unaAsistencia, unaClase, unListadoDeAlumnos, unPack } from '../../../../test/datos.ts';
import { RECEPCION, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';
import { celdasDe } from '../../../../test/tabla.ts';

const HIP_HOP_DEL_10 = unaClase();

function claseDeHipHop(asistencias: AsistenciaParaRecepcion[], clase: Clase = HIP_HOP_DEL_10) {
  conSesion(RECEPCION);
  servidor.use(
    http.get('/api/clases/50', () => HttpResponse.json(clase)),
    http.get('/api/clases/50/asistencias', () => HttpResponse.json({ items: asistencias })),
    http.get('/api/profesores', () => HttpResponse.json({ items: [ERIK, IARU].map(activo) })),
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

const CON_PACK_X8: Partial<AlumnoEnListado> = {
  estadoPack: 'vigente',
  pagoActual: { pack: 'Pack x8', cantidadClases: 8, clasesRestantes: 3, venceEl: '2026-03-31' },
};

function conMartinaEnLaBusqueda(datos: Partial<AlumnoEnListado>) {
  conAlumnosEnLaBusqueda([unAlumnoEnListado(datos)]);
}

function conAlumnosEnLaBusqueda(alumnos: AlumnoEnListado[]) {
  servidor.use(http.get('/api/alumnos', () => HttpResponse.json(unListadoDeAlumnos(alumnos))));
}

function conPacksALaVenta(packs: Pack[]) {
  servidor.use(http.get('/api/packs', () => HttpResponse.json({ items: packs })));
}

function unaAsistenciaRegistrada(datos: Partial<AsistenciaRegistradaParaRecepcion> = {}): AsistenciaRegistradaParaRecepcion {
  return { ...unaAsistencia({ id: 901 }), cobro: null, ...datos };
}

function sinClasesDisponibles() {
  return HttpResponse.json(
    { error: 'Martina García no tiene clases disponibles para el 2026-03-10', codigo: SIN_CLASES_DISPONIBLES },
    { status: 422 },
  );
}

function panelParaAnotar() {
  return screen.findByRole('complementary', { name: 'Anotar en Hip-Hop' });
}

const LUCIA = { id: 4, nombre: 'Lucía', apellido: 'Fernández' };
const MARTA = { id: 3, nombre: 'Marta', apellido: 'Gómez' };
const SUPLENCIA_DE_MARTA = unaClase({ profesor: MARTA, profesorTitular: LUCIA, tieneCambios: true });

const ERIK = { id: 1, nombre: 'Erik', apellido: 'Zapata' };
const IARU = { id: 2, nombre: 'Iaru', apellido: 'Speroni' };

function activo(persona: PersonaResumen): ProfesorParaRecepcion {
  return { ...persona, activo: true };
}

function conProfesoresActivos(profesores: PersonaResumen[]) {
  servidor.use(http.get('/api/profesores', () => HttpResponse.json({ items: profesores.map(activo) })));
}

function textosDeLosBotones(contenedor: HTMLElement) {
  return within(contenedor)
    .getAllByRole('button')
    .map((boton) => boton.textContent);
}

async function barraDeLaClase() {
  return (await screen.findByText(/^martes, 10 de marzo/)).parentElement!;
}

type Usuario = ReturnType<typeof renderizarEn>['usuario'];

function buscadorDe(panel: HTMLElement) {
  return within(panel).getByRole('searchbox', { name: 'Buscar alumno para anotar' });
}

async function buscarYElegirAMartina(usuario: Usuario) {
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

  it('elegir a una alumna con pack abre su ficha, y "Anotar" la suma a la tabla y deja el buscador vacío y con foco', async () => {
    const asistencias: AsistenciaParaRecepcion[] = [];
    let cuerpoRecibido: unknown;
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        cuerpoRecibido = await request.json();
        asistencias.push(unaAsistencia({ id: 901 }));
        return HttpResponse.json(unaAsistenciaRegistrada(), { status: 201 });
      }),
    );
    const { usuario } = claseDeHipHop(asistencias);
    conMartinaEnLaBusqueda(CON_PACK_X8);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    const ficha = within(panel).getByRole('region', { name: 'Martina García' });
    expect(within(ficha).getByText('Pack x8')).toBeInTheDocument();
    expect(within(ficha).getByText('3 de 8')).toBeInTheDocument();
    expect(within(ficha).getByText('Vence el 31/03/2026')).toBeInTheDocument();
    await usuario.click(within(ficha).getByRole('button', { name: 'Anotar' }));

    const fila = await screen.findByRole('row', { name: /García, Martina/ });
    expect(celdasDe(fila)).toEqual(['García, Martina', 'Pack x8', 'Quitar']);
    expect(cuerpoRecibido).toEqual({ alumnoId: 10 });
    expect(await within(panel).findByRole('status')).toHaveTextContent(/^Se anotó a Martina García$/);
    const buscador = within(panel).getByRole('searchbox', { name: 'Buscar alumno para anotar' });
    expect(buscador).toHaveValue('');
    expect(buscador).toHaveFocus();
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

  it('elegir a una alumna sin pack abre el cobro con la clase suelta elegida, y cobra el pack y el medio que se eligen', async () => {
    let cuerpoRecibido: unknown;
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        cuerpoRecibido = await request.json();
        return HttpResponse.json(unaAsistenciaRegistrada({ cobro: { monto: 9600, medio: 'mercado_pago' } }), { status: 201 });
      }),
    );
    const { usuario } = claseDeHipHop([]);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });
    await within(cobro).findByRole('radio', { name: 'Clase suelta' });
    expect(within(cobro).getByText('No compró ningún pack todavía.')).toBeInTheDocument();
    expect(within(cobro).getAllByRole('radio')).toEqual([
      within(cobro).getByRole('radio', { name: 'Clase suelta', description: '$1.500', checked: true }),
      within(cobro).getByRole('radio', { name: 'Pack x8', description: '$9.600', checked: false }),
    ]);
    expect(within(cobro).getByRole('group', { name: 'Qué compra' })).toBeInTheDocument();
    expect(within(cobro).getByLabelText('Medio de pago')).toHaveValue('efectivo');
    expect(within(cobro).getByRole('button', { name: 'Cobrar $1.500 y anotar' })).toBeInTheDocument();

    await usuario.click(within(cobro).getByRole('radio', { name: 'Pack x8' }));
    await usuario.selectOptions(within(cobro).getByLabelText('Medio de pago'), 'Mercado Pago');
    await usuario.click(within(cobro).getByRole('button', { name: 'Cobrar $9.600 y anotar' }));

    expect(await within(panel).findByRole('status')).toHaveTextContent(/^Se anotó a Martina García$/);
    expect(cuerpoRecibido).toEqual({ alumnoId: 10, cobrar: { packId: 3, medio: 'mercado_pago' } });
  });

  it('sin un pack de una clase, el cobro elige el primer pack de la lista y "Cobrar y anotar" lo manda', async () => {
    let cuerpoRecibido: unknown;
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        cuerpoRecibido = await request.json();
        return HttpResponse.json(
          unaAsistenciaRegistrada({ pack: 'Pack x4', cobro: { monto: 5200, medio: 'efectivo' } }),
          { status: 201 },
        );
      }),
    );
    const { usuario } = claseDeHipHop([]);
    conPacksALaVenta([
      unPack({ id: 2, nombre: 'Pack x4', cantidadClases: 4, precio: 5200 }),
      unPack({ id: 3, nombre: 'Pack x8', cantidadClases: 8, precio: 9600 }),
    ]);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });
    await within(cobro).findByRole('radio', { name: 'Pack x4' });
    expect(within(cobro).getAllByRole('radio')).toEqual([
      within(cobro).getByRole('radio', { name: 'Pack x4', description: '$5.200', checked: true }),
      within(cobro).getByRole('radio', { name: 'Pack x8', description: '$9.600', checked: false }),
    ]);
    await usuario.click(within(cobro).getByRole('button', { name: 'Cobrar $5.200 y anotar' }));

    expect(await within(panel).findByRole('status')).toHaveTextContent(/^Se anotó a Martina García$/);
    expect(cuerpoRecibido).toEqual({ alumnoId: 10, cobrar: { packId: 2, medio: 'efectivo' } });
  });

  it('sin packs activos, el cobro dice "No hay packs a la venta." y no tiene botón para cobrar', async () => {
    const { usuario } = claseDeHipHop([]);
    conPacksALaVenta([]);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });

    expect(await within(cobro).findByText('No hay packs a la venta.')).toBeInTheDocument();
    expect(cobro).toHaveTextContent(/^No compró ningún pack todavía\.No hay packs a la venta\.$/);
    expect(within(cobro).queryByRole('radio')).toBeNull();
    expect(within(cobro).queryByRole('button')).toBeNull();
  });

  it('después de cobrar y anotar no queda ningún aviso de error en la pantalla', async () => {
    const cuerpos: RegistrarAsistenciaInput[] = [];
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        const cuerpo = (await request.json()) as RegistrarAsistenciaInput;
        cuerpos.push(cuerpo);
        if (cuerpo.cobrar === undefined) return sinClasesDisponibles();
        return HttpResponse.json(
          unaAsistenciaRegistrada({ pack: 'Clase suelta', cobro: { monto: 1500, medio: 'efectivo' } }),
          { status: 201 },
        );
      }),
    );
    const { usuario } = claseDeHipHop([]);
    conMartinaEnLaBusqueda(CON_PACK_X8);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    await usuario.click(within(panel).getByRole('button', { name: 'Anotar' }));
    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });
    await usuario.click(await within(cobro).findByRole('button', { name: 'Cobrar $1.500 y anotar' }));

    expect(await within(panel).findByRole('status')).toHaveTextContent(/^Se anotó a Martina García$/);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(cuerpos).toEqual([{ alumnoId: 10 }, { alumnoId: 10, cobrar: { packId: 1, medio: 'efectivo' } }]);
  });

  it('si se pidió cobrar y la API no cobró porque ya tenía clases, el mensaje lo dice', async () => {
    servidor.use(
      http.post('/api/clases/50/asistencias', () =>
        HttpResponse.json(unaAsistenciaRegistrada({ pack: 'Pack x4', cobro: null }), { status: 201 }),
      ),
    );
    const { usuario } = claseDeHipHop([]);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });
    await usuario.click(await within(cobro).findByRole('button', { name: 'Cobrar $1.500 y anotar' }));

    expect(await within(panel).findByRole('status')).toHaveTextContent(/^Se anotó a Martina García, no se cobró$/);
    expect(within(panel).getByRole('status')).toHaveAccessibleDescription('Ya tenía clases para esa fecha');
  });

  it('si la API rechaza el cobro porque el pack vencería antes de la clase, el error se ve sobre el cobro, que queda abierto', async () => {
    const cuerpos: unknown[] = [];
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        cuerpos.push(await request.json());
        return HttpResponse.json(
          { error: 'La clase es el 2026-04-14 y el pack vencería el 2026-04-10' },
          { status: 422 },
        );
      }),
    );
    const { usuario } = claseDeHipHop([]);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });
    await usuario.click(await within(cobro).findByRole('button', { name: 'Cobrar $1.500 y anotar' }));

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      /^La clase es el 2026-04-14 y el pack vencería el 2026-04-10$/,
    );
    expect(within(panel).getByRole('form', { name: 'Cobrar y anotar' })).toBe(cobro);
    expect(within(cobro).getByRole('button', { name: 'Cobrar $1.500 y anotar' })).toBeEnabled();
    expect(within(panel).queryByRole('status')).toBeNull();
    expect(cuerpos).toEqual([{ alumnoId: 10, cobrar: { packId: 1, medio: 'efectivo' } }]);
  });

  it('si después del aviso de clases nuevas la búsqueda no trae su pack nuevo, la ficha ofrece "Anotar" sin mostrar el pack viejo', async () => {
    const cuerpos: RegistrarAsistenciaInput[] = [];
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        const cuerpo = (await request.json()) as RegistrarAsistenciaInput;
        cuerpos.push(cuerpo);
        if (cuerpo.cobrar === undefined) {
          return HttpResponse.json(unaAsistenciaRegistrada({ pack: 'Pack x4' }), { status: 201 });
        }
        return HttpResponse.json(
          {
            error: 'Martina García ya tiene clases disponibles para el 2026-03-10. Anotá la asistencia sin cobrar',
            codigo: YA_TIENE_CLASES_DISPONIBLES,
          },
          { status: 422 },
        );
      }),
    );
    const { usuario } = claseDeHipHop([]);
    servidor.use(
      http.get('/api/alumnos', () =>
        HttpResponse.json(
          unListadoDeAlumnos([
            unAlumnoEnListado({
              estadoPack: 'vigente',
              pagoActual: { pack: 'Clase suelta', cantidadClases: 1, clasesRestantes: 0, venceEl: '2026-04-09' },
            }),
          ]),
        ),
      ),
    );
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });
    await usuario.click(await within(cobro).findByRole('button', { name: 'Cobrar $1.500 y anotar' }));

    const ficha = within(panel).getByRole('region', { name: 'Martina García' });
    expect(await within(ficha).findByRole('status')).toHaveTextContent(
      /^Ya tiene clases disponibles para el martes, 10 de marzo\. No hace falta cobrar\.$/,
    );
    expect(within(ficha).queryByText('Clase suelta')).toBeNull();
    expect(within(panel).queryByRole('form', { name: 'Cobrar y anotar' })).toBeNull();
    expect(textosDeLosBotones(ficha)).toEqual(['Elegir otro alumno', 'Anotar']);

    await usuario.click(within(ficha).getByRole('button', { name: 'Anotar' }));

    expect(await within(panel).findByRole('status')).toHaveTextContent(/^Se anotó a Martina García$/);
    expect(cuerpos).toEqual([{ alumnoId: 10, cobrar: { packId: 1, medio: 'efectivo' } }, { alumnoId: 10 }]);
  });

  it('si Martina pasó a tener clases mientras se le cobraba, la ficha cambia el cobro por su pack nuevo y "Anotar" la anota sin cobrar', async () => {
    const cuerpos: RegistrarAsistenciaInput[] = [];
    let compro = false;
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        const cuerpo = (await request.json()) as RegistrarAsistenciaInput;
        cuerpos.push(cuerpo);
        if (cuerpo.cobrar === undefined) {
          return HttpResponse.json(unaAsistenciaRegistrada({ pack: 'Pack x4' }), { status: 201 });
        }
        compro = true;
        return HttpResponse.json(
          {
            error: 'Martina García ya tiene clases disponibles para el 2026-03-10. Anotá la asistencia sin cobrar',
            codigo: YA_TIENE_CLASES_DISPONIBLES,
          },
          { status: 422 },
        );
      }),
    );
    const { usuario } = claseDeHipHop([]);
    servidor.use(
      http.get('/api/alumnos', () =>
        HttpResponse.json(
          unListadoDeAlumnos([
            compro
              ? unAlumnoEnListado({
                  estadoPack: 'vigente',
                  pagoActual: { pack: 'Pack x4', cantidadClases: 4, clasesRestantes: 4, venceEl: '2026-04-09' },
                })
              : unAlumnoEnListado(),
          ]),
        ),
      ),
    );
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });
    await usuario.click(await within(cobro).findByRole('button', { name: 'Cobrar $1.500 y anotar' }));

    const ficha = within(panel).getByRole('region', { name: 'Martina García' });
    expect(await within(ficha).findByRole('status')).toHaveTextContent(
      /^Ya tiene clases disponibles para el martes, 10 de marzo\. No hace falta cobrar\.$/,
    );
    expect(within(ficha).getByText('Pack x4')).toBeInTheDocument();
    expect(within(ficha).getByText('4 de 4')).toBeInTheDocument();
    expect(within(ficha).getByText('Vence el 09/04/2026')).toBeInTheDocument();
    expect(within(panel).queryByRole('form', { name: 'Cobrar y anotar' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(textosDeLosBotones(ficha)).toEqual(['Elegir otro alumno', 'Anotar']);

    await usuario.click(within(ficha).getByRole('button', { name: 'Anotar' }));

    expect(await within(panel).findByRole('status')).toHaveTextContent(/^Se anotó a Martina García$/);
    expect(cuerpos).toEqual([{ alumnoId: 10, cobrar: { packId: 1, medio: 'efectivo' } }, { alumnoId: 10 }]);
  });

  it('"Anotar" en la ficha sin clases para la fecha de la clase abre el cobro con esa fecha, sin aviso de error', async () => {
    servidor.use(http.post('/api/clases/50/asistencias', () => sinClasesDisponibles()));
    const { usuario } = claseDeHipHop([]);
    conMartinaEnLaBusqueda(CON_PACK_X8);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    await usuario.click(within(panel).getByRole('button', { name: 'Anotar' }));

    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });
    expect(within(cobro).getByText('No tiene clases disponibles para el martes, 10 de marzo.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('otro error de la API se muestra en el panel y se va al elegir otro alumno', async () => {
    servidor.use(
      http.post('/api/clases/50/asistencias', () =>
        HttpResponse.json({ error: 'Martina García ya tiene la asistencia registrada en esta clase' }, { status: 422 }),
      ),
    );
    const { usuario } = claseDeHipHop([]);
    conMartinaEnLaBusqueda(CON_PACK_X8);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    await usuario.click(within(panel).getByRole('button', { name: 'Anotar' }));

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      /^Martina García ya tiene la asistencia registrada en esta clase$/,
    );
    expect(within(panel).getByRole('region', { name: 'Martina García' })).toBeInTheDocument();
    await usuario.click(within(panel).getByRole('button', { name: 'Elegir otro alumno' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('"Elegir otro alumno" vuelve a la búsqueda sin anotar y deja el foco en el buscador', async () => {
    const pedidos: unknown[] = [];
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        pedidos.push(await request.json());
        return HttpResponse.json(unaAsistenciaRegistrada(), { status: 201 });
      }),
    );
    const { usuario } = claseDeHipHop([]);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);
    const cobro = await within(panel).findByRole('form', { name: 'Cobrar y anotar' });
    await within(cobro).findByRole('button', { name: 'Cobrar $1.500 y anotar' });
    await usuario.click(within(panel).getByRole('button', { name: 'Elegir otro alumno' }));

    const buscador = within(panel).getByRole('searchbox', { name: 'Buscar alumno para anotar' });
    expect(buscador).toHaveValue('mart');
    expect(buscador).toHaveFocus();
    expect(within(panel).getByRole('button', { name: 'García, Martina' })).toBeInTheDocument();
    expect(within(panel).queryByRole('form', { name: 'Cobrar y anotar' })).toBeNull();
    expect(pedidos).toEqual([]);
  });

  it('cada resultado de la búsqueda tiene el estado del pack como descripción del nombre y la acción que le corresponde', async () => {
    const { usuario } = claseDeHipHop([]);
    conAlumnosEnLaBusqueda([
      unAlumnoEnListado({ id: 10, nombre: 'Martina', apellido: 'García', ...CON_PACK_X8 }),
      unAlumnoEnListado({
        id: 11,
        nombre: 'Martín',
        apellido: 'Gómez',
        estadoPack: 'vencido',
        pagoActual: { pack: 'Pack x4', cantidadClases: 4, clasesRestantes: 2, venceEl: '2026-02-28' },
      }),
      unAlumnoEnListado({ id: 12, nombre: 'Marta', apellido: 'Ruiz' }),
    ]);
    const panel = await panelParaAnotar();

    await usuario.type(buscadorDe(panel), 'mart');
    await within(panel).findByRole('button', { name: 'García, Martina' });
    const resultados = within(panel).getByRole('list');

    expect(within(resultados).getAllByRole('button')).toEqual([
      within(resultados).getByRole('button', { name: 'García, Martina' }),
      within(resultados).getByRole('button', { name: 'Anotar a Martina García' }),
      within(resultados).getByRole('button', { name: 'Gómez, Martín' }),
      within(resultados).getByRole('button', { name: 'Cobrar a Martín Gómez' }),
      within(resultados).getByRole('button', { name: 'Ruiz, Marta' }),
      within(resultados).getByRole('button', { name: 'Cobrar a Marta Ruiz' }),
    ]);
    expect(within(resultados).getByRole('button', { name: 'García, Martina' })).toHaveAccessibleDescription(
      'Pack x8 · quedan 3',
    );
    expect(within(resultados).getByRole('button', { name: 'Gómez, Martín' })).toHaveAccessibleDescription('Pack vencido');
    expect(within(resultados).getByRole('button', { name: 'Ruiz, Marta' })).toHaveAccessibleDescription('Sin pack');
  });

  it('"Anotar a Martina García" en la lista la anota en un clic, y deja el buscador vacío y con foco', async () => {
    const asistencias: AsistenciaParaRecepcion[] = [];
    let cuerpoRecibido: unknown;
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        cuerpoRecibido = await request.json();
        asistencias.push(unaAsistencia({ id: 901 }));
        return HttpResponse.json(unaAsistenciaRegistrada(), { status: 201 });
      }),
    );
    const { usuario } = claseDeHipHop(asistencias);
    conMartinaEnLaBusqueda(CON_PACK_X8);
    const panel = await panelParaAnotar();

    await usuario.type(buscadorDe(panel), 'mart');
    await usuario.click(await within(panel).findByRole('button', { name: 'Anotar a Martina García' }));

    expect(await within(panel).findByRole('status')).toHaveTextContent(/^Se anotó a Martina García$/);
    expect(cuerpoRecibido).toEqual({ alumnoId: 10 });
    expect(celdasDe(screen.getByRole('row', { name: /García, Martina/ }))).toEqual(['García, Martina', 'Pack x8', 'Quitar']);
    expect(within(panel).queryByRole('region')).toBeNull();
    expect(buscadorDe(panel)).toHaveValue('');
    expect(buscadorDe(panel)).toHaveFocus();
  });

  it('una búsqueda sin resultados lo dice en el estado de la búsqueda, sin lista', async () => {
    const { usuario } = claseDeHipHop([]);
    conAlumnosEnLaBusqueda([]);
    const panel = await panelParaAnotar();

    await usuario.type(buscadorDe(panel), 'zzz');

    expect(await within(panel).findByText('No hay coincidencias.')).toBe(within(panel).getByRole('status'));
    expect(within(panel).queryByRole('list')).toBeNull();
  });

  it('con más de 5 resultados, el mostrador muestra los primeros 5 y el estado de la búsqueda dice "5 de 6 alumnos. Seguí escribiendo para achicar la lista."', async () => {
    const { usuario } = claseDeHipHop([]);
    conAlumnosEnLaBusqueda(
      ['Ana', 'Bruno', 'Carla', 'Dante', 'Elena', 'Fabio'].map((nombre, indice) =>
        unAlumnoEnListado({ id: 20 + indice, nombre, apellido: 'Paz', ...CON_PACK_X8 }),
      ),
    );
    const panel = await panelParaAnotar();

    await usuario.type(buscadorDe(panel), 'paz');
    const resultados = await within(panel).findByRole('list');

    expect(within(resultados).getAllByRole('button')).toEqual(
      ['Ana', 'Bruno', 'Carla', 'Dante', 'Elena'].flatMap((nombre) => [
        within(resultados).getByRole('button', { name: `Paz, ${nombre}` }),
        within(resultados).getByRole('button', { name: `Anotar a ${nombre} Paz` }),
      ]),
    );
    expect(within(panel).getByRole('status')).toHaveTextContent(/^5 de 6 alumnos\. Seguí escribiendo para achicar la lista\.$/);
  });

  it('el conteo usa el total de la API, aunque la página traiga menos alumnos', async () => {
    const { usuario } = claseDeHipHop([]);
    servidor.use(
      http.get('/api/alumnos', () =>
        HttpResponse.json(
          unListadoDeAlumnos(
            ['Ana', 'Bruno', 'Carla', 'Dante', 'Elena'].map((nombre, indice) =>
              unAlumnoEnListado({ id: 20 + indice, nombre, apellido: 'Paz' }),
            ),
            { total: 7 },
          ),
        ),
      ),
    );
    const panel = await panelParaAnotar();

    await usuario.type(buscadorDe(panel), 'paz');
    await within(panel).findByRole('list');

    expect(within(panel).getByRole('status')).toHaveTextContent(
      /^5 de 7 alumnos\. Seguí escribiendo para achicar la lista\.$/,
    );
  });

  describe('dos alumnos con el mismo nombre', () => {
    const CON_DNI = unAlumnoEnListado({ id: 30, nombre: 'Ana', apellido: 'Paz', dni: '30111222', ...CON_PACK_X8 });
    const CON_TELEFONO = unAlumnoEnListado({ id: 31, nombre: 'Ana', apellido: 'Paz', dni: null, telefono: '11 6666-0000' });

    it('cada resultado muestra su DNI o su teléfono, en la descripción y en el botón de la acción', async () => {
      const { usuario } = claseDeHipHop([]);
      conAlumnosEnLaBusqueda([CON_DNI, CON_TELEFONO, unAlumnoEnListado({ id: 32, nombre: 'Bruno', apellido: 'Paz' })]);
      const panel = await panelParaAnotar();

      await usuario.type(buscadorDe(panel), 'paz');
      const resultados = await within(panel).findByRole('list');
      const [primera, segunda, bruno] = within(resultados).getAllByRole('listitem');

      expect(primera).toHaveTextContent(/^APaz, AnaDNI 30111222Pack x8 · quedan 3Anotar$/);
      expect(within(primera!).getByRole('button', { name: 'Paz, Ana' })).toHaveAccessibleDescription(
        'DNI 30111222 Pack x8 · quedan 3',
      );
      expect(within(primera!).getByRole('button', { name: 'Anotar a Ana Paz, DNI 30111222' })).toBeInTheDocument();
      expect(within(segunda!).getByRole('button', { name: 'Paz, Ana' })).toHaveAccessibleDescription(
        '11 6666-0000 Sin pack',
      );
      expect(within(segunda!).getByRole('button', { name: 'Cobrar a Ana Paz, 11 6666-0000' })).toBeInTheDocument();
      expect(within(bruno!).getByRole('button', { name: 'Paz, Bruno' })).toHaveAccessibleDescription('Sin pack');
      expect(within(bruno!).getByRole('button', { name: 'Cobrar a Bruno Paz' })).toBeInTheDocument();
    });

    it('la ficha donde se cobra muestra el dato, aunque el otro quede fuera de los 5 que se ven', async () => {
      const { usuario } = claseDeHipHop([]);
      conAlumnosEnLaBusqueda([
        CON_TELEFONO,
        ...['Bruno', 'Carla', 'Dante', 'Elena'].map((nombre, indice) =>
          unAlumnoEnListado({ id: 40 + indice, nombre, apellido: 'Paz' }),
        ),
        CON_DNI,
      ]);
      const panel = await panelParaAnotar();

      await usuario.type(buscadorDe(panel), 'paz');
      await usuario.click(await within(panel).findByRole('button', { name: 'Cobrar a Ana Paz, 11 6666-0000' }));

      const ficha = within(panel).getByRole('region', { name: 'Ana Paz' });
      expect(within(ficha).getByText('11 6666-0000')).toBeInTheDocument();
    });
  });

  describe('el alta en el mostrador', () => {
    function sinNadieEnLaBusqueda() {
      conAlumnosEnLaBusqueda([]);
    }

    function altaQueDevuelve(datos: Partial<Alumno>, respuesta: Promise<void> = Promise.resolve()) {
      const cuerpos: unknown[] = [];
      servidor.use(
        http.post('/api/alumnos', async ({ request }) => {
          cuerpos.push(await request.json());
          await respuesta;
          return HttpResponse.json(unAlumno(datos), { status: 201 });
        }),
      );
      return cuerpos;
    }

    async function abrirElAlta(usuario: Usuario, buscado: string, boton: string) {
      const panel = await panelParaAnotar();
      await usuario.type(buscadorDe(panel), buscado);
      await usuario.click(await within(panel).findByRole('button', { name: boton }));
      return { panel, alta: within(panel).getByRole('form', { name: 'Nuevo alumno' }) };
    }

    const campo = (alta: HTMLElement, etiqueta: string) => within(alta).getByRole('textbox', { name: etiqueta });
    const valoresDe = (alta: HTMLElement) =>
      within(alta)
        .getAllByRole('textbox')
        .map((entrada) => [(entrada as HTMLInputElement).labels![0]!.textContent, (entrada as HTMLInputElement).value]);

    it('"Crear a Zulema" abre el alta con el nombre, y después de crear sigue en el cobro', async () => {
      const cobros: unknown[] = [];
      servidor.use(
        http.post('/api/clases/50/asistencias', async ({ request }) => {
          cobros.push(await request.json());
          return HttpResponse.json(
            unaAsistenciaRegistrada({
              alumno: { id: 77, nombre: 'Zulema', apellido: 'Ríos' },
              cobro: { monto: 1500, medio: 'efectivo' },
            }),
            { status: 201 },
          );
        }),
      );
      const { usuario } = claseDeHipHop([]);
      sinNadieEnLaBusqueda();
      const altas = altaQueDevuelve({ id: 77, nombre: 'Zulema', apellido: 'Ríos', dni: null, telefono: null });

      const { panel, alta } = await abrirElAlta(usuario, 'Zulema', 'Crear a Zulema');

      expect(valoresDe(alta)).toEqual([
        ['Nombre', 'Zulema'],
        ['Apellido', ''],
        ['Teléfono', ''],
      ]);
      expect(campo(alta, 'Apellido')).toHaveFocus();
      expect(textosDeLosBotones(alta)).toEqual(['Crear y seguir al cobro', 'Cancelar']);

      await usuario.type(campo(alta, 'Apellido'), 'Ríos');
      await usuario.click(within(alta).getByRole('button', { name: 'Crear y seguir al cobro' }));

      const ficha = await within(panel).findByRole('region', { name: 'Zulema Ríos' });
      expect(altas).toEqual([{ nombre: 'Zulema', apellido: 'Ríos', telefono: null }]);
      expect(within(ficha).getByRole('heading', { level: 3, name: 'Zulema Ríos' })).toHaveFocus();
      expect(within(ficha).getByText('No compró ningún pack todavía.')).toBeInTheDocument();
      await usuario.click(await within(ficha).findByRole('button', { name: 'Cobrar $1.500 y anotar' }));

      expect(await within(panel).findByRole('status')).toHaveTextContent(/^Se anotó a Zulema Ríos$/);
      expect(cobros).toEqual([{ alumnoId: 77, cobrar: { packId: 1, medio: 'efectivo' } }]);
    });

    it('si se corrigió el nombre en el alta, al volver el buscador tiene el corregido', async () => {
      const { usuario } = claseDeHipHop([]);
      sinNadieEnLaBusqueda();
      altaQueDevuelve({ id: 77, nombre: 'Zulema', apellido: 'Ríos' });

      const { panel, alta } = await abrirElAlta(usuario, 'Sulema', 'Crear a Sulema');
      await usuario.clear(campo(alta, 'Nombre'));
      await usuario.type(campo(alta, 'Nombre'), 'Zulema');
      await usuario.type(campo(alta, 'Apellido'), 'Ríos{Enter}');
      const ficha = await within(panel).findByRole('region', { name: 'Zulema Ríos' });
      await usuario.click(within(ficha).getByRole('button', { name: 'Elegir otro alumno' }));

      expect(buscadorDe(panel)).toHaveValue('Zulema Ríos');
    });

    it('la primera palabra va a nombre y el resto a apellido, y el foco va al teléfono', async () => {
      const { usuario } = claseDeHipHop([]);
      sinNadieEnLaBusqueda();

      const { alta } = await abrirElAlta(usuario, 'Zulema de la Fuente', 'Crear a Zulema de la Fuente');

      expect(valoresDe(alta)).toEqual([
        ['Nombre', 'Zulema'],
        ['Apellido', 'de la Fuente'],
        ['Teléfono', ''],
      ]);
      expect(campo(alta, 'Teléfono')).toHaveFocus();
    });

    it('un DNI buscado con puntos va a DNI sin los puntos', async () => {
      const { usuario } = claseDeHipHop([]);
      sinNadieEnLaBusqueda();

      const { alta } = await abrirElAlta(usuario, '30.111.222', 'Crear un alumno con DNI 30111222');

      expect(valoresDe(alta)).toEqual([
        ['Nombre', ''],
        ['Apellido', ''],
        ['DNI', '30111222'],
        ['Teléfono', ''],
      ]);
    });

    it('si se buscaron números, van a DNI, que se muestra, y el foco va a nombre', async () => {
      const { usuario } = claseDeHipHop([]);
      sinNadieEnLaBusqueda();
      const altas = altaQueDevuelve({ id: 78, nombre: 'Zulema', apellido: 'Ríos', dni: '30111222' });

      const { panel, alta } = await abrirElAlta(usuario, '30111222', 'Crear un alumno con DNI 30111222');

      expect(valoresDe(alta)).toEqual([
        ['Nombre', ''],
        ['Apellido', ''],
        ['DNI', '30111222'],
        ['Teléfono', ''],
      ]);
      expect(campo(alta, 'Nombre')).toHaveFocus();
      await usuario.type(campo(alta, 'Nombre'), 'Zulema');
      await usuario.type(campo(alta, 'Apellido'), 'Ríos');
      await usuario.type(campo(alta, 'Teléfono'), '11 7777-0000{Enter}');

      await within(panel).findByRole('region', { name: 'Zulema Ríos' });
      expect(altas).toEqual([{ nombre: 'Zulema', apellido: 'Ríos', dni: '30111222', telefono: '11 7777-0000' }]);
    });

    it('sin apellido no crea nada y lo dice en el campo', async () => {
      const { usuario } = claseDeHipHop([]);
      sinNadieEnLaBusqueda();
      const altas = altaQueDevuelve({});

      const { alta } = await abrirElAlta(usuario, 'Zulema', 'Crear a Zulema');
      await usuario.click(within(alta).getByRole('button', { name: 'Crear y seguir al cobro' }));

      expect(await within(alta).findByText('Es obligatorio')).toBeInTheDocument();
      expect(altas).toEqual([]);
    });

    it('"Cancelar" vuelve al buscador con el texto y el foco', async () => {
      const { usuario } = claseDeHipHop([]);
      sinNadieEnLaBusqueda();

      const { panel, alta } = await abrirElAlta(usuario, 'Zulema', 'Crear a Zulema');
      await usuario.click(within(alta).getByRole('button', { name: 'Cancelar' }));

      expect(within(panel).queryByRole('form', { name: 'Nuevo alumno' })).toBeNull();
      expect(buscadorDe(panel)).toHaveValue('Zulema');
      expect(buscadorDe(panel)).toHaveFocus();
      expect(within(panel).getByRole('button', { name: 'Crear a Zulema' })).toBeInTheDocument();
    });

    it('mientras guarda no se puede volver ni guardar dos veces', async () => {
      let soltar = () => {};
      const respuesta = new Promise<void>((resolver) => {
        soltar = resolver;
      });
      const { usuario } = claseDeHipHop([]);
      sinNadieEnLaBusqueda();
      const altas = altaQueDevuelve({ id: 77, nombre: 'Zulema', apellido: 'Ríos' }, respuesta);

      const { panel, alta } = await abrirElAlta(usuario, 'Zulema Ríos', 'Crear a Zulema Ríos');
      await usuario.click(within(alta).getByRole('button', { name: 'Crear y seguir al cobro' }));

      await waitFor(() => expect(within(alta).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
      expect(within(alta).getByRole('button', { name: 'Crear y seguir al cobro' })).toBeDisabled();
      await usuario.type(campo(alta, 'Teléfono'), '{Enter}');
      soltar();

      await within(panel).findByRole('region', { name: 'Zulema Ríos' });
      expect(altas).toEqual([{ nombre: 'Zulema', apellido: 'Ríos', telefono: null }]);
    });

    it('un error de la API se ve en el alta, que queda abierta', async () => {
      const { usuario } = claseDeHipHop([]);
      sinNadieEnLaBusqueda();
      servidor.use(
        http.post('/api/alumnos', () => HttpResponse.json({ error: 'Ya hay un alumno con ese DNI' }, { status: 409 })),
      );

      const { alta } = await abrirElAlta(usuario, 'Zulema Ríos', 'Crear a Zulema Ríos');
      await usuario.click(within(alta).getByRole('button', { name: 'Crear y seguir al cobro' }));

      expect(await within(alta).findByRole('alert')).toHaveTextContent(/^Ya hay un alumno con ese DNI$/);
      expect(within(alta).getByRole('button', { name: 'Crear y seguir al cobro' })).toBeEnabled();
    });

    it('mientras se busca no se ofrece crear', async () => {
      let soltar = () => {};
      const respuesta = new Promise<void>((resolver) => {
        soltar = resolver;
      });
      const { usuario } = claseDeHipHop([]);
      const pedidos: (string | null)[] = [];
      servidor.use(
        http.get('/api/alumnos', async ({ request }) => {
          pedidos.push(new URL(request.url).searchParams.get('q'));
          await respuesta;
          return HttpResponse.json(unListadoDeAlumnos([]));
        }),
      );
      const panel = await panelParaAnotar();

      await usuario.type(buscadorDe(panel), 'Zulema');
      await waitFor(() => expect(pedidos).toEqual(['Zulema']));
      expect(within(panel).getByRole('status')).toHaveTextContent(/^Buscando…$/);
      expect(within(panel).queryAllByRole('button')).toEqual([]);
      soltar();

      expect(await within(panel).findByRole('button', { name: 'Crear a Zulema' })).toBeInTheDocument();
    });
  });

  describe('mientras la lista no corresponde a lo escrito', () => {
    const MARTIN_CON_PACK = unAlumnoEnListado({ id: 11, nombre: 'Martín', apellido: 'Gómez', ...CON_PACK_X8 });
    const MARTA_SIN_PACK = unAlumnoEnListado({ id: 12, nombre: 'Marta', apellido: 'Ruiz' });
    const SOFIA_CON_PACK = unAlumnoEnListado({ id: 13, nombre: 'Sofía', apellido: 'Paz', ...CON_PACK_X8 });

    function conLaBusquedaDeSofiRetenida() {
      const pedidos: (string | null)[] = [];
      let avisarQueLlegoSofi = () => {};
      const llegoElPedidoDeSofi = new Promise<void>((resolver) => {
        avisarQueLlegoSofi = resolver;
      });
      let soltarLaRespuestaDeSofi = () => {};
      const respuestaDeSofi = new Promise<void>((resolver) => {
        soltarLaRespuestaDeSofi = resolver;
      });
      servidor.use(
        http.get('/api/alumnos', async ({ request }) => {
          const q = new URL(request.url).searchParams.get('q');
          pedidos.push(q);
          if (q !== 'sofi') return HttpResponse.json(unListadoDeAlumnos([MARTIN_CON_PACK, MARTA_SIN_PACK]));
          avisarQueLlegoSofi();
          await respuestaDeSofi;
          return HttpResponse.json(unListadoDeAlumnos([SOFIA_CON_PACK]));
        }),
      );
      return { pedidos, llegoElPedidoDeSofi, soltarLaRespuestaDeSofi };
    }

    async function buscarMartYEscribirSofiEncima(usuario: Usuario, panel: HTMLElement) {
      await usuario.type(buscadorDe(panel), 'mart');
      await within(panel).findByRole('button', { name: 'Anotar a Martín Gómez' });
      expect(within(panel).getAllByRole('button')).toEqual([
        within(panel).getByRole('button', { name: 'Gómez, Martín' }),
        within(panel).getByRole('button', { name: 'Anotar a Martín Gómez' }),
        within(panel).getByRole('button', { name: 'Ruiz, Marta' }),
        within(panel).getByRole('button', { name: 'Cobrar a Marta Ruiz' }),
      ]);
      await usuario.type(buscadorDe(panel), 'sofi', { initialSelectionStart: 0, initialSelectionEnd: 4 });
      expect(buscadorDe(panel)).toHaveValue('sofi');
    }

    it('apenas se escribe "sofi" sobre los resultados de "mart", el panel no tiene botones para Martín ni para Marta', async () => {
      const { usuario } = claseDeHipHop([]);
      conLaBusquedaDeSofiRetenida();
      const panel = await panelParaAnotar();

      await buscarMartYEscribirSofiEncima(usuario, panel);

      expect(within(panel).queryAllByRole('button')).toEqual([]);
    });

    it('pasada la demora, mientras viaja el pedido de "sofi", el panel tampoco tiene botones para Martín ni para Marta', async () => {
      const { usuario } = claseDeHipHop([]);
      const { llegoElPedidoDeSofi } = conLaBusquedaDeSofiRetenida();
      const panel = await panelParaAnotar();

      await buscarMartYEscribirSofiEncima(usuario, panel);
      await llegoElPedidoDeSofi;

      expect(within(panel).queryAllByRole('button')).toEqual([]);
    });

    it('cuando llega la respuesta de "sofi", Sofía Paz tiene "Anotar"', async () => {
      const { usuario } = claseDeHipHop([]);
      const { llegoElPedidoDeSofi, soltarLaRespuestaDeSofi } = conLaBusquedaDeSofiRetenida();
      const panel = await panelParaAnotar();

      await buscarMartYEscribirSofiEncima(usuario, panel);
      await llegoElPedidoDeSofi;
      soltarLaRespuestaDeSofi();

      expect(await within(panel).findByRole('button', { name: 'Anotar a Sofía Paz' })).toBeEnabled();
      expect(within(panel).getAllByRole('button')).toEqual([
        within(panel).getByRole('button', { name: 'Paz, Sofía' }),
        within(panel).getByRole('button', { name: 'Anotar a Sofía Paz' }),
      ]);
    });

    it('el estado de la búsqueda dice "Buscando…" hasta que llega la respuesta de "sofi", y después "1 alumno encontrado."', async () => {
      const { usuario } = claseDeHipHop([]);
      const { llegoElPedidoDeSofi, soltarLaRespuestaDeSofi } = conLaBusquedaDeSofiRetenida();
      const panel = await panelParaAnotar();

      await buscarMartYEscribirSofiEncima(usuario, panel);
      expect(within(panel).getByRole('status')).toHaveTextContent(/^Buscando…$/);
      await llegoElPedidoDeSofi;
      expect(within(panel).getByRole('status')).toHaveTextContent(/^Buscando…$/);
      soltarLaRespuestaDeSofi();

      await within(panel).findByRole('button', { name: 'Anotar a Sofía Paz' });
      expect(within(panel).getByRole('status')).toHaveTextContent(/^1 alumno encontrado\.$/);
    });

    it('al borrar "mart" y escribir "sofi", la búsqueda no vuelve a pedir "mart"', async () => {
      const { usuario } = claseDeHipHop([]);
      const { pedidos, soltarLaRespuestaDeSofi } = conLaBusquedaDeSofiRetenida();
      soltarLaRespuestaDeSofi();
      const panel = await panelParaAnotar();

      await usuario.type(buscadorDe(panel), 'mart');
      await within(panel).findByRole('button', { name: 'Anotar a Martín Gómez' });
      await usuario.clear(buscadorDe(panel));
      await usuario.type(buscadorDe(panel), 'sofi');
      await within(panel).findByRole('button', { name: 'Anotar a Sofía Paz' });

      expect(pedidos).toEqual(['mart', 'sofi']);
    });
  });

  describe('el aviso de anotado', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    async function anotarAMartinaDesdeLaLista() {
      servidor.use(
        http.post('/api/clases/50/asistencias', () => HttpResponse.json(unaAsistenciaRegistrada(), { status: 201 })),
      );
      const { usuario } = claseDeHipHop([]);
      conMartinaEnLaBusqueda(CON_PACK_X8);
      const panel = await panelParaAnotar();
      await usuario.type(buscadorDe(panel), 'mart');
      await usuario.click(await within(panel).findByRole('button', { name: 'Anotar a Martina García' }));
      const aviso = await within(panel).findByRole('status');
      return { usuario, panel, aviso };
    }

    it('se va solo a los 4 segundos', async () => {
      const { panel } = await anotarAMartinaDesdeLaLista();

      act(() => vi.advanceTimersByTime(3900));
      expect(within(panel).getByRole('status')).toHaveTextContent(/^Se anotó a Martina García$/);
      act(() => vi.advanceTimersByTime(500));
      expect(within(panel).queryByRole('status')).toBeNull();
    });

    it('no se va mientras el mouse está encima, y se va al rato de sacarlo', async () => {
      const { usuario, panel, aviso } = await anotarAMartinaDesdeLaLista();

      await usuario.hover(aviso);
      act(() => vi.advanceTimersByTime(10_000));
      expect(within(panel).getByRole('status')).toHaveTextContent(/^Se anotó a Martina García$/);
      await usuario.unhover(aviso);
      act(() => vi.advanceTimersByTime(2000));
      expect(within(panel).queryByRole('status')).toBeNull();
    });
  });

  it('"Cobrar a Martina García" en la lista abre su ficha con el cobro, sin anotar', async () => {
    const pedidos: unknown[] = [];
    servidor.use(
      http.post('/api/clases/50/asistencias', async ({ request }) => {
        pedidos.push(await request.json());
        return HttpResponse.json(unaAsistenciaRegistrada(), { status: 201 });
      }),
    );
    const { usuario } = claseDeHipHop([]);
    const panel = await panelParaAnotar();

    await usuario.type(buscadorDe(panel), 'mart');
    await usuario.click(await within(panel).findByRole('button', { name: 'Cobrar a Martina García' }));

    const ficha = within(panel).getByRole('region', { name: 'Martina García' });
    const cobro = within(ficha).getByRole('form', { name: 'Cobrar y anotar' });
    expect(within(cobro).getByText('No compró ningún pack todavía.')).toBeInTheDocument();
    expect(await within(cobro).findByRole('button', { name: 'Cobrar $1.500 y anotar' })).toBeInTheDocument();
    expect(pedidos).toEqual([]);
  });

  it('una alumna que ya está en la clase dice "En la clase", con el nombre deshabilitado y sin botón para anotar', async () => {
    const { usuario } = claseDeHipHop([unaAsistencia()]);
    conAlumnosEnLaBusqueda([
      unAlumnoEnListado({ id: 10, nombre: 'Martina', apellido: 'García', ...CON_PACK_X8 }),
      unAlumnoEnListado({ id: 11, nombre: 'Martín', apellido: 'Gómez', ...CON_PACK_X8 }),
    ]);
    const panel = await panelParaAnotar();
    await screen.findByRole('row', { name: /García, Martina/ });

    await usuario.type(buscadorDe(panel), 'mart');
    await within(panel).findByRole('button', { name: 'García, Martina' });
    const resultados = within(panel).getByRole('list');
    const [deMartina, deMartin] = within(resultados).getAllByRole('listitem');

    expect(within(deMartina!).getAllByRole('button')).toEqual([
      within(deMartina!).getByRole('button', { name: 'García, Martina', description: 'Pack x8 · quedan 3' }),
    ]);
    expect(within(deMartina!).getByRole('button', { name: 'García, Martina' })).toBeDisabled();
    expect(within(deMartina!).getByText('En la clase')).toBeInTheDocument();
    expect(within(deMartin!).getAllByRole('button')).toEqual([
      within(deMartin!).getByRole('button', { name: 'Gómez, Martín' }),
      within(deMartin!).getByRole('button', { name: 'Anotar a Martín Gómez' }),
    ]);
    expect(within(deMartin!).getByRole('button', { name: 'Gómez, Martín' })).toBeEnabled();
    expect(within(deMartin!).queryByText('En la clase')).toBeNull();
  });

  describe('cuando falla una carga', () => {
    function errorInterno() {
      return HttpResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }

    it('con la lista de asistencias caída, la pantalla lo avisa y el buscador del mostrador no deja buscar', async () => {
      const { usuario } = claseDeHipHop([]);
      servidor.use(http.get('/api/clases/50/asistencias', errorInterno));
      conMartinaEnLaBusqueda(CON_PACK_X8);
      const panel = await panelParaAnotar();

      expect(await screen.findByRole('alert')).toHaveTextContent(/^Error interno del servidor$/);
      await usuario.type(buscadorDe(panel), 'mart');
      expect(buscadorDe(panel)).toBeDisabled();
      expect(buscadorDe(panel)).toHaveValue('');
      expect(within(panel).queryAllByRole('button')).toEqual([]);
    });

    it('si la lista de asistencias falla al recargarse, el mostrador deja de mostrar los resultados', async () => {
      const asistencias = [unaAsistencia({ id: 900 })];
      servidor.use(http.delete('/api/asistencias/:id', () => new HttpResponse(null, { status: 204 })));
      const { usuario } = claseDeHipHop(asistencias);
      conAlumnosEnLaBusqueda([
        unAlumnoEnListado({ id: 10, nombre: 'Martina', apellido: 'García', ...CON_PACK_X8 }),
        unAlumnoEnListado({ id: 11, nombre: 'Martín', apellido: 'Gómez', ...CON_PACK_X8 }),
      ]);
      const panel = await panelParaAnotar();
      const fila = await screen.findByRole('row', { name: /García, Martina/ });
      await usuario.type(buscadorDe(panel), 'mart');
      await within(panel).findByRole('button', { name: 'Anotar a Martín Gómez' });

      servidor.use(http.get('/api/clases/50/asistencias', errorInterno));
      await usuario.click(within(fila).getByRole('button', { name: 'Quitar' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(/^Error interno del servidor$/);
      expect(within(panel).queryAllByRole('button')).toEqual([]);
      expect(within(panel).getByRole('status')).toHaveTextContent(/^$/);
    });

    it('con la búsqueda caída, el mostrador lo avisa', async () => {
      const { usuario } = claseDeHipHop([]);
      servidor.use(http.get('/api/alumnos', errorInterno));
      const panel = await panelParaAnotar();

      await usuario.type(buscadorDe(panel), 'mart');

      expect(await within(panel).findByRole('alert')).toHaveTextContent(/^Error interno del servidor$/);
      expect(within(panel).queryAllByRole('button')).toEqual([]);
      expect(within(panel).getByRole('status')).toHaveTextContent(/^$/);
    });
  });

  it('"Anotar" en la lista sin clases para la fecha de la clase abre la ficha con el cobro y esa fecha, sin aviso de error', async () => {
    servidor.use(http.post('/api/clases/50/asistencias', () => sinClasesDisponibles()));
    const { usuario } = claseDeHipHop([]);
    conMartinaEnLaBusqueda(CON_PACK_X8);
    const panel = await panelParaAnotar();

    await usuario.type(buscadorDe(panel), 'mart');
    await usuario.click(await within(panel).findByRole('button', { name: 'Anotar a Martina García' }));

    const ficha = await within(panel).findByRole('region', { name: 'Martina García' });
    const cobro = within(ficha).getByRole('form', { name: 'Cobrar y anotar' });
    expect(within(cobro).getByText('No tiene clases disponibles para el martes, 10 de marzo.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('otro error de "Anotar" en la lista se muestra en el panel y se va al escribir en el buscador', async () => {
    servidor.use(
      http.post('/api/clases/50/asistencias', () =>
        HttpResponse.json({ error: 'Martina García ya tiene la asistencia registrada en esta clase' }, { status: 422 }),
      ),
    );
    const { usuario } = claseDeHipHop([]);
    conMartinaEnLaBusqueda(CON_PACK_X8);
    const panel = await panelParaAnotar();

    await usuario.type(buscadorDe(panel), 'mart');
    await usuario.click(await within(panel).findByRole('button', { name: 'Anotar a Martina García' }));

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      /^Martina García ya tiene la asistencia registrada en esta clase$/,
    );
    expect(within(panel).queryByRole('region')).toBeNull();
    expect(buscadorDe(panel)).toHaveValue('mart');
    await usuario.type(buscadorDe(panel), 'i');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('después de anotar, buscar lo mismo vuelve a pedir los alumnos y muestra la clase que se usó', async () => {
    const asistencias: AsistenciaParaRecepcion[] = [];
    let busquedasDeMart = 0;
    servidor.use(
      http.post('/api/clases/50/asistencias', () => {
        asistencias.push(unaAsistencia({ id: 901 }));
        return HttpResponse.json(unaAsistenciaRegistrada(), { status: 201 });
      }),
    );
    const { usuario } = claseDeHipHop(asistencias);
    servidor.use(
      http.get('/api/alumnos', ({ request }) => {
        if (new URL(request.url).searchParams.get('q') === 'mart') busquedasDeMart += 1;
        const clasesRestantes = busquedasDeMart <= 1 ? 3 : 2;
        return HttpResponse.json(
          unListadoDeAlumnos([
            unAlumnoEnListado({
              estadoPack: 'vigente',
              pagoActual: { pack: 'Pack x8', cantidadClases: 8, clasesRestantes, venceEl: '2026-03-31' },
            }),
          ]),
        );
      }),
    );
    const panel = await panelParaAnotar();

    await usuario.type(buscadorDe(panel), 'mart');
    expect(await within(panel).findByRole('button', { name: 'García, Martina' })).toHaveAccessibleDescription(
      'Pack x8 · quedan 3',
    );
    await usuario.click(within(panel).getByRole('button', { name: 'Anotar a Martina García' }));
    await within(panel).findByRole('status');
    expect(busquedasDeMart).toBe(2);

    await usuario.type(buscadorDe(panel), 'mart');
    const martina = await within(panel).findByRole('button', { name: 'García, Martina' });
    expect(martina).toHaveAccessibleDescription('Pack x8 · quedan 2');
    expect(within(panel).getByText('En la clase')).toBeInTheDocument();
    await waitFor(() => expect(busquedasDeMart).toBe(3));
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

  it('si la clase no carga, el error se ve bajo el título y hay cómo volver a la agenda', async () => {
    conSesion(RECEPCION);
    servidor.use(http.get('/api/clases/50', () => HttpResponse.json({ error: 'No existe la clase 50' }, { status: 404 })));
    renderizarEn('/clases/50');

    expect(await screen.findByRole('alert')).toHaveTextContent(/^No existe la clase 50$/);
    expect(screen.getByRole('heading', { level: 1, name: 'Asistencia' })).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Agenda' })).toHaveAttribute('href', '/agenda');
  });

  it('al elegir a una alumna, el foco pasa al nombre de su ficha', async () => {
    const { usuario } = claseDeHipHop([]);
    const panel = await panelParaAnotar();

    await buscarYElegirAMartina(usuario);

    expect(within(panel).getByRole('heading', { level: 3, name: 'Martina García' })).toHaveFocus();
  });

  it('al quitar una asistencia, el foco pasa al título "Asistencias" y no al buscador', async () => {
    const asistencias = [unaAsistencia({ id: 900 })];
    servidor.use(
      http.delete('/api/asistencias/:id', () => {
        asistencias.pop();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { usuario } = claseDeHipHop(asistencias);
    const fila = await screen.findByRole('row', { name: /García, Martina/ });

    await usuario.click(within(fila).getByRole('button', { name: 'Quitar' }));

    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Asistencias' })).toHaveFocus());
  });

  describe('al quitar una asistencia, el aviso con "Deshacer"', () => {
    const ANA = unaAsistencia({ id: 900, alumno: { id: 20, nombre: 'Ana', apellido: 'Acosta' } });
    const BRUNO = unaAsistencia({ id: 901, alumno: { id: 21, nombre: 'Bruno', apellido: 'Paz' }, pack: 'Clase suelta' });

    function claseConAnaYBruno() {
      const asistencias = [ANA, BRUNO];
      const anotados: unknown[] = [];
      servidor.use(
        http.delete('/api/asistencias/:id', ({ params }) => {
          asistencias.splice(
            asistencias.findIndex((asistencia) => asistencia.id === Number(params.id)),
            1,
          );
          return new HttpResponse(null, { status: 204 });
        }),
        http.post('/api/clases/50/asistencias', async ({ request }) => {
          const cuerpo = (await request.json()) as RegistrarAsistenciaInput;
          anotados.push(cuerpo);
          const vuelve = [ANA, BRUNO].find((asistencia) => asistencia.alumno.id === cuerpo.alumnoId)!;
          asistencias.push(vuelve);
          return HttpResponse.json(unaAsistenciaRegistrada(vuelve), { status: 201 });
        }),
      );
      return { ...claseDeHipHop(asistencias), anotados };
    }

    async function quitarA(usuario: Usuario, nombre: RegExp) {
      const fila = await screen.findByRole('row', { name: nombre });
      await usuario.click(within(fila).getByRole('button', { name: 'Quitar' }));
    }

    const filas = () => screen.getAllByRole('row').slice(1).map(celdasDe);
    const avisoDe = (texto: string) => screen.getByText(texto).parentElement!;
    const botonesDeDeshacer = () => screen.queryAllByRole('button', { name: 'Deshacer' });

    it('dice a quién se quitó, y "Deshacer" lo vuelve a anotar una sola vez', async () => {
      const { usuario, anotados } = claseConAnaYBruno();

      await quitarA(usuario, /Acosta, Ana/);
      const aviso = (await screen.findByText('Se quitó a Ana Acosta.')).parentElement!;
      expect(aviso).toHaveAttribute('role', 'status');
      expect(textosDeLosBotones(aviso)).toEqual(['Deshacer']);
      await usuario.dblClick(within(aviso).getByRole('button', { name: 'Deshacer' }));

      await screen.findByRole('row', { name: /Acosta, Ana/ });
      expect(filas()).toEqual([
        ['Paz, Bruno', 'Clase suelta', 'Quitar'],
        ['Acosta, Ana', 'Pack x8', 'Quitar'],
      ]);
      expect(anotados).toEqual([{ alumnoId: 20 }]);
      expect(screen.queryByText('Se quitó a Ana Acosta.')).toBeNull();
    });

    it('con dos quitadas seguidas, cada "Deshacer" anota a quien dice su aviso', async () => {
      const { usuario, anotados } = claseConAnaYBruno();

      await quitarA(usuario, /Acosta, Ana/);
      await screen.findByText('Se quitó a Ana Acosta.');
      await quitarA(usuario, /Paz, Bruno/);
      await screen.findByText('Se quitó a Bruno Paz.');
      expect(botonesDeDeshacer()).toHaveLength(2);

      await usuario.click(within(avisoDe('Se quitó a Ana Acosta.')).getByRole('button', { name: 'Deshacer' }));
      await screen.findByRole('row', { name: /Acosta, Ana/ });
      expect(botonesDeDeshacer()).toHaveLength(1);
      await usuario.click(within(avisoDe('Se quitó a Bruno Paz.')).getByRole('button', { name: 'Deshacer' }));
      await screen.findByRole('row', { name: /Paz, Bruno/ });

      expect(anotados).toEqual([{ alumnoId: 20 }, { alumnoId: 21 }]);
      expect(botonesDeDeshacer()).toEqual([]);
    });

    it('al deshacer, el foco pasa al título de las asistencias', async () => {
      const { usuario } = claseConAnaYBruno();

      await quitarA(usuario, /Acosta, Ana/);
      await screen.findByText('Se quitó a Ana Acosta.');
      await usuario.click(screen.getByRole('button', { name: 'Deshacer' }));

      expect(screen.getByRole('heading', { level: 2, name: 'Asistencias' })).toHaveFocus();
    });

    it('si el alumno vuelve a la clase por otro lado, su aviso se va, y otra quitada deja uno solo', async () => {
      const { usuario, anotados } = claseConAnaYBruno();
      servidor.use(
        http.get('/api/alumnos', () =>
          HttpResponse.json(
            unListadoDeAlumnos([unAlumnoEnListado({ id: 20, nombre: 'Ana', apellido: 'Acosta', ...CON_PACK_X8 })]),
          ),
        ),
      );

      await quitarA(usuario, /Acosta, Ana/);
      await screen.findByText('Se quitó a Ana Acosta.');
      await usuario.type(screen.getByRole('searchbox'), 'acosta');
      await usuario.click(await screen.findByRole('button', { name: 'Anotar a Ana Acosta' }));
      await screen.findByRole('row', { name: /Acosta, Ana/ });
      expect(screen.queryByText('Se quitó a Ana Acosta.')).toBeNull();

      await quitarA(usuario, /Acosta, Ana/);
      await screen.findByText('Se quitó a Ana Acosta.');
      expect(botonesDeDeshacer()).toHaveLength(1);
      expect(anotados).toEqual([{ alumnoId: 20 }]);
    });

    it('si "Deshacer" falla, un aviso de error muestra el mensaje de la API', async () => {
      const { usuario } = claseConAnaYBruno();
      servidor.use(
        http.post('/api/clases/50/asistencias', () =>
          HttpResponse.json({ error: 'Ana Acosta no tiene clases disponibles' }, { status: 422 }),
        ),
      );

      await quitarA(usuario, /Acosta, Ana/);
      await screen.findByText('Se quitó a Ana Acosta.');
      await usuario.click(screen.getByRole('button', { name: 'Deshacer' }));

      const error = await screen.findByRole('alert');
      expect(error).toHaveTextContent(/^Ana Acosta no tiene clases disponiblesCerrar$/);
      expect(filas()).toEqual([['Paz, Bruno', 'Clase suelta', 'Quitar']]);
      await usuario.click(within(error).getByRole('button', { name: 'Cerrar' }));
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('si quitar falla, se ve el error y no hay nada que deshacer', async () => {
      const { usuario } = claseConAnaYBruno();
      servidor.use(
        http.delete('/api/asistencias/:id', () => HttpResponse.json({ error: 'El mes ya está liquidado' }, { status: 422 })),
      );

      await quitarA(usuario, /Acosta, Ana/);

      expect(await screen.findByRole('alert')).toHaveTextContent(/^El mes ya está liquidado$/);
      expect(screen.queryByText('Se quitó a Ana Acosta.')).toBeNull();
      expect(botonesDeDeshacer()).toEqual([]);
    });

    it('no pasa a otra clase', async () => {
      const { usuario, router } = claseConAnaYBruno();
      servidor.use(
        http.get('/api/clases/51', () => HttpResponse.json(unaClase({ id: 51, estilo: 'Salsa' }))),
        http.get('/api/clases/51/asistencias', () => HttpResponse.json({ items: [] })),
      );
      await screen.findByRole('row', { name: /Acosta, Ana/ });
      await act(() => router.navigate('/clases/51'));
      await screen.findByText('Todavía no hay asistencias.');
      await act(() => router.navigate('/clases/50'));

      await quitarA(usuario, /Acosta, Ana/);
      await screen.findByText('Se quitó a Ana Acosta.');
      await act(() => router.navigate('/clases/51'));

      await screen.findByRole('heading', { level: 1, name: 'Asistencia · Salsa' });
      expect(screen.queryByText('Se quitó a Ana Acosta.')).toBeNull();
    });
  });

  it('al cancelar la clase, el foco pasa a su título', async () => {
    let clase: Clase = HIP_HOP_DEL_10;
    const { usuario } = claseDeHipHop([]);
    servidor.use(
      http.get('/api/clases/50', () => HttpResponse.json(clase)),
      http.patch('/api/clases/50', () => {
        clase = { ...HIP_HOP_DEL_10, estado: 'cancelada' };
        return HttpResponse.json(clase);
      }),
    );

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Cancelar clase…' }));
    await usuario.click(screen.getByRole('button', { name: 'Sí, cancelar la clase' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Editar clase' })).toBeNull());
    const titulo = screen.getByRole('heading', { level: 1, name: 'Asistencia · Hip-Hop' });
    await waitFor(() => expect(titulo).toContainElement(document.activeElement as HTMLElement));
  });

  it('la barra muestra el profesor que da la clase', async () => {
    claseDeHipHop([]);

    expect(await barraDeLaClase()).toHaveTextContent(/^martes, 10 de marzo, 19:00 a 20:30 · InicialErik Zapata$/);
  });

  it('con una suplencia, la barra muestra al suplente y "suplente de {titular}"', async () => {
    claseDeHipHop([], SUPLENCIA_DE_MARTA);

    const barra = await barraDeLaClase();
    expect(barra).toHaveTextContent(
      /^martes, 10 de marzo, 19:00 a 20:30 · InicialMarta Gómezsuplente de Lucía Fernández$/,
    );
    expect(within(barra).getByText('suplente de Lucía Fernández')).toBeInTheDocument();
  });

  it('el lápiz "Editar clase" abre un menú con suplencia y cancelar, y Escape lo cierra', async () => {
    const { usuario } = claseDeHipHop([]);

    const lapiz = await screen.findByRole('button', { name: 'Editar clase' });
    expect(lapiz).toHaveAttribute('aria-haspopup', 'menu');
    expect(lapiz).toHaveAttribute('aria-expanded', 'false');
    await usuario.click(lapiz);

    const menu = screen.getByRole('menu', { name: 'Editar clase' });
    expect(lapiz).toHaveAttribute('aria-expanded', 'true');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Registrar suplencia…',
      'Cancelar clase…',
    ]);
    await usuario.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(lapiz).toHaveAttribute('aria-expanded', 'false');
  });

  it('un clic fuera del menú lo cierra y deja el foco donde se tocó', async () => {
    const { usuario } = claseDeHipHop([]);

    const lapiz = await screen.findByRole('button', { name: 'Editar clase' });
    await usuario.click(lapiz);
    expect(screen.getByRole('menu', { name: 'Editar clase' })).toBeInTheDocument();
    const buscador = buscadorDe(await panelParaAnotar());
    await usuario.click(buscador);

    expect(screen.queryByRole('menu')).toBeNull();
    expect(lapiz).toHaveAttribute('aria-expanded', 'false');
    expect(buscador).toHaveFocus();
  });

  it('el menú del lápiz se recorre con las flechas, Home y End, y empieza con foco en el primer ítem', async () => {
    const { usuario } = claseDeHipHop([], SUPLENCIA_DE_MARTA);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    const item = (nombre: string) => screen.getByRole('menuitem', { name: nombre });

    expect(item('Registrar suplencia…')).toHaveFocus();
    await usuario.keyboard('{ArrowDown}');
    expect(item('Volver a Lucía Fernández')).toHaveFocus();
    await usuario.keyboard('{ArrowDown}');
    expect(item('Cancelar clase…')).toHaveFocus();
    await usuario.keyboard('{ArrowDown}');
    expect(item('Registrar suplencia…')).toHaveFocus();
    await usuario.keyboard('{ArrowUp}');
    expect(item('Cancelar clase…')).toHaveFocus();
    await usuario.keyboard('{Home}');
    expect(item('Registrar suplencia…')).toHaveFocus();
    await usuario.keyboard('{End}');
    expect(item('Cancelar clase…')).toHaveFocus();
    await usuario.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Editar clase' })).toHaveFocus();
  });

  it('con una suplencia, el menú del lápiz ofrece "Volver a Lucía Fernández"', async () => {
    const { usuario } = claseDeHipHop([], SUPLENCIA_DE_MARTA);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));

    expect(within(screen.getByRole('menu')).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Registrar suplencia…',
      'Volver a Lucía Fernández',
      'Cancelar clase…',
    ]);
  });

  it('en una clase única, el menú del lápiz ofrece solo "Cancelar clase…", sin separador, y cancelarla manda el estado cancelada', async () => {
    let cuerpoRecibido: unknown;
    const workshop = unaClase({ horarioId: null, profesorTitular: null, tieneCambios: true });
    servidor.use(
      http.patch('/api/clases/50', async ({ request }) => {
        cuerpoRecibido = await request.json();
        return HttpResponse.json({ ...workshop, estado: 'cancelada' });
      }),
    );
    const { usuario } = claseDeHipHop([], workshop);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));

    const menu = screen.getByRole('menu', { name: 'Editar clase' });
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Cancelar clase…']);
    expect(within(menu).queryByRole('separator')).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: 'Cancelar clase…' })).toHaveFocus();
    await usuario.click(within(menu).getByRole('menuitem', { name: 'Cancelar clase…' }));
    await usuario.click(
      within(screen.getByRole('dialog', { name: '¿Cancelar la clase?' })).getByRole('button', { name: 'Sí, cancelar la clase' }),
    );

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(cuerpoRecibido).toEqual({ estado: 'cancelada' });
  });

  it('"Cancelar clase…" pide confirmación y "Sí, cancelar la clase" manda el estado cancelada', async () => {
    let cuerpoRecibido: unknown;
    servidor.use(
      http.patch('/api/clases/50', async ({ request }) => {
        cuerpoRecibido = await request.json();
        return HttpResponse.json({ ...HIP_HOP_DEL_10, estado: 'cancelada' });
      }),
    );
    const { usuario } = claseDeHipHop([]);

    const lapiz = await screen.findByRole('button', { name: 'Editar clase' });
    expect(screen.queryByRole('button', { name: 'Cancelar clase' })).toBeNull();
    await usuario.click(lapiz);
    await usuario.click(screen.getByRole('menuitem', { name: 'Cancelar clase…' }));

    expect(screen.queryByRole('menu')).toBeNull();
    const dialogo = screen.getByRole('dialog', { name: '¿Cancelar la clase?' });
    expect(dialogo).toHaveTextContent(/^¿Cancelar la clase\?Hip-Hop · martes, 10 de marzo, 19:00 a 20:30NoSí, cancelar la clase$/);
    expect(within(dialogo).getAllByRole('button').map((boton) => boton.textContent)).toEqual(['No', 'Sí, cancelar la clase']);
    expect(cuerpoRecibido).toBeUndefined();
    await usuario.click(within(dialogo).getByRole('button', { name: 'Sí, cancelar la clase' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(cuerpoRecibido).toEqual({ estado: 'cancelada' });
  });

  it('"No" cierra la confirmación sin cancelar la clase', async () => {
    const pedidos: unknown[] = [];
    servidor.use(
      http.patch('/api/clases/50', async ({ request }) => {
        pedidos.push(await request.json());
        return HttpResponse.json(HIP_HOP_DEL_10);
      }),
    );
    const { usuario } = claseDeHipHop([]);

    const lapiz = await screen.findByRole('button', { name: 'Editar clase' });
    await usuario.click(lapiz);
    await usuario.click(screen.getByRole('menuitem', { name: 'Cancelar clase…' }));
    await usuario.click(within(screen.getByRole('dialog', { name: '¿Cancelar la clase?' })).getByRole('button', { name: 'No' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(pedidos).toEqual([]);
    expect(lapiz).toHaveFocus();
  });

  it('un error de la API al cancelar se muestra en el diálogo, que queda abierto', async () => {
    servidor.use(
      http.patch('/api/clases/50', () =>
        HttpResponse.json({ error: 'La clase tiene asistencias registradas y no se puede cancelar' }, { status: 422 }),
      ),
    );
    const { usuario } = claseDeHipHop([]);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Cancelar clase…' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Cancelar la clase?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Sí, cancelar la clase' }));

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      /^La clase tiene asistencias registradas y no se puede cancelar$/,
    );
    expect(screen.getByRole('dialog', { name: '¿Cancelar la clase?' })).toBe(dialogo);
  });

  it('una clase cancelada no tiene el lápiz para editarla', async () => {
    claseDeHipHop([unaAsistencia()], unaClase({ estado: 'cancelada' }));

    await screen.findByRole('row', { name: /García, Martina/ });

    expect(screen.queryByRole('button', { name: 'Editar clase' })).toBeNull();
    const encabezado = screen.getByRole('heading', { level: 1, name: 'Asistencia · Hip-Hop' }).parentElement!;
    expect(encabezado).toHaveTextContent(/^AgendaAsistencia · Hip-Hop$/);
    expect(within(encabezado).queryByRole('button')).toBeNull();
  });

  it('"Registrar suplencia…" busca sin tildes, y elegir a Marta Gómez y "Confirmar suplencia" manda su id', async () => {
    let cuerpoRecibido: unknown;
    servidor.use(
      http.patch('/api/clases/50', async ({ request }) => {
        cuerpoRecibido = await request.json();
        return HttpResponse.json({ ...HIP_HOP_DEL_10, profesor: MARTA });
      }),
    );
    const { usuario } = claseDeHipHop([]);
    conProfesoresActivos([ERIK, MARTA, IARU]);

    const lapiz = await screen.findByRole('button', { name: 'Editar clase' });
    expect(screen.queryByLabelText('Profesor que da la clase')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Registrar suplencia' })).toBeNull();
    await usuario.click(lapiz);
    await usuario.click(screen.getByRole('menuitem', { name: 'Registrar suplencia…' }));

    const eleccion = screen.getByRole('dialog', { name: '¿Quién da la clase?' });
    const buscador = within(eleccion).getByRole('searchbox', { name: 'Buscar profesor' });
    expect(buscador).toHaveFocus();
    expect(buscador).toHaveAttribute('placeholder', 'Buscar profesor');
    expect(eleccion).toHaveTextContent(/^¿Quién da la clase\?Hip-Hop · martes, 10 de marzo, 19:00 a 20:30/);
    await usuario.type(buscador, 'gomez');
    await within(eleccion).findByRole('button', { name: 'Marta Gómez' });
    expect(textosDeLosBotones(eleccion)).toEqual(['Marta Gómez', 'Cancelar']);
    await usuario.click(within(eleccion).getByRole('button', { name: 'Marta Gómez' }));

    const confirmacion = screen.getByRole('dialog', { name: 'Confirmar cambio de profesor' });
    expect(confirmacion).toHaveTextContent(
      /^Confirmar cambio de profesorClaseHip-Hop, martes, 10 de marzo, 19:00Hoy figuraErik ZapataPasa a darMarta GómezLas asistencias de este día se le liquidan a Marta Gómez\. Las otras semanas siguen con Erik Zapata\.VolverConfirmar suplencia$/,
    );
    expect(cuerpoRecibido).toBeUndefined();
    await usuario.click(within(confirmacion).getByRole('button', { name: 'Confirmar suplencia' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(cuerpoRecibido).toEqual({ profesorId: 3 });
    expect(lapiz).toHaveFocus();
  });

  it('la lista de "¿Quién da la clase?" no tiene al profesor de hoy y pone primero al titular, aunque no esté entre los activos', async () => {
    const { usuario } = claseDeHipHop([], SUPLENCIA_DE_MARTA);
    conProfesoresActivos([ERIK, MARTA, IARU]);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Registrar suplencia…' }));

    const eleccion = screen.getByRole('dialog', { name: '¿Quién da la clase?' });
    await within(eleccion).findByRole('button', { name: /Erik Zapata/ });
    expect(textosDeLosBotones(eleccion)).toEqual(['Lucía Fernándeztitular', 'Erik Zapata', 'Iaru Speroni', 'Cancelar']);
    const titular = within(eleccion).getByRole('button', { name: /Lucía Fernández/ });
    expect(within(titular).getByText('titular')).toBeInTheDocument();
  });

  it('sin coincidencias, "¿Quién da la clase?" lo dice; Enter con un solo profesor lo elige, y "Volver" regresa a la lista', async () => {
    const { usuario } = claseDeHipHop([]);
    conProfesoresActivos([ERIK, MARTA, IARU]);

    const lapiz = await screen.findByRole('button', { name: 'Editar clase' });
    await usuario.click(lapiz);
    await usuario.click(screen.getByRole('menuitem', { name: 'Registrar suplencia…' }));
    const eleccion = screen.getByRole('dialog', { name: '¿Quién da la clase?' });
    await within(eleccion).findByRole('button', { name: 'Marta Gómez' });
    const buscador = within(eleccion).getByRole('searchbox', { name: 'Buscar profesor' });

    await usuario.type(buscador, 'zzz');
    expect(eleccion).toHaveTextContent(/^¿Quién da la clase\?Hip-Hop · martes, 10 de marzo, 19:00 a 20:30Ningún profesor coincide con "zzz"\.Cancelar$/);
    expect(textosDeLosBotones(eleccion)).toEqual(['Cancelar']);

    await usuario.clear(buscador);
    await usuario.type(buscador, 'speroni iaru{Enter}');
    const confirmacion = screen.getByRole('dialog', { name: 'Confirmar cambio de profesor' });
    expect(within(confirmacion).getByText('Iaru Speroni', { selector: 'dd' })).toBeInTheDocument();

    await usuario.click(within(confirmacion).getByRole('button', { name: 'Volver' }));
    const deNuevo = screen.getByRole('dialog', { name: '¿Quién da la clase?' });
    expect(within(deNuevo).getByRole('searchbox', { name: 'Buscar profesor' })).toHaveValue('speroni iaru');
    await usuario.click(within(deNuevo).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(lapiz).toHaveFocus();

    await usuario.click(lapiz);
    await usuario.click(screen.getByRole('menuitem', { name: 'Registrar suplencia…' }));
    expect(screen.getByRole('searchbox', { name: 'Buscar profesor' })).toHaveValue('');
  });

  it('"Volver a Lucía Fernández" confirma con "Volver al titular" y manda su id; "Volver" ahí cierra', async () => {
    let cuerpoRecibido: unknown;
    servidor.use(
      http.patch('/api/clases/50', async ({ request }) => {
        cuerpoRecibido = await request.json();
        return HttpResponse.json({ ...SUPLENCIA_DE_MARTA, profesor: LUCIA });
      }),
    );
    const { usuario } = claseDeHipHop([], SUPLENCIA_DE_MARTA);

    const lapiz = await screen.findByRole('button', { name: 'Editar clase' });
    await usuario.click(lapiz);
    await usuario.click(screen.getByRole('menuitem', { name: 'Volver a Lucía Fernández' }));
    await usuario.click(
      within(screen.getByRole('dialog', { name: 'Confirmar cambio de profesor' })).getByRole('button', { name: 'Volver' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(lapiz).toHaveFocus();

    await usuario.click(lapiz);
    await usuario.click(screen.getByRole('menuitem', { name: 'Volver a Lucía Fernández' }));
    const confirmacion = screen.getByRole('dialog', { name: 'Confirmar cambio de profesor' });
    expect(confirmacion).toHaveTextContent(
      /^Confirmar cambio de profesorClaseHip-Hop, martes, 10 de marzo, 19:00Hoy figuraMarta GómezPasa a darLucía FernándezLa clase vuelve a Lucía Fernández, y las asistencias de este día se le liquidan a Lucía Fernández\.VolverVolver al titular$/,
    );
    await usuario.click(within(confirmacion).getByRole('button', { name: 'Volver al titular' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(cuerpoRecibido).toEqual({ profesorId: 4 });
  });

  it('un error de la API al confirmar el cambio de profesor se muestra en la confirmación, y no queda al volver a abrirla', async () => {
    servidor.use(
      http.patch('/api/clases/50', () =>
        HttpResponse.json({ error: 'El mes de la clase ya está liquidado' }, { status: 422 }),
      ),
    );
    const { usuario } = claseDeHipHop([], SUPLENCIA_DE_MARTA);

    const lapiz = await screen.findByRole('button', { name: 'Editar clase' });
    await usuario.click(lapiz);
    await usuario.click(screen.getByRole('menuitem', { name: 'Volver a Lucía Fernández' }));
    const confirmacion = screen.getByRole('dialog', { name: 'Confirmar cambio de profesor' });
    await usuario.click(within(confirmacion).getByRole('button', { name: 'Volver al titular' }));

    expect(await within(confirmacion).findByRole('alert')).toHaveTextContent(/^El mes de la clase ya está liquidado$/);
    expect(screen.getByRole('dialog', { name: 'Confirmar cambio de profesor' })).toBe(confirmacion);

    await usuario.click(within(confirmacion).getByRole('button', { name: 'Volver' }));
    await usuario.click(lapiz);
    await usuario.click(screen.getByRole('menuitem', { name: 'Volver a Lucía Fernández' }));
    expect(within(screen.getByRole('dialog', { name: 'Confirmar cambio de profesor' })).queryByRole('alert')).toBeNull();
  });

  it('mientras se guarda el cambio de profesor, "Volver" está deshabilitado y el fondo no cierra la confirmación', async () => {
    let soltar = () => {};
    const respuesta = new Promise<void>((resolver) => {
      soltar = resolver;
    });
    servidor.use(
      http.patch('/api/clases/50', async () => {
        await respuesta;
        return HttpResponse.json({ ...SUPLENCIA_DE_MARTA, profesor: LUCIA });
      }),
    );
    const { usuario } = claseDeHipHop([], SUPLENCIA_DE_MARTA);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Volver a Lucía Fernández' }));
    const confirmacion = screen.getByRole('dialog', { name: 'Confirmar cambio de profesor' });
    await usuario.click(within(confirmacion).getByRole('button', { name: 'Volver al titular' }));

    await waitFor(() => expect(within(confirmacion).getByRole('button', { name: 'Volver' })).toBeDisabled());
    expect(within(confirmacion).getByRole('button', { name: 'Volver al titular' })).toBeDisabled();
    await usuario.click(confirmacion.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Confirmar cambio de profesor' })).toBe(confirmacion);

    soltar();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('mientras se cancela la clase, "No" está deshabilitado y el fondo no cierra la confirmación', async () => {
    let soltar = () => {};
    const respuesta = new Promise<void>((resolver) => {
      soltar = resolver;
    });
    servidor.use(
      http.patch('/api/clases/50', async () => {
        await respuesta;
        return HttpResponse.json({ ...HIP_HOP_DEL_10, estado: 'cancelada' });
      }),
    );
    const { usuario } = claseDeHipHop([]);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Cancelar clase…' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Cancelar la clase?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Sí, cancelar la clase' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'No' })).toBeDisabled());
    expect(within(dialogo).getByRole('button', { name: 'Sí, cancelar la clase' })).toBeDisabled();
    await usuario.click(dialogo.parentElement!);
    expect(screen.getByRole('dialog', { name: '¿Cancelar la clase?' })).toBe(dialogo);

    soltar();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('"¿Quién da la clase?" muestra hasta 8 profesores, dice cuántos más hay y el buscador encuentra a los demás', async () => {
    const apellidos = ['Acosta', 'Benítez', 'Castro', 'Duarte', 'Escobar', 'Funes', 'Giménez', 'Herrera', 'Ibarra', 'Juárez'];
    const { usuario } = claseDeHipHop([]);
    conProfesoresActivos([ERIK, ...apellidos.map((apellido, indice) => ({ id: 10 + indice, nombre: 'Ana', apellido }))]);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Registrar suplencia…' }));

    const eleccion = screen.getByRole('dialog', { name: '¿Quién da la clase?' });
    expect(await within(eleccion).findByText('Y 2 más: buscalos por nombre.')).toBeInTheDocument();
    expect(textosDeLosBotones(eleccion)).toEqual([
      'Ana Acosta',
      'Ana Benítez',
      'Ana Castro',
      'Ana Duarte',
      'Ana Escobar',
      'Ana Funes',
      'Ana Giménez',
      'Ana Herrera',
      'Cancelar',
    ]);

    await usuario.type(within(eleccion).getByRole('searchbox', { name: 'Buscar profesor' }), 'juarez');

    expect(textosDeLosBotones(eleccion)).toEqual(['Ana Juárez', 'Cancelar']);
    expect(within(eleccion).queryByText(/buscalos por nombre/)).toBeNull();
  });

  it('sin otros profesores activos, "¿Quién da la clase?" dice "No hay otros profesores activos."', async () => {
    const { usuario } = claseDeHipHop([]);
    conProfesoresActivos([ERIK]);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Registrar suplencia…' }));

    const eleccion = screen.getByRole('dialog', { name: '¿Quién da la clase?' });
    expect(await within(eleccion).findByText('No hay otros profesores activos.')).toBeInTheDocument();
    expect(eleccion).toHaveTextContent(
      /^¿Quién da la clase\?Hip-Hop · martes, 10 de marzo, 19:00 a 20:30No hay otros profesores activos\.Cancelar$/,
    );
    expect(textosDeLosBotones(eleccion)).toEqual(['Cancelar']);
  });

  it('un titular que también está entre los activos aparece una sola vez en "¿Quién da la clase?"', async () => {
    const { usuario } = claseDeHipHop([], SUPLENCIA_DE_MARTA);
    conProfesoresActivos([ERIK, LUCIA, MARTA, IARU]);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Registrar suplencia…' }));

    const eleccion = screen.getByRole('dialog', { name: '¿Quién da la clase?' });
    await within(eleccion).findByRole('button', { name: /Erik Zapata/ });
    expect(textosDeLosBotones(eleccion)).toEqual(['Lucía Fernándeztitular', 'Erik Zapata', 'Iaru Speroni', 'Cancelar']);
  });

  it('Enter en el buscador con dos profesores en la lista no elige a nadie', async () => {
    const pedidos: unknown[] = [];
    servidor.use(
      http.patch('/api/clases/50', async ({ request }) => {
        pedidos.push(await request.json());
        return HttpResponse.json(HIP_HOP_DEL_10);
      }),
    );
    const { usuario } = claseDeHipHop([]);
    conProfesoresActivos([ERIK, MARTA, IARU]);

    await usuario.click(await screen.findByRole('button', { name: 'Editar clase' }));
    await usuario.click(screen.getByRole('menuitem', { name: 'Registrar suplencia…' }));
    const eleccion = screen.getByRole('dialog', { name: '¿Quién da la clase?' });
    await within(eleccion).findByRole('button', { name: 'Marta Gómez' });
    await usuario.type(within(eleccion).getByRole('searchbox', { name: 'Buscar profesor' }), 'ar{Enter}');

    expect(textosDeLosBotones(eleccion)).toEqual(['Marta Gómez', 'Iaru Speroni', 'Cancelar']);
    expect(screen.getAllByRole('dialog')).toEqual([eleccion]);
    expect(screen.queryByRole('dialog', { name: 'Confirmar cambio de profesor' })).toBeNull();
    expect(pedidos).toEqual([]);
  });
});
