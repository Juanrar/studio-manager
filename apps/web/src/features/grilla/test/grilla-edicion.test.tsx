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
  vi.restoreAllMocks();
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

const ERIK = { id: 1, nombre: 'Erik', apellido: 'Zapata' };
const IARU = { id: 2, nombre: 'Iaru', apellido: 'Speroni' };

type Pedido = [string, string, unknown];

function grillaEditable(clases: Clase[] = [HIP_HOP_DEL_JUEVES, SALSA_CANCELADA, BALLET_DEL_LUNES], ruta = '/grilla') {
  conSesion(ADMIN);
  let actuales = [...clases];
  const pedidos: Pedido[] = [];
  const retenidos = new Map<string, Promise<string | undefined>[]>();
  const retener = (pedido: string) => {
    let responder!: (error?: string) => void;
    const respuesta = new Promise<string | undefined>((resolver) => (responder = resolver));
    retenidos.set(pedido, [...(retenidos.get(pedido) ?? []), respuesta]);
    return responder;
  };
  const errorDe = async (pedido: string) => {
    const error = await retenidos.get(pedido)?.shift();
    return error === undefined ? null : HttpResponse.json({ error }, { status: 422 });
  };
  const agregarEnElServidor = (clase: Clase) => (actuales = [...actuales, clase]);
  const cambiarEnElServidor = (id: number, datos: Partial<Clase>) =>
    (actuales = actuales.map((clase) => (clase.id === id ? { ...clase, ...datos } : clase)));
  servidor.use(
    http.get('/api/clases', async ({ request }) => {
      const url = new URL(request.url);
      const desde = url.searchParams.get('desde')!;
      const hasta = url.searchParams.get('hasta')!;
      const respuesta: ClasesDelRango = {
        desde,
        hasta,
        finDelHorizonte: '2026-05-03',
        items: actuales.filter((clase) => clase.fecha >= desde && clase.fecha <= hasta),
      };
      await errorDe('GET /api/clases');
      return HttpResponse.json(respuesta);
    }),
    http.get('/api/profesores', () =>
      HttpResponse.json({
        items: [
          unProfesorEnListado(ERIK),
          unProfesorEnListado(IARU),
        ],
      }),
    ),
    http.patch('/api/clases/:id', async ({ request, params }) => {
      const cuerpo = (await request.json()) as Partial<Clase> & { profesorId?: number };
      pedidos.push(['PATCH', `/api/clases/${String(params.id)}`, cuerpo]);
      const error = await errorDe(`PATCH /api/clases/${String(params.id)}`);
      if (error) return error;
      const { profesorId, ...datos } = cuerpo;
      const profesor = [ERIK, IARU].find(({ id }) => id === profesorId);
      cambiarEnElServidor(Number(params.id), { ...datos, ...(profesor && { profesor }) });
      return HttpResponse.json(actuales.find((clase) => clase.id === Number(params.id)));
    }),
    http.post('/api/clases', async ({ request }) => {
      const cuerpo = (await request.json()) as Record<string, unknown>;
      pedidos.push(['POST', '/api/clases', cuerpo]);
      const error = await errorDe('POST /api/clases');
      if (error) return error;
      const creada = unaClase({ ...(cuerpo as Partial<Clase>), id: 60, horarioId: null, profesorTitular: null, tieneCambios: true });
      actuales = [...actuales, creada];
      return HttpResponse.json(creada, { status: 201 });
    }),
    http.delete('/api/clases/:id', async ({ params }) => {
      pedidos.push(['DELETE', `/api/clases/${String(params.id)}`, null]);
      const error = await errorDe(`DELETE /api/clases/${String(params.id)}`);
      if (error) return error;
      actuales = actuales.filter((clase) => clase.id !== Number(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.patch('/api/horarios/:id', async ({ request, params }) => {
      pedidos.push(['PATCH', `/api/horarios/${String(params.id)}`, await request.json()]);
      const error = await errorDe(`PATCH /api/horarios/${String(params.id)}`);
      return error ?? HttpResponse.json({});
    }),
    http.post('/api/horarios', async ({ request }) => {
      pedidos.push(['POST', '/api/horarios', await request.json()]);
      const error = await errorDe('POST /api/horarios');
      return error ?? HttpResponse.json({ id: 9 }, { status: 201 });
    }),
  );
  return { ...renderizarEn(ruta), pedidos, retener, agregarEnElServidor, cambiarEnElServidor };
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
          { horaInicio: '20:00', horaFin: '21:30' },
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
          { horaFin: '21:00' },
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
          { horaFin: '21:00' },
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
          { horaFin: '21:00' },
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
          { fecha: '2026-03-13' },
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

  it('guardar el editor sin cambiar nada lo cierra sin mandar ningún pedido ni mostrar un aviso', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    await usuario.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Guardar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(pedidos).toEqual([]);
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
        { horaInicio: '09:00', horaFin: '10:00' },
      ],
    ]);
  });

  it('tipear "19" a "20" en una clase que ya empieza a las 19:00 manda solo la hora de fin, 20:00', async () => {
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
        { horaFin: '20:00' },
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

  it.each([
    ['anterior a la de inicio', '18:00'],
    ['igual a la de inicio', '19:00'],
  ])('con la hora de fin %s, la clase no se guarda y el editor queda abierto con el aviso', async (_caso, horaFin) => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    const editor = await screen.findByRole('dialog', { name: 'Hip-Hop Inicial' });
    expect(within(editor).getByRole('combobox', { name: 'Empieza' })).toHaveValue('19:00');
    await tipearHora(usuario, 'Termina', horaFin);
    await usuario.click(within(editor).getByRole('button', { name: 'Guardar' }));

    expect(within(editor).getByRole('alert')).toHaveTextContent('La hora de fin tiene que ser posterior a la de inicio');
    expect(within(editor).getByRole('combobox', { name: 'Termina' })).toHaveValue(horaFin);
    expect(editor).toBeInTheDocument();
    expect(pedidos).toEqual([]);
  });

  it('Escape con la lista de horas abierta cierra solo la lista; con la lista cerrada, cierra el editor', async () => {
    const { usuario, pedidos } = grillaEditable();

    await usuario.click(await screen.findByRole('button', { name: /^Hip-Hop/ }));
    const editor = await screen.findByRole('dialog', { name: 'Hip-Hop Inicial' });
    await usuario.clear(within(editor).getByRole('textbox', { name: 'Estilo' }));
    await usuario.type(within(editor).getByRole('textbox', { name: 'Estilo' }), 'Dancehall');
    await usuario.click(within(editor).getByRole('button', { name: 'Elegir el horario (Termina)' }));
    expect(screen.getByRole('listbox', { name: 'Horarios' })).toBeInTheDocument();
    await usuario.keyboard('{Escape}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(editor).toBeInTheDocument();
    expect(within(editor).getByRole('textbox', { name: 'Estilo' })).toHaveValue('Dancehall');
    expect(within(editor).getByRole('combobox', { name: 'Termina' })).toHaveFocus();

    await usuario.keyboard('{Escape}');

    expect(editor).not.toBeInTheDocument();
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
          { profesorId: 2 },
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
      { horaInicio: '19:00', horaFin: '20:30' },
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

const VIERNES = 450;
const SABADO = 550;
const SALSA = unaClase({ id: 51, horarioId: 3, fecha: '2026-03-12', estilo: 'Salsa', nivel: null, horaInicio: '19:00', horaFin: '20:00' });
const JAZZ = unaClase({ id: 52, horarioId: 4, fecha: '2026-03-12', estilo: 'Jazz', nivel: null, horaInicio: '17:00', horaFin: '18:00' });
const ZUMBA_UNICA = unaClase({ id: 54, horarioId: null, fecha: '2026-03-14', estilo: 'Zumba', nivel: null, horaInicio: '10:00', horaFin: '11:00', profesorTitular: null });
const TANGO = unaClase({ id: 55, horarioId: 5, fecha: '2026-03-14', estilo: 'Tango', nivel: null, horaInicio: '12:00', horaFin: '13:00' });

const botonDe = (estilo: string) => screen.getByRole('button', { name: new RegExp(`^${estilo},`) });
const diaDe = (estilo: string) => botonDe(estilo).closest('[role="group"]')!.getAttribute('aria-label');
const avisoDe = (texto: string) => screen.findByText(texto).then((elemento) => elemento.parentElement!);

async function moverDeDia(usuario: ReturnType<typeof renderizarEn>['usuario'], estilo: string, desde: number, hasta: number) {
  await screen.findByRole('button', { name: new RegExp(`^${estilo},`) });
  medirColumnas(screen.getByRole('group', { name: 'Jueves 12' }));
  await arrastrar(usuario, botonDe(estilo), { clientX: desde, clientY: alturaDe(15) }, { clientX: hasta, clientY: alturaDe(15) });
}

describe('/grilla: dos cambios seguidos', () => {
  it('si la API rechaza el primero, muestra su error, deshace solo esa clase y deja el segundo en su lugar mientras recarga', async () => {
    const { usuario, pedidos, retener } = grillaEditable([SALSA, JAZZ]);
    const responderSalsa = retener('PATCH /api/clases/51');
    const responderJazz = retener('PATCH /api/clases/52');

    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await moverDeDia(usuario, 'Jazz', JUEVES, VIERNES);
    await waitFor(() => expect(pedidos).toHaveLength(2));
    const recargar = [retener('GET /api/clases'), retener('GET /api/clases')];
    responderSalsa('No se puede mover');

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede mover');
    expect([diaDe('Salsa'), diaDe('Jazz')]).toEqual(['Jueves 12', 'Viernes 13']);

    responderJazz();
    expect(await screen.findByRole('status')).toHaveTextContent('Jazz pasa al viernes 17:00, solo esta semana.');
    expect(screen.getByRole('alert')).toHaveTextContent('No se puede mover');
    expect([diaDe('Salsa'), diaDe('Jazz')]).toEqual(['Jueves 12', 'Viernes 13']);
    recargar.forEach((responder) => responder());
  });

  it('con los dos bien, la recarga del segundo no devuelve el primero a su lugar viejo antes de que responda su pedido', async () => {
    const { usuario, pedidos, retener, agregarEnElServidor } = grillaEditable([SALSA, JAZZ]);
    const responderSalsa = retener('PATCH /api/clases/51');

    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    agregarEnElServidor(TANGO);
    await moverDeDia(usuario, 'Jazz', JUEVES, VIERNES);

    await screen.findByRole('button', { name: /^Tango,/ });
    expect([diaDe('Salsa'), diaDe('Jazz')]).toEqual(['Viernes 13', 'Viernes 13']);

    responderSalsa();
    await usuario.click(within(await avisoDe('Salsa pasa al viernes 19:00, solo esta semana.')).getByRole('button', { name: 'Deshacer' }));
    expect(screen.getByRole('status')).toHaveTextContent('Jazz pasa al viernes 17:00, solo esta semana.');
    await waitFor(() =>
      expect(pedidos).toEqual([
        ['PATCH', '/api/clases/51', { fecha: '2026-03-13', horaInicio: '19:00', horaFin: '20:00' }],
        ['PATCH', '/api/clases/52', { fecha: '2026-03-13', horaInicio: '17:00', horaFin: '18:00' }],
        ['PATCH', '/api/clases/51', { fecha: '2026-03-12', horaInicio: '19:00', horaFin: '20:00' }],
      ]),
    );
  });

  it('el error de un cambio no saca de la grilla una clase agregada mientras tanto', async () => {
    const { usuario, retener } = grillaEditable([SALSA]);
    const responderSalsa = retener('PATCH /api/clases/51');
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    const editor = await abrirNuevaClaseDelSabado(usuario);
    await usuario.type(within(editor).getByRole('textbox', { name: 'Estilo' }), 'Bachata');
    await usuario.click(within(editor).getByRole('button', { name: 'Agregar' }));
    await avisoDe('Bachata agregada el sábado 18:00, solo esta semana.');

    const recargar = retener('GET /api/clases');
    responderSalsa('No se puede mover');

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede mover');
    expect([diaDe('Salsa'), diaDe('Bachata')]).toEqual(['Jueves 12', 'Sábado 14']);
    recargar();
  });

  it('el error de un cambio no devuelve a la grilla una clase quitada mientras tanto', async () => {
    const { usuario, retener } = grillaEditable([SALSA, ZUMBA_UNICA]);
    const responderSalsa = retener('PATCH /api/clases/51');
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await usuario.click(botonDe('Zumba'));
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Quitar' }));
    await avisoDe('Zumba se quitó.');

    const recargar = retener('GET /api/clases');
    responderSalsa('No se puede mover');

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede mover');
    expect(diaDe('Salsa')).toBe('Jueves 12');
    expect(screen.queryByRole('button', { name: /^Zumba/ })).not.toBeInTheDocument();
    recargar();
  });

  it('dos veces la misma clase: el segundo pedido espera al primero y, si el primero falla, "Deshacer" vuelve al lugar que sí existió', async () => {
    const { usuario, pedidos, retener } = grillaEditable([SALSA]);
    const responderPrimero = retener('PATCH /api/clases/51');
    const responderSegundo = retener('PATCH /api/clases/51');
    const alViernes = ['PATCH', '/api/clases/51', { fecha: '2026-03-13', horaInicio: '19:00', horaFin: '20:00' }];
    const alSabado = ['PATCH', '/api/clases/51', { fecha: '2026-03-14', horaInicio: '19:00', horaFin: '20:00' }];

    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await waitFor(() => expect(diaDe('Salsa')).toBe('Viernes 13'));
    await moverDeDia(usuario, 'Salsa', VIERNES, SABADO);
    await waitFor(() => expect(diaDe('Salsa')).toBe('Sábado 14'));
    expect(pedidos).toEqual([alViernes]);

    responderPrimero('No se puede mover al viernes');
    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede mover al viernes');
    expect(diaDe('Salsa')).toBe('Sábado 14');

    responderSegundo();
    await usuario.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Deshacer' }));
    await waitFor(() =>
      expect(pedidos).toEqual([
        alViernes,
        alSabado,
        ['PATCH', '/api/clases/51', { fecha: '2026-03-12', horaInicio: '19:00', horaFin: '20:00' }],
      ]),
    );
  });

  it('dos veces la misma clase: el aviso del primero no se puede usar con el segundo pendiente, y después lo reemplaza el del segundo', async () => {
    const { usuario, retener } = grillaEditable([SALSA]);
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    const primero = await avisoDe('Salsa pasa al viernes 19:00, solo esta semana.');
    expect(within(primero).getByRole('button', { name: 'Deshacer' })).toBeEnabled();

    const responderSegundo = retener('PATCH /api/clases/51');
    await moverDeDia(usuario, 'Salsa', VIERNES, SABADO);
    await waitFor(() => expect(within(primero).getByRole('button', { name: 'Deshacer' })).toBeDisabled());
    expect(within(primero).getByRole('button', { name: 'Aplicar a todas las semanas' })).toBeDisabled();

    responderSegundo();
    await avisoDe('Salsa pasa al sábado 19:00, solo esta semana.');
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('dos veces la misma clase y cambiar de semana: si el primero falla, "Deshacer" vuelve al lugar que sí existió', async () => {
    const { usuario, pedidos, retener } = grillaEditable([SALSA]);
    const responderPrimero = retener('PATCH /api/clases/51');
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await waitFor(() => expect(diaDe('Salsa')).toBe('Viernes 13'));
    await moverDeDia(usuario, 'Salsa', VIERNES, SABADO);
    await usuario.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    await screen.findByRole('group', { name: 'Lunes 16' });
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Salsa/ })).not.toBeInTheDocument());

    responderPrimero('No se puede mover al viernes');
    await usuario.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Deshacer' }));

    expect(screen.getByRole('alert')).toHaveTextContent('No se puede mover al viernes');
    await waitFor(() => expect(pedidos).toHaveLength(3));
    expect(pedidos[2]).toEqual(['PATCH', '/api/clases/51', { fecha: '2026-03-12', horaInicio: '19:00', horaFin: '20:00' }]);
  });

  it('"Deshacer" vuelve a la copia más reciente de la clase, aunque la vista de mes haya guardado una más vieja', async () => {
    const { usuario, pedidos, retener, cambiarEnElServidor } = grillaEditable([SALSA, JAZZ], '/grilla?vista=mes');
    await screen.findByRole('button', { name: 'Jueves 12, 2 clases' });
    cambiarEnElServidor(51, { horaInicio: '18:00', horaFin: '19:00' });
    vi.setSystemTime(new Date('2026-03-10T15:01:00Z'));
    await usuario.click(screen.getByRole('button', { name: 'Semana' }));
    await screen.findByRole('button', { name: 'Salsa, 18:00 a 19:00, Erik Zapata' });
    await moverDeDia(usuario, 'Jazz', JUEVES, VIERNES);
    await avisoDe('Jazz pasa al viernes 17:00, solo esta semana.');

    const responderPrimero = retener('PATCH /api/clases/51');
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await waitFor(() => expect(diaDe('Salsa')).toBe('Viernes 13'));
    await moverDeDia(usuario, 'Salsa', VIERNES, SABADO);
    await usuario.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Salsa/ })).not.toBeInTheDocument());
    responderPrimero('No se puede mover al viernes');
    await usuario.click(within(await avisoDe('Salsa pasa al sábado 18:00, solo esta semana.')).getByRole('button', { name: 'Deshacer' }));

    await waitFor(() => expect(pedidos).toHaveLength(4));
    expect(pedidos[3]).toEqual(['PATCH', '/api/clases/51', { fecha: '2026-03-12', horaInicio: '18:00', horaFin: '19:00' }]);
  });

  it('dos veces la misma clase con la pestaña oculta: el segundo pedido sale igual cuando responde el primero', async () => {
    const { usuario, pedidos, retener } = grillaEditable([SALSA]);
    const responderPrimero = retener('PATCH /api/clases/51');
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await waitFor(() => expect(diaDe('Salsa')).toBe('Viernes 13'));
    await moverDeDia(usuario, 'Salsa', VIERNES, SABADO);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

    responderPrimero();

    await waitFor(() =>
      expect(pedidos).toEqual([
        ['PATCH', '/api/clases/51', { fecha: '2026-03-13', horaInicio: '19:00', horaFin: '20:00' }],
        ['PATCH', '/api/clases/51', { fecha: '2026-03-14', horaInicio: '19:00', horaFin: '20:00' }],
      ]),
    );
  });

  it('si los dos cambios de la misma clase salen bien, "Deshacer" del segundo vuelve a donde la dejó el primero', async () => {
    const { usuario, pedidos, retener } = grillaEditable([SALSA]);
    const responderPrimero = retener('PATCH /api/clases/51');
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await waitFor(() => expect(diaDe('Salsa')).toBe('Viernes 13'));
    await moverDeDia(usuario, 'Salsa', VIERNES, SABADO);
    responderPrimero();

    await usuario.click(within(await avisoDe('Salsa pasa al sábado 19:00, solo esta semana.')).getByRole('button', { name: 'Deshacer' }));

    await waitFor(() => expect(pedidos).toHaveLength(3));
    expect(pedidos[2]).toEqual(['PATCH', '/api/clases/51', { fecha: '2026-03-13', horaInicio: '19:00', horaFin: '20:00' }]);
  });

  it('"Deshacer" un cambio de profesor muestra al anterior antes de que responda la API', async () => {
    const { usuario, pedidos, retener } = grillaEditable([SALSA]);
    await usuario.click(await screen.findByRole('button', { name: /^Salsa/ }));
    await usuario.click(screen.getByRole('combobox', { name: 'Profesor' }));
    await usuario.keyboard('spero{Enter}');
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }));
    const aviso = await avisoDe('Salsa cambia, solo esta semana.');
    await screen.findByRole('button', { name: 'Salsa, 19:00 a 20:00, Iaru Speroni' });

    const responder = retener('PATCH /api/clases/51');
    await usuario.click(within(aviso).getByRole('button', { name: 'Deshacer' }));

    await screen.findByRole('button', { name: 'Salsa, 19:00 a 20:00, Erik Zapata' });
    await waitFor(() =>
      expect(pedidos).toEqual([
        ['PATCH', '/api/clases/51', { profesorId: 2 }],
        ['PATCH', '/api/clases/51', { profesorId: 1 }],
      ]),
    );
    responder();
  });

  it('si falla el cambio pendiente con el que se abrió el editor, guardar manda solo lo que se cambió después', async () => {
    const { usuario, pedidos, retener } = grillaEditable([SALSA]);
    const responderPrimero = retener('PATCH /api/clases/51');
    await usuario.click(await screen.findByRole('button', { name: /^Salsa/ }));
    await usuario.selectOptions(screen.getByLabelText('Día'), 'Viernes 13');
    await usuario.click(screen.getByRole('combobox', { name: 'Profesor' }));
    await usuario.keyboard('spero{Enter}');
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }));
    await usuario.click(await screen.findByRole('button', { name: 'Salsa, 19:00 a 20:00, Iaru Speroni' }));
    responderPrimero('No se puede mover');
    await screen.findByRole('alert');

    const responderSegundo = retener('PATCH /api/clases/51');
    await elegirHora(usuario, 'Termina', '21:00');
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }));

    await screen.findByRole('button', { name: 'Salsa, 19:00 a 21:00, Erik Zapata' });
    expect(diaDe('Salsa')).toBe('Jueves 12');
    responderSegundo();
    await avisoDe('Salsa ahora termina 21:00, solo esta semana.');
    expect(pedidos).toEqual([
      ['PATCH', '/api/clases/51', { fecha: '2026-03-13', profesorId: 2 }],
      ['PATCH', '/api/clases/51', { horaFin: '21:00' }],
    ]);
  });

  it('volver a dictar una clase saca el aviso de que no se dicta', async () => {
    const { usuario } = grillaEditable([SALSA]);
    await usuario.click(await screen.findByRole('button', { name: /^Salsa/ }));
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Quitar' }));
    await avisoDe('Salsa no se dicta esta semana.');

    await usuario.click(await screen.findByRole('button', { name: /^Salsa.*cancelada$/ }));
    await usuario.click(screen.getByRole('button', { name: 'Volver a dictarla' }));

    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Salsa, 19:00 a 20:00, Erik Zapata' })).toBeInTheDocument();
  });

  it('volver a abrir una clase con el cambio de profesor pendiente muestra el profesor nuevo y no lo pisa al guardar', async () => {
    const { usuario, pedidos, retener } = grillaEditable([SALSA]);
    const responder = retener('PATCH /api/clases/51');
    await usuario.click(await screen.findByRole('button', { name: /^Salsa/ }));
    await usuario.click(screen.getByRole('combobox', { name: 'Profesor' }));
    await usuario.keyboard('spero{Enter}');
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }));

    await usuario.click(await screen.findByRole('button', { name: 'Salsa, 19:00 a 20:00, Iaru Speroni' }));
    await elegirHora(usuario, 'Termina', '21:00');
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }));
    responder();

    await waitFor(() =>
      expect(pedidos).toEqual([
        ['PATCH', '/api/clases/51', { profesorId: 2 }],
        ['PATCH', '/api/clases/51', { horaFin: '21:00' }],
      ]),
    );
  });

  it('cambiar de semana con un cambio pendiente muestra su aviso, y al volver la clase está en el lugar nuevo antes de recargar', async () => {
    const { usuario, retener } = grillaEditable([SALSA]);
    const responderSalsa = retener('PATCH /api/clases/51');
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await usuario.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    await screen.findByRole('group', { name: 'Lunes 16' });
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Salsa/ })).not.toBeInTheDocument());

    responderSalsa();
    await avisoDe('Salsa pasa al viernes 19:00, solo esta semana.');
    const recargar = retener('GET /api/clases');
    await usuario.click(screen.getByRole('button', { name: 'Volver a esta semana' }));

    await screen.findByRole('button', { name: /^Salsa/ });
    expect(diaDe('Salsa')).toBe('Viernes 13');
    recargar();
  });

  it('si fallan dos "Aplicar a todas las semanas" seguidos, muestra los dos errores', async () => {
    const { usuario, pedidos, retener } = grillaEditable([SALSA, JAZZ]);
    const responderSalsa = retener('PATCH /api/horarios/3');
    const responderJazz = retener('PATCH /api/horarios/4');
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await moverDeDia(usuario, 'Jazz', JUEVES, VIERNES);
    for (const texto of ['Salsa pasa al viernes 19:00, solo esta semana.', 'Jazz pasa al viernes 17:00, solo esta semana.']) {
      await usuario.click(within(await avisoDe(texto)).getByRole('button', { name: 'Aplicar a todas las semanas' }));
    }
    await waitFor(() => expect(pedidos).toHaveLength(4));

    responderSalsa('Salsa se superpone');
    responderJazz('Jazz se superpone');

    await avisoDe('Salsa se superpone');
    await avisoDe('Jazz se superpone');
    expect(screen.getAllByRole('alert')).toHaveLength(2);
  });
});

const franjaDe = (estilo: string) => botonDe(estilo).querySelector('.cursor-ns-resize')!;

function ubicarEnPantalla(estilo: string, { left, right, top, bottom }: { left: number; right: number; top: number; bottom: number }) {
  vi.spyOn(botonDe(estilo), 'getBoundingClientRect').mockReturnValue({ left, right, top, bottom } as DOMRect);
  vi.spyOn(franjaDe(estilo), 'getBoundingClientRect').mockReturnValue({ left, right, top: bottom - 8, bottom } as DOMRect);
}

describe('/grilla: tocar la franja de estirar', () => {
  it('con la grilla recién cargada, abre el editor junto a su clase', async () => {
    const { usuario, pedidos } = grillaEditable([SALSA, JAZZ]);
    await screen.findByRole('button', { name: /^Salsa,/ });
    ubicarEnPantalla('Salsa', { left: 300, right: 400, top: 200, bottom: 263 });

    await usuario.click(franjaDe('Salsa'));

    expect(await screen.findByRole('dialog', { name: 'Salsa' })).toHaveStyle({ left: '408px', top: '200px', width: '340px' });
    expect(pedidos).toEqual([]);
  });

  it('después de tocar otra clase, abre el editor junto a la suya y no junto a la anterior', async () => {
    const { usuario, pedidos } = grillaEditable([SALSA, JAZZ]);
    await screen.findByRole('button', { name: /^Salsa,/ });
    ubicarEnPantalla('Jazz', { left: 300, right: 400, top: 74, bottom: 137 });
    ubicarEnPantalla('Salsa', { left: 300, right: 400, top: 200, bottom: 263 });

    await usuario.click(botonDe('Jazz'));
    expect(await screen.findByRole('dialog', { name: 'Jazz' })).toHaveStyle({ left: '408px', top: '74px', width: '340px' });
    await usuario.keyboard('{Escape}');
    await usuario.click(franjaDe('Salsa'));

    expect(await screen.findByRole('dialog', { name: 'Salsa' })).toHaveStyle({ left: '408px', top: '200px', width: '340px' });
    expect(pedidos).toEqual([]);
  });
});

describe('/grilla: un pedido que falla muestra su error', () => {
  async function agregarTango(usuario: ReturnType<typeof renderizarEn>['usuario']) {
    const editor = await abrirNuevaClaseDelSabado(usuario);
    await usuario.type(within(editor).getByRole('textbox', { name: 'Estilo' }), 'Tango');
    await usuario.click(within(editor).getByRole('button', { name: 'Agregar' }));
  }

  async function quitarDesdeElEditor(usuario: ReturnType<typeof renderizarEn>['usuario'], estilo: string) {
    await usuario.click(await screen.findByRole('button', { name: new RegExp(`^${estilo},`) }));
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Quitar' }));
  }

  async function apretarEnElAviso(usuario: ReturnType<typeof renderizarEn>['usuario'], boton: string) {
    await usuario.click(within(await screen.findByRole('status')).getByRole('button', { name: boton }));
  }

  it('al quitar una clase única, que sigue en la grilla', async () => {
    const { usuario, retener } = grillaEditable([ZUMBA_UNICA]);
    retener('DELETE /api/clases/54')('La clase tiene asistencias');
    await quitarDesdeElEditor(usuario, 'Zumba');

    expect(await screen.findByRole('alert')).toHaveTextContent('La clase tiene asistencias');
    expect(screen.getByRole('button', { name: 'Zumba, 10:00 a 11:00, Erik Zapata' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('al quitar la clase de un horario, que no queda cancelada', async () => {
    const { usuario, retener } = grillaEditable([SALSA]);
    retener('PATCH /api/clases/51')('La clase tiene asistencias');
    await quitarDesdeElEditor(usuario, 'Salsa');

    expect(await screen.findByRole('alert')).toHaveTextContent('La clase tiene asistencias');
    expect(screen.getByRole('button', { name: 'Salsa, 19:00 a 20:00, Erik Zapata' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('al agregar una clase', async () => {
    const { usuario, retener } = grillaEditable([]);
    retener('POST /api/clases')('No se puede agregar');
    await agregarTango(usuario);

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede agregar');
  });

  it('al agregar una clase a todas las semanas', async () => {
    const { usuario, retener } = grillaEditable([]);
    retener('POST /api/horarios')('El horario se superpone');
    await agregarTango(usuario);
    await apretarEnElAviso(usuario, 'Agregar a todas las semanas');

    expect(await screen.findByRole('alert')).toHaveTextContent('El horario se superpone');
  });

  it('al deshacer una clase agregada', async () => {
    const { usuario, retener } = grillaEditable([]);
    retener('DELETE /api/clases/60')('La clase tiene asistencias');
    await agregarTango(usuario);
    await apretarEnElAviso(usuario, 'Deshacer');

    expect(await screen.findByRole('alert')).toHaveTextContent('La clase tiene asistencias');
  });

  it('al deshacer una clase única quitada', async () => {
    const { usuario, retener } = grillaEditable([ZUMBA_UNICA]);
    retener('POST /api/clases')('No se puede agregar');
    await quitarDesdeElEditor(usuario, 'Zumba');
    await apretarEnElAviso(usuario, 'Deshacer');

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede agregar');
  });

  it('al deshacer un cambio', async () => {
    const { usuario, retener } = grillaEditable([SALSA]);
    await moverDeDia(usuario, 'Salsa', JUEVES, VIERNES);
    await avisoDe('Salsa pasa al viernes 19:00, solo esta semana.');
    retener('PATCH /api/clases/51')('No se puede volver');
    await apretarEnElAviso(usuario, 'Deshacer');

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede volver');
    expect(diaDe('Salsa')).toBe('Viernes 13');
  });
});
