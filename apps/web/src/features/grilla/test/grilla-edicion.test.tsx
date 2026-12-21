import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clase, ClasesDelRango } from '@studio/shared';
import { unaClase, unProfesorEnListado } from '../../../../test/datos.ts';
import { ADMIN, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-03-10T15:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

const HIP_HOP_DEL_JUEVES = unaClase({ id: 50, horarioId: 2, fecha: '2026-03-12' });
const SALSA_CANCELADA = unaClase({
  id: 51,
  horarioId: 3,
  fecha: '2026-03-12',
  estilo: 'Salsa',
  nivel: null,
  horaInicio: '21:00',
  horaFin: '22:00',
  estado: 'cancelada',
  tieneCambios: true,
});
const BALLET_DEL_LUNES = unaClase({ id: 53, horarioId: 4, fecha: '2026-03-09', estilo: 'Ballet', nivel: null, horaInicio: '10:00', horaFin: '11:00' });

const IARU = { id: 2, nombre: 'Iaru', apellido: 'Speroni' };

type Pedido = [string, string, unknown];

function grillaEditable(clases: Clase[] = [HIP_HOP_DEL_JUEVES, SALSA_CANCELADA, BALLET_DEL_LUNES]) {
  conSesion(ADMIN);
  let actuales = [...clases];
  const pedidos: Pedido[] = [];
  servidor.use(
    http.get('/api/clases', ({ request }) => {
      const url = new URL(request.url);
      const desde = url.searchParams.get('desde')!;
      const hasta = url.searchParams.get('hasta')!;
      const respuesta: ClasesDelRango = {
        desde,
        hasta,
        finDelHorizonte: '2026-05-03',
        items: actuales.filter((clase) => clase.fecha >= desde && clase.fecha <= hasta),
      };
      return HttpResponse.json(respuesta);
    }),
    http.get('/api/profesores', () =>
      HttpResponse.json({
        items: [
          unProfesorEnListado({ id: 1, nombre: 'Erik', apellido: 'Zapata' }),
          unProfesorEnListado({ id: 2, nombre: 'Iaru', apellido: 'Speroni' }),
        ],
      }),
    ),
    http.patch('/api/clases/:id', async ({ request, params }) => {
      const cuerpo = (await request.json()) as Partial<Clase>;
      pedidos.push(['PATCH', `/api/clases/${String(params.id)}`, cuerpo]);
      actuales = actuales.map((clase) => (clase.id === Number(params.id) ? { ...clase, ...cuerpo } : clase));
      return HttpResponse.json(actuales.find((clase) => clase.id === Number(params.id)));
    }),
    http.post('/api/clases', async ({ request }) => {
      const cuerpo = (await request.json()) as Record<string, unknown>;
      pedidos.push(['POST', '/api/clases', cuerpo]);
      const creada = unaClase({ ...(cuerpo as Partial<Clase>), id: 60, horarioId: null, profesorTitular: null, tieneCambios: true });
      actuales = [...actuales, creada];
      return HttpResponse.json(creada, { status: 201 });
    }),
    http.patch('/api/horarios/:id', async ({ request, params }) => {
      pedidos.push(['PATCH', `/api/horarios/${String(params.id)}`, await request.json()]);
      return HttpResponse.json({});
    }),
    http.post('/api/horarios', async ({ request }) => {
      pedidos.push(['POST', '/api/horarios', await request.json()]);
      return HttpResponse.json({ id: 9 }, { status: 201 });
    }),
  );
  return { ...renderizarEn('/grilla'), pedidos };
}

async function elegirHora(usuario: ReturnType<typeof renderizarEn>['usuario'], campo: 'Empieza' | 'Termina', hora: string) {
  await usuario.click(screen.getByRole('button', { name: `Elegir el horario (${campo})` }));
  await usuario.click(screen.getByRole('option', { name: hora }));
}

async function tipearHora(usuario: ReturnType<typeof renderizarEn>['usuario'], campo: 'Empieza' | 'Termina', hora: string) {
  await usuario.click(screen.getByRole('combobox', { name: campo }));
  await usuario.keyboard(hora);
}

async function aplicarATodas(usuario: ReturnType<typeof renderizarEn>['usuario']) {
  await usuario.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Aplicar a todas las semanas' }));
}

const ALTO_DE_UNA_HORA = 63;
const MIERCOLES = 250;
const JUEVES = 350;
const alturaDe = (hora: number) => (hora - 8) * ALTO_DE_UNA_HORA;

function medirColumnas(dia: HTMLElement) {
  vi.spyOn(dia.parentElement!, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 700, height: 945 } as DOMRect);
}

async function abrirNuevaClaseDelSabado(usuario: ReturnType<typeof renderizarEn>['usuario']) {
  const sabado = await screen.findByRole('group', { name: 'Sábado 14' });
  medirColumnas(sabado);
  const alasDieciocho = { clientX: 550, clientY: alturaDe(18) + 5 };
  await usuario.pointer([
    { keys: '[MouseLeft>]', target: sabado, coords: alasDieciocho },
    { keys: '[/MouseLeft]', target: sabado, coords: alasDieciocho },
  ]);
  return screen.findByRole('dialog', { name: 'Nueva clase' });
}

async function arrastrar(
  usuario: ReturnType<typeof renderizarEn>['usuario'],
  target: Element,
  desde: { clientX: number; clientY: number },
  hasta: { clientX: number; clientY: number },
) {
  await usuario.pointer([
    { keys: '[MouseLeft>]', target, coords: desde },
    { target, coords: hasta },
    { keys: '[/MouseLeft]', target, coords: hasta },
  ]);
}

describe('/grilla: editar una semana', () => {
  it('guardar el editor manda el cambio de esa clase y el aviso ofrece aplicarlo a todas las semanas', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    const editor = await screen.findByRole('dialog', { name: 'Hip-Hop Inicial' });
    await elegirHora(usuario, 'Empieza', '20:00');
    await elegirHora(usuario, 'Termina', '21:30');
    await usuario.click(within(editor).getByRole('button', { name: 'Guardar' }));

    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('Hip-Hop pasa a las 20:00, solo esta semana.');
    await usuario.click(within(aviso).getByRole('button', { name: 'Aplicar a todas las semanas' }));

    await waitFor(() =>
      expect(pedidos).toEqual([
        [
          'PATCH',
          '/api/clases/50',
          { fecha: '2026-03-12', horaInicio: '20:00', horaFin: '21:30', estilo: 'Hip-Hop', nivel: 'Inicial', profesorId: 1 },
        ],
        [
          'PATCH',
          '/api/horarios/2',
          { horaInicio: '20:00', horaFin: '21:30', desde: '2026-03-09' },
        ],
      ]),
    );
  });

  it('aplicar a todas en una clase con suplente manda solo la hora de fin y no deja al suplente de titular', async () => {
    const { usuario, pedidos } = grillaEditable([
      unaClase({ id: 50, horarioId: 2, fecha: '2026-03-12', profesor: IARU, tieneCambios: true }),
    ]);

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await elegirHora(usuario, 'Termina', '21:00');
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));
    await aplicarATodas(usuario);

    await waitFor(() =>
      expect(pedidos).toEqual([
        [
          'PATCH',
          '/api/clases/50',
          { fecha: '2026-03-12', horaInicio: '19:00', horaFin: '21:00', estilo: 'Hip-Hop', nivel: 'Inicial', profesorId: 2 },
        ],
        ['PATCH', '/api/horarios/2', { horaFin: '21:00', desde: '2026-03-09' }],
      ]),
    );
  });

  it('aplicar a todas en una clase con un estilo propio de esa semana manda solo la hora de fin y no renombra el horario', async () => {
    const { usuario, pedidos } = grillaEditable([
      unaClase({ id: 50, horarioId: 2, fecha: '2026-03-12', estilo: 'Dancehall', tieneCambios: true }),
    ]);

    await usuario.click(await screen.findByRole('button', { name: /^Dancehall/ }));
    await elegirHora(usuario, 'Termina', '21:00');
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));
    await aplicarATodas(usuario);

    await waitFor(() =>
      expect(pedidos).toEqual([
        [
          'PATCH',
          '/api/clases/50',
          { fecha: '2026-03-12', horaInicio: '19:00', horaFin: '21:00', estilo: 'Dancehall', nivel: 'Inicial', profesorId: 1 },
        ],
        ['PATCH', '/api/horarios/2', { horaFin: '21:00', desde: '2026-03-09' }],
      ]),
    );
  });

  it('cambiar solo la hora de fin de una clase con el estilo y el día propios de esa semana avisa solo la hora de fin', async () => {
    const { usuario, pedidos } = grillaEditable([
      unaClase({ id: 50, horarioId: 2, fecha: '2026-03-11', estilo: 'Dancehall', tieneCambios: true }),
    ]);

    await usuario.click(await screen.findByRole('button', { name: /^Dancehall/ }));
    await elegirHora(usuario, 'Termina', '21:00');
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Dancehall ahora termina 21:00, solo esta semana.');
    await aplicarATodas(usuario);

    await waitFor(() =>
      expect(pedidos).toEqual([
        [
          'PATCH',
          '/api/clases/50',
          { fecha: '2026-03-11', horaInicio: '19:00', horaFin: '21:00', estilo: 'Dancehall', nivel: 'Inicial', profesorId: 1 },
        ],
        ['PATCH', '/api/horarios/2', { horaFin: '21:00', desde: '2026-03-09' }],
      ]),
    );
  });

  it('cambiar solo el día en el editor avisa el día sin la hora, que no viaja al horario', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await usuario.selectOptions(within(screen.getByRole('dialog')).getByLabelText('Día'), 'Viernes 13');
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Hip-Hop pasa al viernes, solo esta semana.');
    await aplicarATodas(usuario);

    await waitFor(() =>
      expect(pedidos).toEqual([
        [
          'PATCH',
          '/api/clases/50',
          { fecha: '2026-03-13', horaInicio: '19:00', horaFin: '20:30', estilo: 'Hip-Hop', nivel: 'Inicial', profesorId: 1 },
        ],
        ['PATCH', '/api/horarios/2', { diaSemana: 5, desde: '2026-03-09' }],
      ]),
    );
  });

  it('estirar una clase movida solo esa semana y aplicar a todas manda solo la hora de fin y no mueve el horario de día', async () => {
    const { usuario, pedidos } = grillaEditable([unaClase({ id: 50, horarioId: 2, fecha: '2026-03-11', tieneCambios: true })]);
    medirColumnas(await screen.findByRole('group', { name: 'Miércoles 11' }));
    const franja = (await screen.findByRole('button', { name: /^Hip-Hop/ })).querySelector('.cursor-ns-resize')!;

    await arrastrar(usuario, franja, { clientX: MIERCOLES, clientY: alturaDe(20.5) }, { clientX: MIERCOLES, clientY: alturaDe(21) });
    expect(await screen.findByRole('status')).toHaveTextContent('Hip-Hop ahora termina 21:00, solo esta semana.');
    await aplicarATodas(usuario);

    await waitFor(() =>
      expect(pedidos).toEqual([
        ['PATCH', '/api/clases/50', { horaFin: '21:00' }],
        ['PATCH', '/api/horarios/2', { horaFin: '21:00', desde: '2026-03-09' }],
      ]),
    );
  });

  it('"Deshacer" después de estirar vuelve solo la hora de fin', async () => {
    const { usuario, pedidos } = grillaEditable([unaClase({ id: 50, horarioId: 2, fecha: '2026-03-11', tieneCambios: true })]);
    medirColumnas(await screen.findByRole('group', { name: 'Miércoles 11' }));
    const franja = (await screen.findByRole('button', { name: /^Hip-Hop/ })).querySelector('.cursor-ns-resize')!;

    await arrastrar(usuario, franja, { clientX: MIERCOLES, clientY: alturaDe(20.5) }, { clientX: MIERCOLES, clientY: alturaDe(21) });
    await usuario.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Deshacer' }));

    await waitFor(() =>
      expect(pedidos).toEqual([
        ['PATCH', '/api/clases/50', { horaFin: '21:00' }],
        ['PATCH', '/api/clases/50', { horaFin: '20:30' }],
      ]),
    );
  });

  it('arrastrar una clase a otro día y aplicar a todas manda el día y las horas', async () => {
    const { usuario, pedidos } = grillaEditable([
      unaClase({ id: 50, horarioId: 2, fecha: '2026-03-11', profesor: IARU, tieneCambios: true }),
    ]);
    medirColumnas(await screen.findByRole('group', { name: 'Miércoles 11' }));
    const clase = await screen.findByRole('button', { name: /^Hip-Hop/ });

    await arrastrar(usuario, clase, { clientX: MIERCOLES, clientY: alturaDe(19.5) }, { clientX: JUEVES, clientY: alturaDe(20.5) });
    expect(await screen.findByRole('status')).toHaveTextContent('Hip-Hop pasa al jueves 20:00, solo esta semana.');
    await aplicarATodas(usuario);

    await waitFor(() =>
      expect(pedidos).toEqual([
        ['PATCH', '/api/clases/50', { fecha: '2026-03-12', horaInicio: '20:00', horaFin: '21:30' }],
        ['PATCH', '/api/horarios/2', { diaSemana: 4, horaInicio: '20:00', horaFin: '21:30', desde: '2026-03-09' }],
      ]),
    );
  });

  it('arrastrar una clase a otro día con la misma hora y aplicar a todas manda el día y las dos horas', async () => {
    const { usuario, pedidos } = grillaEditable([unaClase({ id: 50, horarioId: 2, fecha: '2026-03-11', tieneCambios: true })]);
    medirColumnas(await screen.findByRole('group', { name: 'Miércoles 11' }));
    const clase = await screen.findByRole('button', { name: /^Hip-Hop/ });

    await arrastrar(usuario, clase, { clientX: MIERCOLES, clientY: alturaDe(19.5) }, { clientX: JUEVES, clientY: alturaDe(19.5) });
    expect(await screen.findByRole('status')).toHaveTextContent('Hip-Hop pasa al jueves 19:00, solo esta semana.');
    await aplicarATodas(usuario);

    await waitFor(() =>
      expect(pedidos).toEqual([
        ['PATCH', '/api/clases/50', { fecha: '2026-03-12', horaInicio: '19:00', horaFin: '20:30' }],
        ['PATCH', '/api/horarios/2', { diaSemana: 4, horaInicio: '19:00', horaFin: '20:30', desde: '2026-03-09' }],
      ]),
    );
  });

  it('guardar el editor sin cambiar nada no ofrece aplicarlo a todas las semanas', async () => {
    const { usuario } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await usuario.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Guardar' }));

    expect(within(await screen.findByRole('status')).getAllByRole('button').map((boton) => boton.textContent)).toEqual(['Deshacer']);
  });

  it('tipear "9:00" a "10:00" guarda la clase de 09:00 a 10:00', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await tipearHora(usuario, 'Empieza', '9:00');
    await tipearHora(usuario, 'Termina', '10:00');
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Hip-Hop pasa a las 09:00, solo esta semana.');
    expect(pedidos).toEqual([
      [
        'PATCH',
        '/api/clases/50',
        { fecha: '2026-03-12', horaInicio: '09:00', horaFin: '10:00', estilo: 'Hip-Hop', nivel: 'Inicial', profesorId: 1 },
      ],
    ]);
  });

  it('tipear "19" a "20" en una clase manda 19:00 y 20:00', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await tipearHora(usuario, 'Empieza', '19');
    await tipearHora(usuario, 'Termina', '20');
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Hip-Hop ahora termina 20:00, solo esta semana.');
    expect(pedidos).toEqual([
      [
        'PATCH',
        '/api/clases/50',
        { fecha: '2026-03-12', horaInicio: '19:00', horaFin: '20:00', estilo: 'Hip-Hop', nivel: 'Inicial', profesorId: 1 },
      ],
    ]);
  });

  it('tipear "19" a "20" en "Nueva clase" manda 19:00 y 20:00', async () => {
    const { usuario, pedidos } = grillaEditable();
    const editor = await abrirNuevaClaseDelSabado(usuario);

    await usuario.type(within(editor).getByRole('textbox', { name: 'Estilo' }), 'Tango');
    await tipearHora(usuario, 'Empieza', '19');
    await tipearHora(usuario, 'Termina', '20');
    await usuario.click(within(editor).getByRole('button', { name: 'Agregar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Tango agregada el sábado 19:00, solo esta semana.');
    expect(pedidos).toEqual([
      ['POST', '/api/clases', { fecha: '2026-03-14', horaInicio: '19:00', horaFin: '20:00', estilo: 'Tango', nivel: null, profesorId: 1 }],
    ]);
  });

  it('con "hola" en la hora, una clase no se guarda ni con el botón ni con Enter: el editor queda abierto con el error', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    const editor = await screen.findByRole('dialog', { name: 'Hip-Hop Inicial' });
    await tipearHora(usuario, 'Termina', 'hola');
    await usuario.click(within(editor).getByRole('button', { name: 'Guardar' }));
    await usuario.click(within(editor).getByRole('combobox', { name: 'Termina' }));
    await usuario.keyboard('{Enter}');

    expect(within(editor).getByRole('alert')).toHaveTextContent('Escribí la hora como 19:00');
    expect(within(editor).getByRole('combobox', { name: 'Termina' })).toHaveValue('hola');
    expect(editor).toBeInTheDocument();
    expect(pedidos).toEqual([]);
  });

  it('con "hola" en la hora, "Nueva clase" no se agrega: el editor queda abierto con el error', async () => {
    const { usuario, pedidos } = grillaEditable();
    const editor = await abrirNuevaClaseDelSabado(usuario);

    await usuario.type(within(editor).getByRole('textbox', { name: 'Estilo' }), 'Tango');
    await tipearHora(usuario, 'Termina', 'hola');
    await usuario.click(within(editor).getByRole('button', { name: 'Agregar' }));

    expect(within(editor).getByRole('alert')).toHaveTextContent('Escribí la hora como 19:00');
    expect(within(editor).getByRole('textbox', { name: 'Estilo' })).toHaveValue('Tango');
    expect(editor).toBeInTheDocument();
    expect(pedidos).toEqual([]);
  });

  it('apretar "Quitar" con una hora mal escrita no muestra el error, que correría el botón antes de soltar el clic', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await tipearHora(usuario, 'Termina', 'hola');
    const quitar = within(screen.getByRole('dialog')).getByRole('button', { name: 'Quitar' });
    await usuario.pointer({ keys: '[MouseLeft>]', target: quitar });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await usuario.pointer({ keys: '[/MouseLeft]', target: quitar });

    expect(await screen.findByRole('status')).toHaveTextContent('Hip-Hop no se dicta esta semana.');
    expect(pedidos).toEqual([['PATCH', '/api/clases/50', { estado: 'cancelada' }]]);
  });

  it('el profesor se busca por nombre: las sugerencias aparecen al tipear, sin tildes ni mayúsculas', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    const editor = await screen.findByRole('dialog', { name: 'Hip-Hop Inicial' });
    const campo = within(editor).getByRole('combobox', { name: 'Profesor' });
    expect(campo).toHaveValue('Erik Zapata');

    await usuario.click(campo);
    expect(screen.queryByRole('listbox', { name: 'Profesor' })).not.toBeInTheDocument();

    await usuario.keyboard('SPERO');
    expect(within(screen.getByRole('listbox', { name: 'Profesor' })).getAllByRole('option').map((opcion) => opcion.textContent)).toEqual(['Iaru Speroni']);

    await usuario.keyboard('{Enter}');
    expect(campo).toHaveValue('Iaru Speroni');
    await usuario.click(within(editor).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(pedidos).toEqual([
        [
          'PATCH',
          '/api/clases/50',
          { fecha: '2026-03-12', horaInicio: '19:00', horaFin: '20:30', estilo: 'Hip-Hop', nivel: 'Inicial', profesorId: 2 },
        ],
      ]),
    );
  });

  it('"Deshacer" vuelve la clase a como estaba', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await elegirHora(usuario, 'Empieza', '20:00');
    await elegirHora(usuario, 'Termina', '21:30');
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));
    await usuario.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Deshacer' }));

    await waitFor(() => expect(pedidos).toHaveLength(2));
    expect(pedidos[1]).toEqual([
      'PATCH',
      '/api/clases/50',
      { fecha: '2026-03-12', horaInicio: '19:00', horaFin: '20:30', estilo: 'Hip-Hop', nivel: 'Inicial', profesorId: 1 },
    ]);
  });

  it('una clase de un día que ya pasó no abre el editor', async () => {
    const { usuario } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Ballet/ }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('una clase cancelada ofrece volver a dictarla', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Salsa.*cancelada$/ }));
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Volver a dictarla' }));

    await waitFor(() => expect(pedidos).toEqual([['PATCH', '/api/clases/51', { estado: 'programada' }]]));
  });

  it('quitar una clase de un horario la cancela esa semana y el aviso ofrece quitarla de todas', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Quitar' }));
    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('Hip-Hop no se dicta esta semana.');
    await usuario.click(within(aviso).getByRole('button', { name: 'Quitar de todas las semanas' }));

    await waitFor(() =>
      expect(pedidos).toEqual([
        ['PATCH', '/api/clases/50', { estado: 'cancelada' }],
        ['PATCH', '/api/horarios/2', { activo: false, desde: '2026-03-09' }],
      ]),
    );
  });

  it('tocar un hueco crea una clase única de una hora, y el aviso ofrece agregarla a todas las semanas', async () => {
    const { usuario, pedidos } = grillaEditable();
    const sabado = await screen.findByRole('group', { name: 'Sábado 14' });
    medirColumnas(sabado);

    await usuario.pointer([
      { keys: '[MouseLeft>]', target: sabado, coords: { clientX: 550, clientY: 600 * 1.05 + 5 } },
      { keys: '[/MouseLeft]', target: sabado, coords: { clientX: 550, clientY: 600 * 1.05 + 5 } },
    ]);
    const editor = await screen.findByRole('dialog', { name: 'Nueva clase' });
    expect(within(editor).getByRole('combobox', { name: 'Empieza' })).toHaveValue('18:00');
    expect(within(editor).getByRole('combobox', { name: 'Termina' })).toHaveValue('19:00');
    await usuario.type(within(editor).getByRole('textbox', { name: 'Estilo' }), 'Tango');
    await usuario.type(within(editor).getByRole('textbox', { name: 'Nivel' }), 'Workshop');
    await usuario.click(within(editor).getByRole('button', { name: 'Agregar' }));
    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('Tango agregada el sábado 18:00, solo esta semana.');
    await usuario.click(within(aviso).getByRole('button', { name: 'Agregar a todas las semanas' }));

    await waitFor(() =>
      expect(pedidos).toEqual([
        [
          'POST',
          '/api/clases',
          { fecha: '2026-03-14', horaInicio: '18:00', horaFin: '19:00', estilo: 'Tango', nivel: 'Workshop', profesorId: 1 },
        ],
        [
          'POST',
          '/api/horarios',
          {
            estilo: 'Tango',
            nivel: 'Workshop',
            diaSemana: 6,
            horaInicio: '18:00',
            horaFin: '19:00',
            profesorId: 1,
            desde: '2026-03-09',
            claseId: 60,
          },
        ],
      ]),
    );
  });

  it('si la API rechaza el cambio, el aviso muestra el motivo', async () => {
    const { usuario } = grillaEditable();
    servidor.use(
      http.patch('/api/clases/:id', () =>
        HttpResponse.json(
          { error: 'La clase del 2026-03-12 tiene alumnos anotados con un pack que vence antes del 2026-03-13' },
          { status: 422 },
        ),
      ),
    );

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await usuario.selectOptions(within(screen.getByRole('dialog')).getByLabelText('Día'), 'Viernes 13');
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La clase del 2026-03-12 tiene alumnos anotados con un pack que vence antes del 2026-03-13',
    );
  });
});
