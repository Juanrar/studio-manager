import { act, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clase, ComprasDeHoy, UsuarioPublico } from '@studio/shared';
import { unaClase } from '../../../../test/datos.ts';
import { ADMIN, RECEPCION, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

const ERIK = { id: 1, nombre: 'Erik', apellido: 'Zapata' };
const IARU = { id: 2, nombre: 'Iaru', apellido: 'Speroni' };
const JUAN = { id: 3, nombre: 'Juan', apellido: 'Lorenzo' };

const CLASES: Clase[] = [
  unaClase({ id: 40, estilo: 'Ballet', nivel: null, horaInicio: '14:00', horaFin: '15:00', asistentes: 1 }),
  unaClase({ id: 41, estilo: 'Salsa', nivel: 'Intermedio', horaInicio: '16:00', horaFin: '17:00', profesor: JUAN, profesorTitular: JUAN, asistentes: 10 }),
  unaClase({ id: 42, estilo: 'Jazz', nivel: null, horaInicio: '17:00', horaFin: '18:00', estado: 'cancelada' }),
  unaClase({ id: 43, horaInicio: '18:00', horaFin: '19:30', profesor: IARU, profesorTitular: ERIK, asistentes: 1 }),
  unaClase({ id: 44, estilo: 'Tango', nivel: null, horaInicio: '20:00', horaFin: '21:00' }),
];

const COMPRAS: ComprasDeHoy = {
  total: 14800,
  items: [
    { id: 2, alumno: { id: 11, nombre: 'Camila', apellido: 'Romero' }, pack: 'Pack x8', monto: 9600, medio: 'transferencia', fecha: '2026-03-10T18:45:00.000Z' },
    { id: 1, alumno: { id: 10, nombre: 'Martina', apellido: 'García' }, pack: 'Pack x4', monto: 5200, medio: 'efectivo', fecha: '2026-03-10T12:05:00.000Z' },
  ],
};

const BALLET = '14:00 Ballet Erik Zapata 1 anotado Terminada';
const SALSA = '16:00 Salsa intermedio Juan Lorenzo 10 anotados En curso';
const JAZZ = '17:00 Jazz Erik Zapata 0 anotados Cancelada';
const HIPHOP = '18:00 Hip-Hop inicial Iaru Speroni suplente 1 anotado Próxima';
const TANGO = '20:00 Tango Erik Zapata 0 anotados Programada';

function panelDeHoy({
  usuario = ADMIN,
  clases = CLASES,
  compras = COMPRAS,
}: { usuario?: UsuarioPublico; clases?: Clase[]; compras?: ComprasDeHoy | 'falla' } = {}) {
  conSesion(usuario);
  const pedidosDeCompras: string[] = [];
  servidor.use(
    http.get('/api/clases', ({ request }) => {
      const desde = new URL(request.url).searchParams.get('desde')!;
      return HttpResponse.json({ desde, hasta: desde, finDelHorizonte: '2026-05-03', items: clases });
    }),
    http.get('/api/pagos/compras-de-hoy', ({ request }) => {
      pedidosDeCompras.push(new URL(request.url).pathname);
      if (compras === 'falla') return HttpResponse.json({ error: 'No se pudieron leer las compras' }, { status: 500 });
      return HttpResponse.json(compras);
    }),
  );
  return pedidosDeCompras;
}

function textosDe(elemento: Element): string {
  const copia = elemento.cloneNode(true) as Element;
  copia.querySelectorAll('[aria-hidden="true"]').forEach((nodo) => nodo.remove());
  const recorrido = document.createTreeWalker(copia, NodeFilter.SHOW_TEXT);
  const textos: string[] = [];
  while (recorrido.nextNode()) textos.push(recorrido.currentNode.textContent!.trim());
  return textos.filter(Boolean).join(' ');
}

const laDestacada = () => screen.findByRole('region', { name: 'Clase actual o siguiente' });
const laAgenda = () => screen.getByRole('region', { name: 'Agenda de hoy' });
const lasCompras = () => screen.getByRole('region', { name: 'Compras de hoy' });

const filas = () => within(laAgenda()).queryAllByRole('listitem').map(textosDe);

const enlaces = (region: HTMLElement) =>
  within(region)
    .getAllByRole('link')
    .map((enlace) => [enlace.textContent, enlace.getAttribute('href')]);

function relojEn(instante: string) {
  vi.setSystemTime(new Date(instante));
}

function pasaUnMinuto() {
  act(() => {
    vi.advanceTimersByTime(60_000);
  });
}

describe('el panel de hoy en /agenda', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    relojEn('2026-03-10T19:20:00Z');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('muestra la clase actual con sus dos enlaces, las filas del día y las compras', async () => {
    panelDeHoy();
    renderizarEn('/agenda');

    const destacada = await laDestacada();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Martes 10 de marzo$/);
    expect(textosDe(destacada)).toBe(
      'En curso, quedan 40 min Salsa intermedio 16:00 a 17:00, con Juan Lorenzo. 10 anotados. Tomar asistencia Registrar compra',
    );
    expect(enlaces(destacada)).toEqual([
      ['Tomar asistencia', '/clases/41'],
      ['Registrar compra', '/alumnos'],
    ]);
    expect(filas()).toEqual([SALSA, JAZZ, HIPHOP, TANGO]);
    expect(enlaces(laAgenda())).toEqual([
      ['Ver la grilla', '/grilla'],
      [expect.stringContaining('Salsa intermedio'), '/clases/41'],
      [expect.stringContaining('Jazz'), '/clases/42'],
      [expect.stringContaining('Hip-Hop inicial'), '/clases/43'],
      [expect.stringContaining('Tango'), '/clases/44'],
    ]);
    await within(lasCompras()).findByRole('list');
    expect(textosDe(lasCompras())).toBe(
      'Compras de hoy $14.800 Camila Romero Pack x8 $9.600 15:45 Martina García Pack x4 $5.200 09:05',
    );
  });

  it('un minuto después de que termina la clase destaca la siguiente sin recargar', async () => {
    relojEn('2026-03-10T19:59:00Z');
    panelDeHoy();
    renderizarEn('/agenda');
    const destacada = await laDestacada();
    expect(within(destacada).getByRole('heading', { level: 2 })).toHaveTextContent(/^Salsa intermedio$/);
    expect(within(laAgenda()).getByRole('button')).toHaveTextContent(/^1 clase terminada$/);

    pasaUnMinuto();

    expect(textosDe(destacada)).toBe(
      'Empieza en 1 h Hip-Hop inicial 18:00 a 19:30, con Iaru Speroni. 1 anotado. Tomar asistencia Registrar compra',
    );
    expect(enlaces(destacada)).toEqual([
      ['Tomar asistencia', '/clases/43'],
      ['Registrar compra', '/alumnos'],
    ]);
    expect(within(laAgenda()).getByRole('button')).toHaveTextContent(/^2 clases terminadas$/);
    expect(filas()).toEqual([JAZZ, HIPHOP, TANGO]);
  });

  it('"2 clases terminadas" las muestra y las vuelve a ocultar', async () => {
    relojEn('2026-03-10T20:00:00Z');
    panelDeHoy();
    const { usuario } = renderizarEn('/agenda');
    await laDestacada();
    const boton = within(laAgenda()).getByRole('button', { name: '2 clases terminadas' });
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(filas()).toEqual([JAZZ, HIPHOP, TANGO]);

    await usuario.click(boton);

    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(filas()).toEqual([BALLET, '16:00 Salsa intermedio Juan Lorenzo 10 anotados Terminada', JAZZ, HIPHOP, TANGO]);

    await usuario.click(boton);

    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(filas()).toEqual([JAZZ, HIPHOP, TANGO]);
  });

  it('al terminar la última clase dice que no quedan y deja solo "Registrar compra"', async () => {
    relojEn('2026-03-11T00:00:00Z');
    panelDeHoy();
    renderizarEn('/agenda');

    const destacada = await laDestacada();

    expect(textosDe(destacada)).toBe('No quedan clases por hoy Registrar compra');
    expect(enlaces(destacada)).toEqual([['Registrar compra', '/alumnos']]);
    expect(within(laAgenda()).getByRole('button')).toHaveTextContent(/^5 clases terminadas$/);
    expect(filas()).toEqual([]);
  });

  it('un día sin clases dice que no hay clases hoy', async () => {
    panelDeHoy({ clases: [] });
    renderizarEn('/agenda');

    const destacada = await laDestacada();

    expect(textosDe(destacada)).toBe('No hay clases hoy Registrar compra');
    expect(textosDe(laAgenda())).toBe('Agenda de hoy Ver la grilla No hay clases hoy.');
  });

  it('a recepción no le muestra el total', async () => {
    panelDeHoy({ usuario: RECEPCION, compras: { ...COMPRAS, total: null } });
    renderizarEn('/agenda');
    await laDestacada();

    await within(lasCompras()).findByRole('list');

    expect(textosDe(lasCompras())).toBe(
      'Compras de hoy Camila Romero Pack x8 $9.600 15:45 Martina García Pack x4 $5.200 09:05',
    );
  });

  it('sin compras lo dice y ofrece registrar una', async () => {
    panelDeHoy({ compras: { total: 0, items: [] } });
    renderizarEn('/agenda');
    await laDestacada();

    await within(lasCompras()).findByText('Todavía no hubo compras.');

    expect(textosDe(lasCompras())).toBe('Compras de hoy Todavía no hubo compras. Registrar compra');
    expect(enlaces(lasCompras())).toEqual([['Registrar compra', '/alumnos']]);
  });

  it('si las compras fallan muestra su error y la agenda sigue', async () => {
    panelDeHoy({ compras: 'falla' });
    renderizarEn('/agenda');
    await laDestacada();

    expect(await within(lasCompras()).findByRole('alert')).toHaveTextContent('No se pudieron leer las compras');
    expect(filas()).toEqual([SALSA, JAZZ, HIPHOP, TANGO]);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('otro día muestra la lista por hora, sin panel ni pedido de compras', async () => {
    const pedidosDeCompras = panelDeHoy();
    renderizarEn('/agenda?fecha=2026-03-11');

    await screen.findByRole('list', { name: 'Clases del día' });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Miércoles 11 de marzo$/);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(pedidosDeCompras).toEqual([]);
  });
});
