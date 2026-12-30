import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActualizarHorarioInput, Horario, CrearHorarioInput, PorcentajeProfesor } from '@studio/shared';
import { unHorario, unProfesor } from '../../../../test/datos.ts';
import { ADMIN, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

type Pedido = [metodo: string, ruta: string, cuerpo: unknown];

function fichaDeErik(clasesIniciales: Horario[], { altaDemorada }: { altaDemorada?: Promise<void> } = {}) {
  conSesion(ADMIN);
  let horarios = clasesIniciales;
  const pedidos: Pedido[] = [];
  const consultasDeHorarios: string[] = [];
  servidor.use(
    http.get('/api/profesores/1', () =>
      HttpResponse.json(unProfesor({ id: 1, nombre: 'Erik', apellido: 'Zapata', porcentajeVigenteBp: 5000 })),
    ),
    http.get('/api/horarios', ({ request }) => {
      const url = new URL(request.url);
      consultasDeHorarios.push(url.search);
      if (url.searchParams.get('profesorId') !== '1') {
        return HttpResponse.json({ error: `Faltó filtrar por el profesor: ${url.search}` }, { status: 400 });
      }
      const incluirInactivos = url.searchParams.get('incluirInactivos') === 'true';
      return HttpResponse.json({ items: horarios.filter((horario) => incluirInactivos || horario.activo) });
    }),
    http.post('/api/horarios', async ({ request }) => {
      const cuerpo = (await request.json()) as CrearHorarioInput;
      pedidos.push(['POST', '/api/horarios', cuerpo]);
      await altaDemorada;
      const nueva = unHorario({
        id: 50,
        estilo: cuerpo.estilo,
        nivel: cuerpo.nivel ?? null,
        diaSemana: cuerpo.diaSemana,
        horaInicio: cuerpo.horaInicio,
        horaFin: cuerpo.horaFin,
      });
      horarios = [...horarios, nueva];
      return HttpResponse.json(nueva, { status: 201 });
    }),
    http.patch('/api/horarios/:id', async ({ request, params }) => {
      const cuerpo = (await request.json()) as ActualizarHorarioInput;
      pedidos.push(['PATCH', `/api/horarios/${String(params.id)}`, cuerpo]);
      horarios = horarios.map((horario) => (horario.id === Number(params.id) ? { ...horario, ...cuerpo } as Horario : horario));
      return HttpResponse.json(horarios.find((horario) => horario.id === Number(params.id)));
    }),
  );
  return { ...renderizarEn('/profesores/1'), pedidos, consultasDeHorarios };
}

function piezasDe(fila: HTMLElement): string[] {
  return [...fila.querySelectorAll('*')]
    .filter((nodo) => nodo.children.length === 0 && nodo.closest('[aria-hidden="true"]') === null)
    .map((nodo) => nodo.textContent ?? '')
    .filter((texto) => texto !== '');
}

const elDia = (nombre: string) => screen.getByRole('region', { name: nombre });
const filasDe = (nombre: string) => within(elDia(nombre)).queryAllByRole('listitem');
const clasesDe = (nombre: string) => filasDe(nombre).map(piezasDe);

function semana() {
  return within(screen.getByRole('tabpanel'))
    .getAllByRole('region')
    .map((dia) => {
      const filas = within(dia).queryAllByRole('listitem');
      return [
        within(dia).getByRole('heading').textContent,
        filas.length > 0 ? filas.map(piezasDe) : within(dia).getByText('Sin clases').textContent,
      ];
    });
}

const SALSA_DEL_LUNES = unHorario({ id: 1, estilo: 'Salsa', nivel: null, diaSemana: 1, horaInicio: '18:00', horaFin: '19:30' });
const BACHATA_DEL_LUNES = unHorario({
  id: 2,
  estilo: 'Bachata',
  nivel: 'Inicial',
  diaSemana: 1,
  horaInicio: '19:30',
  horaFin: '21:00',
});

function fijarHoy() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-03-10T15:00:00Z'));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('/profesores/:id', () => {
  it('muestra las siete filas de la semana con las clases del profesor en su día y los días vacíos', async () => {
    const { consultasDeHorarios } = fichaDeErik([
      SALSA_DEL_LUNES,
      BACHATA_DEL_LUNES,
      unHorario({ id: 3, estilo: 'Tango', nivel: 'Avanzado', diaSemana: 3, horaInicio: '20:00', horaFin: '21:00' }),
      unHorario({ id: 4, estilo: 'Hip-Hop', nivel: 'Niños', diaSemana: 6, horaInicio: '10:15', horaFin: '11:00' }),
    ]);

    await screen.findByRole('region', { name: 'Lunes' });

    expect(semana()).toEqual([
      [
        'Lunes',
        [
          ['18:00 – 19:30', '1 h 30 min', 'Salsa', '—'],
          ['19:30 – 21:00', '1 h 30 min', 'Bachata', 'Inicial'],
        ],
      ],
      ['Martes', 'Sin clases'],
      ['Miércoles', [['20:00 – 21:00', '1 h', 'Tango', 'Avanzado']]],
      ['Jueves', 'Sin clases'],
      ['Viernes', 'Sin clases'],
      ['Sábado', [['10:15 – 11:00', '45 min', 'Hip-Hop', 'Niños']]],
      ['Domingo', 'Sin clases'],
    ]);
    expect(screen.getByRole('heading', { level: 1, name: 'Erik Zapata' }).textContent).toBe('Erik Zapata');
    expect(screen.getAllByRole('heading', { name: 'Erik Zapata' })).toHaveLength(1);
    expect([...screen.getByText('Activo').parentElement!.children].map((insignia) => insignia.textContent)).toEqual([
      'Activo',
      '50% por alumno',
      '4 clases por semana',
    ]);
    expect(consultasDeHorarios).toEqual(['?profesorId=1']);
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Horario');
  });

  it('editar una fila manda PATCH con solo las horas, el estilo y el nivel, y la fila vuelve a lectura', async () => {
    const { usuario, pedidos } = fichaDeErik([SALSA_DEL_LUNES, BACHATA_DEL_LUNES]);
    await screen.findByRole('region', { name: 'Lunes' });

    await usuario.click(within(filasDe('Lunes')[0]!).getByRole('button', { name: 'Editar la clase' }));
    const fila = filasDe('Lunes')[0]!;
    expect(within(fila).getByRole('combobox', { name: 'Empieza' })).toHaveValue('18:00');
    expect(within(fila).getByRole('combobox', { name: 'Termina' })).toHaveValue('19:30');
    expect(within(fila).getByRole('textbox', { name: 'Estilo' })).toHaveValue('Salsa');
    expect(within(fila).getByRole('textbox', { name: 'Nivel' })).toHaveValue('');

    await usuario.click(within(fila).getByRole('button', { name: 'Elegir el horario (Empieza)' }));
    await usuario.click(screen.getByRole('option', { name: '18:30' }));
    await usuario.click(within(fila).getByRole('button', { name: 'Elegir el horario (Termina)' }));
    await usuario.click(screen.getByRole('option', { name: '20:00' }));
    await usuario.clear(within(fila).getByRole('textbox', { name: 'Estilo' }));
    await usuario.type(within(fila).getByRole('textbox', { name: 'Estilo' }), 'Salsa caleña');
    await usuario.type(within(fila).getByRole('textbox', { name: 'Nivel' }), 'Intermedio');
    await usuario.click(within(fila).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(clasesDe('Lunes')).toEqual([
        ['18:30 – 20:00', '1 h 30 min', 'Salsa caleña', 'Intermedio'],
        ['19:30 – 21:00', '1 h 30 min', 'Bachata', 'Inicial'],
      ]),
    );
    expect(pedidos).toEqual([
      ['PATCH', '/api/horarios/1', { horaInicio: '18:30', horaFin: '20:00', estilo: 'Salsa caleña', nivel: 'Intermedio' }],
    ]);
  });

  it('el "+" de un día agrega una fila en edición y guardarla manda POST con ese día y el profesor', async () => {
    const { usuario, pedidos } = fichaDeErik([SALSA_DEL_LUNES]);
    await screen.findByRole('region', { name: 'Jueves' });

    await usuario.click(within(elDia('Jueves')).getByRole('button', { name: 'Agregar una clase el jueves' }));
    const fila = filasDe('Jueves')[0]!;
    expect(within(fila).getByRole('combobox', { name: 'Empieza' })).toHaveValue('18:00');
    expect(within(fila).getByRole('combobox', { name: 'Termina' })).toHaveValue('19:30');
    expect(within(fila).getByRole('textbox', { name: 'Estilo' })).toHaveValue('');
    expect(within(fila).getByRole('textbox', { name: 'Nivel' })).toHaveValue('');

    await usuario.type(within(fila).getByRole('textbox', { name: 'Estilo' }), 'Jazz');
    await usuario.type(within(fila).getByRole('textbox', { name: 'Nivel' }), 'Inicial');
    await usuario.click(within(fila).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(clasesDe('Jueves')).toEqual([['18:00 – 19:30', '1 h 30 min', 'Jazz', 'Inicial']]));
    expect(pedidos).toEqual([
      [
        'POST',
        '/api/horarios',
        { estilo: 'Jazz', nivel: 'Inicial', diaSemana: 4, horaInicio: '18:00', horaFin: '19:30', profesorId: 1 },
      ],
    ]);
  });

  it('"Cancelar" en una fila nueva la descarta y no manda nada', async () => {
    const { usuario, pedidos } = fichaDeErik([SALSA_DEL_LUNES]);
    await screen.findByRole('region', { name: 'Jueves' });

    await usuario.click(within(elDia('Jueves')).getByRole('button', { name: 'Agregar una clase el jueves' }));
    await usuario.type(within(filasDe('Jueves')[0]!).getByRole('textbox', { name: 'Estilo' }), 'Jazz');
    await usuario.click(within(filasDe('Jueves')[0]!).getByRole('button', { name: 'Cancelar' }));

    expect(filasDe('Jueves')).toEqual([]);
    expect(within(elDia('Jueves')).getByText('Sin clases')).toBeInTheDocument();
    expect(pedidos).toEqual([]);
  });

  it('el error de la API aparece debajo de la fila y la fila sigue en edición', async () => {
    const { usuario } = fichaDeErik([SALSA_DEL_LUNES]);
    let cuerpoRecibido: unknown;
    servidor.use(
      http.post('/api/horarios', async ({ request }) => {
        cuerpoRecibido = await request.json();
        return HttpResponse.json({ error: 'El profesor Erik Zapata está dado de baja' }, { status: 422 });
      }),
    );
    await screen.findByRole('region', { name: 'Jueves' });

    await usuario.click(within(elDia('Jueves')).getByRole('button', { name: 'Agregar una clase el jueves' }));
    await usuario.type(within(filasDe('Jueves')[0]!).getByRole('textbox', { name: 'Estilo' }), 'Jazz');
    await usuario.click(within(filasDe('Jueves')[0]!).getByRole('button', { name: 'Guardar' }));

    const fila = filasDe('Jueves')[0]!;
    expect(await within(fila).findByRole('alert')).toHaveTextContent('El profesor Erik Zapata está dado de baja');
    expect(within(fila).getByRole('combobox', { name: 'Empieza' })).toHaveValue('18:00');
    expect(within(fila).getByRole('combobox', { name: 'Termina' })).toHaveValue('19:30');
    expect(within(fila).getByRole('textbox', { name: 'Estilo' })).toHaveValue('Jazz');
    expect(filasDe('Jueves')).toHaveLength(1);
    expect(cuerpoRecibido).toEqual({
      estilo: 'Jazz',
      nivel: null,
      diaSemana: 4,
      horaInicio: '18:00',
      horaFin: '19:30',
      profesorId: 1,
    });
  });

  it('una hora de fin anterior a la de inicio muestra el error debajo de la fila y no manda nada', async () => {
    const { usuario, pedidos } = fichaDeErik([SALSA_DEL_LUNES]);
    await screen.findByRole('region', { name: 'Lunes' });

    await usuario.click(within(filasDe('Lunes')[0]!).getByRole('button', { name: 'Editar la clase' }));
    const fila = filasDe('Lunes')[0]!;
    await usuario.click(within(fila).getByRole('button', { name: 'Elegir el horario (Termina)' }));
    await usuario.click(screen.getByRole('option', { name: '17:00' }));
    await usuario.click(within(fila).getByRole('button', { name: 'Guardar' }));

    expect(within(fila).getByRole('alert')).toHaveTextContent('La hora de fin tiene que ser posterior a la de inicio');
    expect(within(fila).getByRole('combobox', { name: 'Termina' })).toHaveValue('17:00');
    expect(pedidos).toEqual([]);
  });

  it('tipear "9:00" a "10" en una fila y guardar con Enter manda las horas completas', async () => {
    const { usuario, pedidos } = fichaDeErik([SALSA_DEL_LUNES]);
    await screen.findByRole('region', { name: 'Lunes' });

    await usuario.click(within(filasDe('Lunes')[0]!).getByRole('button', { name: 'Editar la clase' }));
    const fila = filasDe('Lunes')[0]!;
    await usuario.click(within(fila).getByRole('combobox', { name: 'Empieza' }));
    await usuario.keyboard('9:00');
    await usuario.click(within(fila).getByRole('combobox', { name: 'Termina' }));
    await usuario.keyboard('10{Escape}{Enter}');

    await waitFor(() => expect(clasesDe('Lunes')).toEqual([['09:00 – 10:00', '1 h', 'Salsa', '—']]));
    expect(pedidos).toEqual([
      ['PATCH', '/api/horarios/1', { horaInicio: '09:00', horaFin: '10:00', estilo: 'Salsa', nivel: null }],
    ]);
  });

  it('con "hola" en la hora, la fila sigue en edición con un solo error y no manda nada', async () => {
    const { usuario, pedidos } = fichaDeErik([SALSA_DEL_LUNES]);
    await screen.findByRole('region', { name: 'Lunes' });

    await usuario.click(within(filasDe('Lunes')[0]!).getByRole('button', { name: 'Editar la clase' }));
    const fila = filasDe('Lunes')[0]!;
    await usuario.click(within(fila).getByRole('combobox', { name: 'Termina' }));
    await usuario.keyboard('hola');
    await usuario.click(within(fila).getByRole('button', { name: 'Guardar' }));

    expect(within(fila).getAllByRole('alert').map((aviso) => aviso.textContent)).toEqual(['Escribí la hora como 19:00']);
    expect(within(fila).getByRole('combobox', { name: 'Termina' })).toHaveValue('hola');
    expect(pedidos).toEqual([]);
  });

  it('dar de baja una clase pide confirmar, y "Cancelar" no manda nada y devuelve el foco', async () => {
    const { usuario, pedidos } = fichaDeErik([SALSA_DEL_LUNES]);
    await screen.findByRole('region', { name: 'Lunes' });
    const boton = within(filasDe('Lunes')[0]!).getByRole('button', { name: 'Dar de baja la clase' });

    await usuario.click(boton);

    const dialogo = screen.getByRole('dialog', { name: 'Dar de baja la clase' });
    expect([...dialogo.querySelectorAll('p')].map((parrafo) => parrafo.textContent)).toEqual([
      'Salsa de los lunes de 18:00 a 19:30, con Erik Zapata. Se borran sus clases desde hoy en adelante. Las que ya se dieron no cambian.',
    ]);
    expect(filasDe('Lunes')).toHaveLength(1);
    expect(dialogo.closest('.group')).toBeNull();

    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog', { name: 'Dar de baja la clase' })).toBeNull();
    expect(boton).toHaveFocus();
    expect(pedidos).toEqual([]);
  });

  it('confirmar la baja de una clase manda PATCH con solo activa: false y la clase deja de verse', async () => {
    const { usuario, pedidos } = fichaDeErik([SALSA_DEL_LUNES, BACHATA_DEL_LUNES]);
    await screen.findByRole('region', { name: 'Lunes' });

    await usuario.click(within(filasDe('Lunes')[0]!).getByRole('button', { name: 'Dar de baja la clase' }));
    await usuario.click(
      within(screen.getByRole('dialog', { name: 'Dar de baja la clase' })).getByRole('button', { name: 'Dar de baja' }),
    );

    await waitFor(() => expect(clasesDe('Lunes')).toEqual([['19:30 – 21:00', '1 h 30 min', 'Bachata', 'Inicial']]));
    expect(pedidos).toEqual([['PATCH', '/api/horarios/1', { activo: false }]]);
  });

  it('con la casilla marcada se piden las dadas de baja, que dicen "Dada de baja", y "Reactivar" manda PATCH con solo activa: true', async () => {
    const { usuario, pedidos, consultasDeHorarios } = fichaDeErik([SALSA_DEL_LUNES, { ...BACHATA_DEL_LUNES, activo: false }]);
    await screen.findByRole('region', { name: 'Lunes' });
    expect(clasesDe('Lunes')).toEqual([['18:00 – 19:30', '1 h 30 min', 'Salsa', '—']]);

    await usuario.click(screen.getByRole('switch', { name: 'Mostrar clases dadas de baja' }));

    await waitFor(() =>
      expect(clasesDe('Lunes')).toEqual([
        ['18:00 – 19:30', '1 h 30 min', 'Salsa', '—'],
        ['19:30 – 21:00', '1 h 30 min', 'Bachata', 'Inicial', 'Dada de baja', 'Reactivar'],
      ]),
    );
    expect(consultasDeHorarios).toEqual(['?profesorId=1', '?profesorId=1&incluirInactivos=true']);

    await usuario.click(within(filasDe('Lunes')[1]!).getByRole('button', { name: 'Reactivar' }));

    await waitFor(() =>
      expect(clasesDe('Lunes')).toEqual([
        ['18:00 – 19:30', '1 h 30 min', 'Salsa', '—'],
        ['19:30 – 21:00', '1 h 30 min', 'Bachata', 'Inicial'],
      ]),
    );
    expect(pedidos).toEqual([['PATCH', '/api/horarios/2', { activo: true }]]);
  });

  it('marcar la casilla con una fila en edición no vacía la semana ni pierde lo escrito', async () => {
    const { usuario } = fichaDeErik([SALSA_DEL_LUNES, { ...BACHATA_DEL_LUNES, activo: false }]);
    await screen.findByRole('region', { name: 'Jueves' });
    await usuario.click(within(elDia('Jueves')).getByRole('button', { name: 'Agregar una clase el jueves' }));
    await usuario.type(within(filasDe('Jueves')[0]!).getByRole('textbox', { name: 'Estilo' }), 'Jazz');

    await usuario.click(screen.getByRole('switch', { name: 'Mostrar clases dadas de baja' }));

    await waitFor(() =>
      expect(clasesDe('Lunes')).toEqual([
        ['18:00 – 19:30', '1 h 30 min', 'Salsa', '—'],
        ['19:30 – 21:00', '1 h 30 min', 'Bachata', 'Inicial', 'Dada de baja', 'Reactivar'],
      ]),
    );
    expect(filasDe('Jueves')).toHaveLength(1);
    expect(within(filasDe('Jueves')[0]!).getByRole('textbox', { name: 'Estilo' })).toHaveValue('Jazz');
  });

  it('el "+" del mismo día mientras se guarda conserva la fila, que se cierra al guardar sin mandar la clase dos veces', async () => {
    let responderElAlta!: () => void;
    const { usuario, pedidos } = fichaDeErik([], {
      altaDemorada: new Promise((resolver) => {
        responderElAlta = resolver;
      }),
    });
    await screen.findByRole('region', { name: 'Jueves' });
    const agregarElJueves = () => within(elDia('Jueves')).getByRole('button', { name: 'Agregar una clase el jueves' });

    await usuario.click(agregarElJueves());
    await usuario.type(within(filasDe('Jueves')[0]!).getByRole('textbox', { name: 'Estilo' }), 'Jazz');
    await usuario.click(within(filasDe('Jueves')[0]!).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(pedidos).toHaveLength(1));
    await usuario.click(agregarElJueves());
    expect(within(filasDe('Jueves')[0]!).getByRole('textbox', { name: 'Estilo' })).toHaveValue('Jazz');
    responderElAlta();

    await waitFor(() => expect(clasesDe('Jueves')).toEqual([['18:00 – 19:30', '1 h 30 min', 'Jazz', '—']]));
    expect(pedidos).toEqual([
      [
        'POST',
        '/api/horarios',
        { estilo: 'Jazz', nivel: null, diaSemana: 4, horaInicio: '18:00', horaFin: '19:30', profesorId: 1 },
      ],
    ]);
  });

  it('cargar un porcentaje nuevo desde la pestaña Porcentajes manda puntos básicos y la fecha', async () => {
    fijarHoy();
    let porcentajes: PorcentajeProfesor[] = [{ id: 1, porcentajeBp: 5000, vigenteDesde: '2026-01-01' }];
    let cuerpoRecibido: unknown;
    servidor.use(
      http.get('/api/profesores/1/porcentajes', () => HttpResponse.json({ items: porcentajes })),
      http.post('/api/profesores/1/porcentajes', async ({ request }) => {
        cuerpoRecibido = await request.json();
        const nuevo = { id: 2, porcentajeBp: 6000, vigenteDesde: '2026-04-01' };
        porcentajes = [nuevo, ...porcentajes];
        return HttpResponse.json(nuevo, { status: 201 });
      }),
    );
    const { usuario } = fichaDeErik([]);

    await usuario.click(await screen.findByRole('tab', { name: 'Porcentajes' }));
    const pestana = screen.getByRole('tabpanel');
    await within(pestana).findByText('50% desde el 01/01/2026');
    await usuario.type(within(pestana).getByLabelText('Nuevo porcentaje (%)'), '60');
    await usuario.type(within(pestana).getByLabelText('Vigente desde'), '2026-04-01');
    await usuario.click(within(pestana).getByRole('button', { name: 'Agregar' }));

    await waitFor(() =>
      expect(within(pestana).getAllByRole('listitem').map((porcentaje) => porcentaje.textContent)).toEqual([
        '60% desde el 01/04/2026',
        '50% desde el 01/01/2026',
      ]),
    );
    expect(cuerpoRecibido).toEqual({ porcentajeBp: 6000, vigenteDesde: '2026-04-01' });
  });

  it('el formulario de porcentaje nuevo no acepta una fecha anterior a hoy y no manda nada', async () => {
    fijarHoy();
    const cargas: unknown[] = [];
    servidor.use(
      http.get('/api/profesores/1/porcentajes', () =>
        HttpResponse.json({ items: [{ id: 1, porcentajeBp: 5000, vigenteDesde: '2026-01-01' }] }),
      ),
      http.post('/api/profesores/1/porcentajes', async ({ request }) => {
        cargas.push(await request.json());
        return HttpResponse.json({ id: 2, porcentajeBp: 6000, vigenteDesde: '2026-03-09' }, { status: 201 });
      }),
    );
    const { usuario } = fichaDeErik([]);

    await usuario.click(await screen.findByRole('tab', { name: 'Porcentajes' }));
    const pestana = screen.getByRole('tabpanel');
    await within(pestana).findByText('50% desde el 01/01/2026');
    const vigenteDesde = within(pestana).getByLabelText('Vigente desde');
    await usuario.type(within(pestana).getByLabelText('Nuevo porcentaje (%)'), '60');
    await usuario.type(vigenteDesde, '2026-03-09');
    await usuario.click(within(pestana).getByRole('button', { name: 'Agregar' }));

    expect(await within(pestana).findByText('Elegí hoy o un día posterior')).toBeInTheDocument();
    expect(vigenteDesde).toHaveAttribute('min', '2026-03-10');
    expect(vigenteDesde).toHaveValue('2026-03-09');
    expect(cargas).toEqual([]);
  });

  it('si falla la carga de los porcentajes, la pestaña lo avisa', async () => {
    servidor.use(
      http.get('/api/profesores/1/porcentajes', () => HttpResponse.json({ error: 'No se pudo cargar' }, { status: 500 })),
    );
    const { usuario } = fichaDeErik([]);

    await usuario.click(await screen.findByRole('tab', { name: 'Porcentajes' }));

    expect(await within(screen.getByRole('tabpanel')).findByRole('alert')).toHaveTextContent('No se pudo cargar');
  });

  it('mientras guarda una edición, el diálogo no se cierra con Escape, el fondo ni "Cancelar"', async () => {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const cuerpos: unknown[] = [];
    servidor.use(
      http.patch('/api/profesores/1', async ({ request }) => {
        cuerpos.push(await request.json());
        await respuesta;
        return HttpResponse.json(unProfesor({ id: 1, nombre: 'Erik', apellido: 'Zapata' }));
      }),
    );
    const { usuario } = fichaDeErik([]);
    await usuario.click(await screen.findByRole('tab', { name: 'Datos' }));
    await usuario.click(screen.getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar profesor' });

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.keyboard('{Escape}');
    await usuario.click(dialogo.parentElement!);
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('dialog', { name: 'Editar profesor' })).toBe(dialogo);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar profesor' })).toBeNull());
    expect(cuerpos).toEqual([{ nombre: 'Erik', apellido: 'Zapata', dni: null, email: null, telefono: null, aliasCbu: null }]);
  });
});
