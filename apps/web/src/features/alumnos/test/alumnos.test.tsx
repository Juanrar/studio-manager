import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { AlumnoEnListado } from '@studio/shared';
import { unAlumno, unAlumnoEnListado, unaFichaDeAlumno, unListadoDeAlumnos, unResumenDeAlumno } from '../../../../test/datos.ts';
import { RECEPCION, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';
import { simularPantallaAngosta } from '../../../../test/pantalla.ts';
import { celdasDe } from '../../../../test/tabla.ts';

describe('/alumnos', () => {
  it('buscar "garcia" pide la búsqueda a la API y muestra el resultado', async () => {
    conSesion(RECEPCION);
    const busquedas: (string | null)[] = [];
    servidor.use(
      http.get('/api/alumnos', ({ request }) => {
        const q = new URL(request.url).searchParams.get('q');
        busquedas.push(q);
        return HttpResponse.json(
          unListadoDeAlumnos(q === 'garcia' ? [unAlumnoEnListado({ nombre: 'Martina', apellido: 'García' })] : []),
        );
      }),
    );
    const { usuario } = renderizarEn('/alumnos');

    await usuario.type(await screen.findByRole('searchbox', { name: 'Buscar alumno' }), 'garcia');

    expect(await screen.findByRole('link', { name: 'García, Martina' })).toBeInTheDocument();
    expect(busquedas).toEqual([null, 'garcia']);
  });

  it('la tabla muestra estado del pack, clases, vencimiento y última clase, "Dado de baja" para los inactivos y el total de vigentes', async () => {
    conSesion(RECEPCION);
    servidor.use(
      http.get('/api/alumnos', () =>
        HttpResponse.json(
          unListadoDeAlumnos(
            [
              unAlumnoEnListado({
                id: 11,
                nombre: 'Lucía',
                apellido: 'Fernández',
                dni: null,
                telefono: null,
                estadoPack: 'vencido',
                pagoActual: { pack: 'Pack x4', cantidadClases: 4, clasesRestantes: 2, venceEl: '2025-12-20' },
                ultimaClase: '2025-12-02',
              }),
              unAlumnoEnListado({
                id: 10,
                nombre: 'Martina',
                apellido: 'García',
                dni: '38555666',
                telefono: '11 5555-0000',
                estadoPack: 'vigente',
                pagoActual: { pack: 'Pack x8', cantidadClases: 8, clasesRestantes: 6, venceEl: '2026-04-01' },
                ultimaClase: '2026-03-03',
              }),
              unAlumnoEnListado({
                id: 12,
                nombre: 'Paula',
                apellido: 'Morales',
                dni: '35101202',
                telefono: '11 6060-7070',
                activo: false,
                estadoPack: 'vigente',
                pagoActual: { pack: 'Pack x8', cantidadClases: 8, clasesRestantes: 8, venceEl: '2026-04-05' },
              }),
              unAlumnoEnListado({ id: 13, nombre: 'Joaquín', apellido: 'Pérez', dni: null, telefono: null }),
            ],
            { vigentes: 1, hoy: '2026-03-10' },
          ),
        ),
      ),
    );
    renderizarEn('/alumnos');

    await screen.findByRole('link', { name: 'García, Martina' });
    const [, ...filas] = screen.getAllByRole('row');
    expect(filas.map(celdasDe)).toEqual([
      ['Fernández, Lucía', 'Vencido', 'Pack x4', '2 de 4', '20 dic 2025', '—', '—', '2 dic 2025'],
      ['García, Martina', 'Vigente', 'Pack x8', '6 de 8', '1 abr', '11 5555-0000', '38555666', '3 mar'],
      ['Morales, Paula', 'Dado de baja', 'Pack x8', '8 de 8', '5 abr', '11 6060-7070', '35101202', '—'],
      ['Pérez, Joaquín', 'Sin pack', '—', '—', '—', '—', '—', '—'],
    ]);
    expect(screen.getByText('4 alumnos · 1 con el pack vigente')).toBeInTheDocument();
  });

  it('en el teléfono, los datos del renglón que no se entienden solos llevan su etiqueta', async () => {
    conSesion(RECEPCION);
    const martina = unAlumnoEnListado({
      id: 10,
      nombre: 'Martina',
      apellido: 'García',
      dni: '38555666',
      estadoPack: 'vigente',
      pagoActual: { pack: 'Pack x8', cantidadClases: 8, clasesRestantes: 6, venceEl: '2026-04-01' },
      ultimaClase: '2026-03-03',
    });
    servidor.use(http.get('/api/alumnos', () => HttpResponse.json(unListadoDeAlumnos([martina]))));
    renderizarEn('/alumnos');

    const fila = (await screen.findByRole('link', { name: 'García, Martina' })).closest('tr')!;

    expect(within(fila).getAllByRole('cell').map((celda) => celda.dataset.etiqueta ?? null)).toEqual([
      null,
      null,
      null,
      'Clases',
      'Vence',
      null,
      'DNI',
      'Última clase',
    ]);
  });

  it('"Mostrar dados de baja" es un interruptor que suma a los dados de baja', async () => {
    conSesion(RECEPCION);
    const martina = unAlumnoEnListado({ id: 10, nombre: 'Martina', apellido: 'García' });
    const paula = unAlumnoEnListado({ id: 12, nombre: 'Paula', apellido: 'Morales', activo: false });
    const pedidos: (string | null)[] = [];
    servidor.use(
      http.get('/api/alumnos', ({ request }) => {
        const incluirInactivos = new URL(request.url).searchParams.get('incluirInactivos');
        pedidos.push(incluirInactivos);
        return HttpResponse.json(unListadoDeAlumnos(incluirInactivos === 'true' ? [martina, paula] : [martina]));
      }),
    );
    const { usuario } = renderizarEn('/alumnos');
    await screen.findByRole('link', { name: 'García, Martina' });
    const interruptor = screen.getByRole('switch', { name: 'Mostrar dados de baja' });
    expect(interruptor).not.toBeChecked();

    await usuario.click(interruptor);

    expect(await screen.findByRole('link', { name: 'Morales, Paula' })).toBeInTheDocument();
    expect(interruptor).toBeChecked();
    expect(pedidos).toEqual([null, 'true']);
  });

  it.each([
    { pantalla: 'ancha', angosta: false, orden: ['Mostrar dados de baja', 'Buscar alumno', 'Nuevo alumno'] },
    { pantalla: 'angosta', angosta: true, orden: ['Nuevo alumno', 'Buscar alumno', 'Mostrar dados de baja'] },
  ])('en una pantalla $pantalla, Tab recorre el encabezado en el orden en que se ve', async ({ angosta, orden }) => {
    simularPantallaAngosta(angosta);
    conSesion(RECEPCION);
    servidor.use(http.get('/api/alumnos', () => HttpResponse.json(unListadoDeAlumnos([]))));
    const { usuario } = renderizarEn('/alumnos');
    await screen.findByText('No hay alumnos que coincidan con la búsqueda.');
    screen.getByRole('button', { name: 'Cerrar sesión' }).focus();

    for (const nombre of orden) {
      await usuario.tab();
      expect(document.activeElement).toHaveAccessibleName(nombre);
    }
  });

  it('si la pantalla cambia de ancho mientras se busca, el buscador conserva el foco y lo escrito', async () => {
    conSesion(RECEPCION);
    servidor.use(http.get('/api/alumnos', () => HttpResponse.json(unListadoDeAlumnos([]))));
    const { usuario } = renderizarEn('/alumnos');
    await usuario.type(await screen.findByRole('searchbox', { name: 'Buscar alumno' }), 'gar');

    act(() => simularPantallaAngosta(true));
    await usuario.keyboard('cia');
    act(() => simularPantallaAngosta(false));
    await usuario.keyboard(' m');

    expect(screen.getByRole('searchbox', { name: 'Buscar alumno' })).toHaveFocus();
    expect(screen.getByRole('searchbox', { name: 'Buscar alumno' })).toHaveValue('garcia m');
  });

  it('abrir un alumno muestra su ficha en una ventana sin perder la búsqueda, y cerrarla vuelve a la lista', async () => {
    conSesion(RECEPCION);
    const martina = unaFichaDeAlumno({ id: 10, nombre: 'Martina', apellido: 'García' });
    servidor.use(
      http.get('/api/alumnos', () =>
        HttpResponse.json(unListadoDeAlumnos([unAlumnoEnListado({ id: 10, nombre: 'Martina', apellido: 'García' })])),
      ),
      http.get('/api/alumnos/10', () => HttpResponse.json(martina)),
      http.get('/api/alumnos/10/resumen', () => HttpResponse.json(unResumenDeAlumno())),
    );
    const { usuario, router } = renderizarEn('/alumnos');

    await usuario.type(await screen.findByRole('searchbox', { name: 'Buscar alumno' }), 'garcia');
    await usuario.click(await screen.findByRole('link', { name: 'García, Martina' }));

    const ficha = await screen.findByRole('dialog', { name: 'Ficha de Martina García' });
    expect(within(ficha).getByRole('heading', { name: 'Martina García' })).toBeInTheDocument();
    expect(await within(ficha).findByText('Clases tomadas', { selector: 'div' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/alumnos/10');
    expect(screen.getByRole('searchbox', { name: 'Buscar alumno' })).toHaveValue('garcia');

    await usuario.click(within(ficha).getByRole('button', { name: 'Cerrar' }));

    expect(screen.queryByRole('dialog', { name: 'Ficha de Martina García' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/alumnos');
    expect(screen.getByRole('searchbox', { name: 'Buscar alumno' })).toHaveValue('garcia');
  });

  it('crear un alumno manda los datos y el nuevo aparece en la tabla', async () => {
    conSesion(RECEPCION);
    const alumnos: AlumnoEnListado[] = [];
    let cuerpoRecibido: unknown;
    servidor.use(
      http.get('/api/alumnos', () => HttpResponse.json(unListadoDeAlumnos(alumnos))),
      http.post('/api/alumnos', async ({ request }) => {
        cuerpoRecibido = await request.json();
        const creado = unAlumno({ id: 11, nombre: 'Lucía', apellido: 'Ferreyra', dni: null, telefono: null });
        alumnos.push(unAlumnoEnListado(creado));
        return HttpResponse.json(creado, { status: 201 });
      }),
    );
    const { usuario } = renderizarEn('/alumnos');

    await usuario.click(await screen.findByRole('button', { name: 'Nuevo alumno' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo alumno' });
    await usuario.type(within(dialogo).getByLabelText('Nombre'), 'Lucía');
    await usuario.type(within(dialogo).getByLabelText('Apellido'), 'Ferreyra');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('link', { name: 'Ferreyra, Lucía' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(cuerpoRecibido).toMatchObject({ nombre: 'Lucía', apellido: 'Ferreyra' });
  });

  it('el alta no le ofrece a recepción autocompletar con sus propios datos, y el DNI pide el teclado numérico', async () => {
    conSesion(RECEPCION);
    servidor.use(http.get('/api/alumnos', () => HttpResponse.json(unListadoDeAlumnos([]))));
    const { usuario } = renderizarEn('/alumnos');

    await usuario.click(await screen.findByRole('button', { name: 'Nuevo alumno' }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Nuevo alumno' }));

    for (const etiqueta of ['Nombre', 'Apellido', 'DNI', 'Teléfono', 'Email', 'Fecha de nacimiento', 'Contacto de emergencia']) {
      expect(dialogo.getByLabelText(etiqueta)).toHaveAttribute('autocomplete', 'off');
    }
    expect(dialogo.getByLabelText('DNI')).toHaveAttribute('inputmode', 'numeric');
  });

  it('mientras guarda un alta, el diálogo no se cierra con "Cancelar" ni con el fondo', async () => {
    conSesion(RECEPCION);
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    servidor.use(
      http.get('/api/alumnos', () => HttpResponse.json(unListadoDeAlumnos([]))),
      http.post('/api/alumnos', async () => {
        await respuesta;
        return HttpResponse.json(unAlumno({ id: 11, nombre: 'Lucía', apellido: 'Ferreyra' }), { status: 201 });
      }),
    );
    const { usuario } = renderizarEn('/alumnos');
    await usuario.click(await screen.findByRole('button', { name: 'Nuevo alumno' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo alumno' });
    await usuario.type(within(dialogo).getByLabelText('Nombre'), 'Lucía');
    await usuario.type(within(dialogo).getByLabelText('Apellido'), 'Ferreyra');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.click(dialogo.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Nuevo alumno' })).toBe(dialogo);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nuevo alumno' })).toBeNull());
  });

  it('un DNI repetido muestra el mensaje de la API y deja el formulario abierto', async () => {
    conSesion(RECEPCION);
    servidor.use(
      http.get('/api/alumnos', () => HttpResponse.json(unListadoDeAlumnos([]))),
      http.post('/api/alumnos', () =>
        HttpResponse.json({ error: 'Ya existe un alumno con ese DNI' }, { status: 422 }),
      ),
    );
    const { usuario } = renderizarEn('/alumnos');

    await usuario.click(await screen.findByRole('button', { name: 'Nuevo alumno' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo alumno' });
    await usuario.type(within(dialogo).getByLabelText('Nombre'), 'Lucía');
    await usuario.type(within(dialogo).getByLabelText('Apellido'), 'Ferreyra');
    await usuario.type(within(dialogo).getByLabelText('DNI'), '40111222');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Ya existe un alumno con ese DNI');
    expect(within(dialogo).getByLabelText('Nombre')).toHaveValue('Lucía');
  });
});
