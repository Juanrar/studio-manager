import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Horario } from '@studio/shared';
import { unHorario, unProfesor } from '../../../../test/datos.ts';
import { ADMIN, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

describe('/horarios', () => {
  it('crear un horario del martes manda diaSemana 2 y las horas en HH:MM', async () => {
    conSesion(ADMIN);
    let cuerpoRecibido: unknown;
    servidor.use(
      http.get('/api/horarios', () => HttpResponse.json({ items: [] })),
      http.get('/api/profesores', () => HttpResponse.json({ items: [unProfesor({ id: 1, nombre: 'Erik', apellido: 'Zapata' })] })),
      http.post('/api/horarios', async ({ request }) => {
        cuerpoRecibido = await request.json();
        const horario: Horario = {
          id: 5,
          estilo: 'Hip-Hop',
          nivel: null,
          diaSemana: 2,
          horaInicio: '19:00',
          horaFin: '20:30',
          profesor: { id: 1, nombre: 'Erik', apellido: 'Zapata' },
          activo: true,
        };
        return HttpResponse.json(horario, { status: 201 });
      }),
    );
    const { usuario } = renderizarEn('/horarios');

    await usuario.click(await screen.findByRole('button', { name: 'Nueva clase' }));
    expect(screen.getByRole('link', { name: 'Horarios' })).toHaveAttribute('aria-current', 'page');
    const dialogo = screen.getByRole('dialog', { name: 'Nueva clase' });
    await usuario.type(within(dialogo).getByLabelText('Estilo'), 'Hip-Hop');
    await usuario.selectOptions(within(dialogo).getByLabelText('Día'), 'Martes');
    await usuario.type(within(dialogo).getByLabelText('Empieza'), '19:00');
    await usuario.type(within(dialogo).getByLabelText('Termina'), '20:30');
    await within(dialogo).findByRole('option', { name: 'Erik Zapata' });
    await usuario.selectOptions(within(dialogo).getByLabelText('Profesor titular'), 'Erik Zapata');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(cuerpoRecibido).toMatchObject({
        estilo: 'Hip-Hop',
        diaSemana: 2,
        horaInicio: '19:00',
        horaFin: '20:30',
        profesorId: 1,
      }),
    );
  });

  it('las tablas de cada día usan los mismos anchos de columna para que queden alineadas', async () => {
    conSesion(ADMIN);
    const delLunes: Horario = {
      id: 1,
      estilo: 'HIP HOP',
      nivel: 'intermedio',
      diaSemana: 1,
      horaInicio: '17:00',
      horaFin: '18:00',
      profesor: { id: 1, nombre: 'Erik Nicolas', apellido: 'Zapata' },
      activo: true,
    };
    const delMiercoles: Horario = {
      id: 2,
      estilo: 'Urbano',
      nivel: 'Inicial',
      diaSemana: 3,
      horaInicio: '18:00',
      horaFin: '19:30',
      profesor: { id: 2, nombre: 'Juan Carlos', apellido: 'Lorenzo' },
      activo: true,
    };
    servidor.use(http.get('/api/horarios', () => HttpResponse.json({ items: [delLunes, delMiercoles] })));
    renderizarEn('/horarios');

    await screen.findByText('Juan Carlos Lorenzo');
    const tablas = screen.getAllByRole('table');
    const anchosDe = (tabla: HTMLElement) =>
      [...tabla.querySelectorAll('col')].map((columna) => columna.style.width);

    expect(tablas).toHaveLength(2);
    expect(tablas.map((tabla) => tabla.classList.contains('en-tabla:table-fixed'))).toEqual([true, true]);
    expect(anchosDe(tablas[0]!)).toEqual(['14%', '16%', '14%', '22%', '14%', '20%']);
    expect(anchosDe(tablas[1]!)).toEqual(['14%', '16%', '14%', '22%', '14%', '20%']);
  });

  it('el error de una edición aparece una sola vez y no queda arriba de la tabla después de cancelar', async () => {
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/horarios', () => HttpResponse.json({ items: [unHorario({ id: 1, estilo: 'Salsa' })] })),
      http.get('/api/profesores', () => HttpResponse.json({ items: [unProfesor({ id: 1, nombre: 'Erik', apellido: 'Zapata' })] })),
      http.patch('/api/horarios/1', () =>
        HttpResponse.json({ error: 'La hora de fin tiene que ser posterior a la de inicio' }, { status: 422 }),
      ),
    );
    const { usuario } = renderizarEn('/horarios');

    const fila = await screen.findByRole('row', { name: /Salsa/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar clase' });
    await within(dialogo).findByRole('option', { name: 'Erik Zapata' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await within(dialogo).findByRole('alert');

    expect(screen.getAllByRole('alert').map((aviso) => aviso.textContent)).toEqual([
      'La hora de fin tiene que ser posterior a la de inicio',
    ]);

    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog', { name: 'Editar clase' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('si "Reactivar" falla, el aviso aparece arriba de la tabla', async () => {
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/horarios', () => HttpResponse.json({ items: [unHorario({ id: 1, estilo: 'Salsa', activo: false })] })),
      http.patch('/api/horarios/1', () => HttpResponse.json({ error: 'No existe el horario 1' }, { status: 404 })),
    );
    const { usuario } = renderizarEn('/horarios');
    const fila = await screen.findByRole('row', { name: /Salsa/ });

    await usuario.click(within(fila).getByRole('button', { name: 'Reactivar' }));

    const aviso = await screen.findByRole('alert');
    expect(screen.getAllByRole('alert').map((cada) => cada.textContent)).toEqual(['No existe el horario 1']);
    expect(aviso.compareDocumentPosition(screen.getByRole('table'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('un error de "Reactivar" no queda a la vista al dar de baja otra clase', async () => {
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/horarios', () =>
        HttpResponse.json({
          items: [unHorario({ id: 1, estilo: 'Salsa', activo: false }), unHorario({ id: 2, estilo: 'Tango' })],
        }),
      ),
      http.patch('/api/horarios/1', () => HttpResponse.json({ error: 'No existe el horario 1' }, { status: 404 })),
    );
    const { usuario } = renderizarEn('/horarios');
    await usuario.click(await screen.findByRole('button', { name: 'Reactivar' }));
    await screen.findByText('No existe el horario 1');

    await usuario.click(screen.getByRole('button', { name: 'Dar de baja' }));

    await screen.findByRole('dialog', { name: 'Dar de baja la clase' });
    expect(screen.queryByText('No existe el horario 1')).toBeNull();
  });

  it('al abrir "Editar" antes de que lleguen los profesores, muestra al titular cuando llegan y Guardar lo conserva', async () => {
    conSesion(ADMIN);
    let soltarProfesores = () => {};
    const profesoresListos = new Promise<void>((resolver) => {
      soltarProfesores = resolver;
    });
    const cuerpos: unknown[] = [];
    servidor.use(
      http.get('/api/horarios', () => HttpResponse.json({ items: [unHorario({ id: 1, estilo: 'Salsa' })] })),
      http.get('/api/profesores', async () => {
        await profesoresListos;
        return HttpResponse.json({
          items: [unProfesor({ id: 2, nombre: 'Ana', apellido: 'Ruiz' }), unProfesor({ id: 1, nombre: 'Erik', apellido: 'Zapata' })],
        });
      }),
      http.patch('/api/horarios/1', async ({ request }) => {
        cuerpos.push(await request.json());
        return HttpResponse.json(unHorario({ id: 1, estilo: 'Salsa' }));
      }),
    );
    const { usuario } = renderizarEn('/horarios');
    const fila = await screen.findByRole('row', { name: /Salsa/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar clase' });

    soltarProfesores();
    await within(dialogo).findByRole('option', { name: 'Erik Zapata' });

    expect(within(dialogo).getByLabelText('Profesor titular')).toHaveDisplayValue('Erik Zapata');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar clase' })).toBeNull());
    expect(cuerpos).toEqual([{ estilo: 'Salsa', nivel: null, diaSemana: 1, horaInicio: '18:00', horaFin: '19:30', profesorId: 1 }]);
  });
});

describe('/horarios, diálogos', () => {
  function horariosDelEstudio(profesores = [unProfesor({ id: 1, nombre: 'Erik', apellido: 'Zapata' })]) {
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/horarios', () => HttpResponse.json({ items: [unHorario({ id: 1, estilo: 'Salsa' })] })),
      http.get('/api/profesores', () => HttpResponse.json({ items: profesores })),
    );
    return renderizarEn('/horarios');
  }

  function retenerRespuesta() {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    return { respuesta, responder };
  }

  it('mientras guarda una edición, el diálogo no se cierra con "Cancelar" ni con el fondo', async () => {
    const { respuesta, responder } = retenerRespuesta();
    servidor.use(
      http.patch('/api/horarios/1', async () => {
        await respuesta;
        return HttpResponse.json(unHorario({ id: 1, estilo: 'Salsa' }));
      }),
    );
    const { usuario } = horariosDelEstudio();
    const fila = await screen.findByRole('row', { name: /Salsa/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar clase' });
    await within(dialogo).findByRole('option', { name: 'Erik Zapata' });

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.click(dialogo.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Editar clase' })).toBe(dialogo);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar clase' })).toBeNull());
  });

  it('mientras guarda un alta, el diálogo no se cierra con "Cancelar" ni con el fondo', async () => {
    const { respuesta, responder } = retenerRespuesta();
    servidor.use(
      http.post('/api/horarios', async () => {
        await respuesta;
        return HttpResponse.json(unHorario({ id: 5, estilo: 'Hip-Hop' }), { status: 201 });
      }),
    );
    const { usuario } = horariosDelEstudio();
    await usuario.click(await screen.findByRole('button', { name: 'Nueva clase' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nueva clase' });
    await usuario.type(within(dialogo).getByLabelText('Estilo'), 'Hip-Hop');
    await usuario.type(within(dialogo).getByLabelText('Empieza'), '19:00');
    await usuario.type(within(dialogo).getByLabelText('Termina'), '20:30');
    await within(dialogo).findByRole('option', { name: 'Erik Zapata' });
    await usuario.selectOptions(within(dialogo).getByLabelText('Profesor titular'), 'Erik Zapata');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.click(dialogo.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Nueva clase' })).toBe(dialogo);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nueva clase' })).toBeNull());
  });

  it('"Nueva clase" muestra "Elegí un profesor" en la primera apertura y en la segunda', async () => {
    const { usuario } = horariosDelEstudio();

    await usuario.click(await screen.findByRole('button', { name: 'Nueva clase' }));
    const primero = screen.getByRole('dialog', { name: 'Nueva clase' });
    await within(primero).findByRole('option', { name: 'Erik Zapata' });

    expect(within(primero).getByLabelText('Profesor titular')).toHaveDisplayValue('Elegí un profesor');

    await usuario.click(within(primero).getByRole('button', { name: 'Cancelar' }));
    await usuario.click(screen.getByRole('button', { name: 'Nueva clase' }));
    const segundo = screen.getByRole('dialog', { name: 'Nueva clase' });
    await within(segundo).findByRole('option', { name: 'Erik Zapata' });

    expect(within(segundo).getByLabelText('Profesor titular')).toHaveDisplayValue('Elegí un profesor');
  });

  it('"Nueva clase" sin profesor no llama a la API y pide elegir uno', async () => {
    const { usuario } = horariosDelEstudio();
    await usuario.click(await screen.findByRole('button', { name: 'Nueva clase' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nueva clase' });
    await usuario.type(within(dialogo).getByLabelText('Estilo'), 'Hip-Hop');
    await usuario.type(within(dialogo).getByLabelText('Empieza'), '19:00');
    await usuario.type(within(dialogo).getByLabelText('Termina'), '20:30');
    await within(dialogo).findByRole('option', { name: 'Erik Zapata' });

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    expect(await within(dialogo).findByText('Expected number, received nan')).toBeInTheDocument();
  });

  it('al editar un horario cuyo titular está dado de baja, lo muestra como dado de baja y Guardar lo conserva', async () => {
    const cuerpos: unknown[] = [];
    servidor.use(
      http.patch('/api/horarios/1', async ({ request }) => {
        cuerpos.push(await request.json());
        return HttpResponse.json(unHorario({ id: 1, estilo: 'Salsa' }));
      }),
    );
    const { usuario } = horariosDelEstudio([unProfesor({ id: 2, nombre: 'Ana', apellido: 'Ruiz' })]);
    const fila = await screen.findByRole('row', { name: /Salsa/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar clase' });
    await within(dialogo).findByRole('option', { name: 'Ana Ruiz' });

    const selector = within(dialogo).getByLabelText('Profesor titular');
    expect(within(selector).getAllByRole('option').map((opcion) => opcion.textContent)).toEqual([
      'Elegí un profesor',
      'Erik Zapata (dado de baja)',
      'Ana Ruiz',
    ]);
    expect(selector).toHaveDisplayValue('Erik Zapata (dado de baja)');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar clase' })).toBeNull());
    expect(cuerpos).toEqual([{ estilo: 'Salsa', nivel: null, diaSemana: 1, horaInicio: '18:00', horaFin: '19:30', profesorId: 1 }]);
  });

  it('si se abre otra clase con un guardado en curso, muestra sus datos y la respuesta de la primera no la cierra', async () => {
    conSesion(ADMIN);
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const horarios = [unHorario({ id: 1, estilo: 'Salsa' }), unHorario({ id: 2, estilo: 'Tango' })];
    servidor.use(
      http.get('/api/horarios', () => HttpResponse.json({ items: horarios })),
      http.get('/api/profesores', () => HttpResponse.json({ items: [unProfesor({ id: 1, nombre: 'Erik', apellido: 'Zapata' })] })),
      http.patch('/api/horarios/1', async () => {
        await respuesta;
        horarios[0] = unHorario({ id: 1, estilo: 'Salsa caleña' });
        return HttpResponse.json(horarios[0]);
      }),
    );
    const { usuario } = renderizarEn('/horarios');
    const fila = await screen.findByRole('row', { name: /Salsa/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }));
    await within(screen.getByRole('dialog')).findByRole('option', { name: 'Erik Zapata' });
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));

    await usuario.click(within(screen.getByRole('row', { name: /Tango/ })).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar clase' });
    expect(within(dialogo).getByLabelText('Estilo')).toHaveValue('Tango');

    responder();

    await screen.findByRole('row', { name: /Salsa caleña/ });
    expect(screen.getByRole('dialog', { name: 'Editar clase' })).toBe(dialogo);
  });
});

describe('/horarios, baja de una clase', () => {
  const SALSA = unHorario({ id: 1, estilo: 'Salsa', horaInicio: '19:00', horaFin: '20:30', profesor: { id: 3, nombre: 'Bruno', apellido: 'Sosa' } });

  function conHorarios(iniciales: Horario[]) {
    conSesion(ADMIN);
    let horarios = iniciales;
    const pedidos: unknown[] = [];
    servidor.use(
      http.get('/api/horarios', () => HttpResponse.json({ items: horarios.filter((horario) => horario.activo) })),
      http.patch('/api/horarios/:id', async ({ request, params }) => {
        const cuerpo = (await request.json()) as { activo: boolean };
        pedidos.push([`/api/horarios/${String(params['id'])}`, cuerpo]);
        horarios = horarios.map((horario) => (horario.id === Number(params['id']) ? { ...horario, ...cuerpo } : horario));
        return HttpResponse.json(horarios.find((horario) => horario.id === Number(params['id'])));
      }),
    );
    return { ...renderizarEn('/horarios'), pedidos };
  }

  const botonDeBaja = async () =>
    within(await screen.findByRole('row', { name: /Salsa/ })).getByRole('button', { name: 'Dar de baja' });
  const elDialogo = () => screen.getByRole('dialog', { name: 'Dar de baja la clase' });

  it('"Dar de baja" dice qué clase es y qué pasa, y "Cancelar" no manda nada y devuelve el foco', async () => {
    const { usuario, pedidos } = conHorarios([SALSA]);
    const boton = await botonDeBaja();

    await usuario.click(boton);

    expect([...elDialogo().querySelectorAll('p')].map((parrafo) => parrafo.textContent)).toEqual([
      'Salsa de los lunes de 19:00 a 20:30, con Bruno Sosa. Se borran sus clases desde hoy en adelante. Las que ya se dieron no cambian.',
    ]);
    expect(within(elDialogo()).getAllByRole('button').map((cada) => cada.textContent)).toEqual(['Cancelar', 'Dar de baja']);
    expect(pedidos).toEqual([]);

    await usuario.click(within(elDialogo()).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(boton).toHaveFocus();
    expect(pedidos).toEqual([]);
  });

  it('confirmar manda activo: false, cierra el diálogo y saca la clase de la lista', async () => {
    const { usuario, pedidos } = conHorarios([SALSA]);
    await usuario.click(await botonDeBaja());

    await usuario.click(within(elDialogo()).getByRole('button', { name: 'Dar de baja' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('Todavía no hay clases en el horario.')).toBeInTheDocument();
    expect(pedidos).toEqual([['/api/horarios/1', { activo: false }]]);
  });

  it.each([
    [6, 'sábados'],
    [7, 'domingos'],
  ])('el día %i se nombra en plural', async (diaSemana, plural) => {
    const { usuario } = conHorarios([{ ...SALSA, diaSemana }]);

    await usuario.click(await botonDeBaja());

    expect(elDialogo().querySelector('p')?.textContent).toBe(
      `Salsa de los ${plural} de 19:00 a 20:30, con Bruno Sosa. Se borran sus clases desde hoy en adelante. Las que ya se dieron no cambian.`,
    );
  });

  it('mientras guarda no se cierra, y si la API la rechaza muestra el error y sigue abierto', async () => {
    const { usuario } = conHorarios([SALSA]);
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const rechazo = 'El horario de Salsa tiene alumnos anotados el 2027-01-04. Quitalos antes de darlo de baja';
    servidor.use(
      http.patch('/api/horarios/1', async () => {
        await respuesta;
        return HttpResponse.json({ error: rechazo }, { status: 422 });
      }),
    );
    await usuario.click(await botonDeBaja());
    const dialogo = elDialogo();

    await usuario.click(within(dialogo).getByRole('button', { name: 'Dar de baja' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    expect(within(dialogo).getByRole('button', { name: 'Dar de baja' })).toBeDisabled();
    await usuario.click(dialogo.parentElement!);
    expect(elDialogo()).toBe(dialogo);

    responder();

    await within(dialogo).findByRole('alert');
    expect(screen.getAllByRole('alert').map((aviso) => aviso.textContent)).toEqual([rechazo]);
    expect(elDialogo()).toBe(dialogo);

    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('"Reactivar" sigue siendo un clic', async () => {
    conSesion(ADMIN);
    const cuerpos: unknown[] = [];
    servidor.use(
      http.get('/api/horarios', () => HttpResponse.json({ items: [{ ...SALSA, activo: false }] })),
      http.patch('/api/horarios/1', async ({ request }) => {
        cuerpos.push(await request.json());
        return HttpResponse.json(SALSA);
      }),
    );
    const { usuario } = renderizarEn('/horarios');
    const fila = await screen.findByRole('row', { name: /Salsa/ });

    await usuario.click(within(fila).getByRole('button', { name: 'Reactivar' }));

    await waitFor(() => expect(cuerpos).toEqual([{ activo: true }]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
