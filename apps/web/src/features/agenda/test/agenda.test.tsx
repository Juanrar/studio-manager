import { act, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClasesDelRango } from '@studio/shared';
import { unaClase } from '../../../../test/datos.ts';
import { RECEPCION, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

const ERIK = { id: 1, nombre: 'Erik', apellido: 'Zapata' };
const IARU = { id: 2, nombre: 'Iaru', apellido: 'Speroni' };

const CLASES_DEL_10: ClasesDelRango = {
  desde: '2026-03-10',
  hasta: '2026-03-10',
  finDelHorizonte: '2026-05-03',
  items: [
    unaClase({ id: 49, horarioId: 1, estilo: 'Ballet', nivel: null, horaInicio: '18:00', horaFin: '19:00' }),
    unaClase({
      id: 52,
      horarioId: 4,
      estilo: 'Jazz',
      nivel: null,
      horaInicio: '18:00',
      horaFin: '19:00',
      profesor: IARU,
      profesorTitular: IARU,
    }),
    unaClase({ id: 50, horarioId: 2, profesor: IARU, profesorTitular: ERIK, tieneCambios: true, asistentes: 4 }),
    unaClase({
      id: 51,
      horarioId: 3,
      estilo: 'Salsa',
      nivel: null,
      horaInicio: '21:00',
      horaFin: '22:00',
      estado: 'cancelada',
      tieneCambios: true,
    }),
  ],
};

function sinCompras() {
  return http.get('/api/pagos/compras-de-hoy', () => HttpResponse.json({ total: null, items: [] }));
}

function agendaQueDevuelve(respuesta: ClasesDelRango) {
  conSesion(RECEPCION);
  const pedidos: string[] = [];
  servidor.use(
    sinCompras(),
    http.get('/api/clases', ({ request }) => {
      pedidos.push(new URL(request.url).search);
      return HttpResponse.json(respuesta);
    }),
  );
  return pedidos;
}

function renglones(): string[] {
  const lista = screen.getByRole('list', { name: 'Clases del día' });
  return [...lista.children].map((renglon) => {
    const copia = renglon.cloneNode(true) as HTMLElement;
    copia.querySelectorAll('[aria-hidden="true"]').forEach((nodo) => nodo.remove());
    const textos: string[] = [];
    const recorrido = document.createTreeWalker(copia, NodeFilter.SHOW_TEXT);
    while (recorrido.nextNode()) textos.push(recorrido.currentNode.textContent!.trim());
    return textos.filter(Boolean).join(' ');
  });
}

function agendaConElRelojDelServidorAtrasado() {
  conSesion(RECEPCION);
  const pedidos: string[] = [];
  servidor.use(
    sinCompras(),
    http.get('/api/clases', ({ request }) => {
      const url = new URL(request.url);
      pedidos.push(url.search);
      if (url.searchParams.get('desde') !== '2026-03-11') return HttpResponse.json(CLASES_DEL_10);
      return HttpResponse.json({ desde: '2026-03-11', hasta: '2026-03-11', finDelHorizonte: '2026-05-03', items: [] });
    }),
  );
  return pedidos;
}

const elTitulo = () => screen.getByRole('heading', { level: 1 });

describe('/agenda', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-03-11T15:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('otro día muestra cada grupo con su hora, estilo, profesor y marcas', async () => {
    const pedidos = agendaQueDevuelve(CLASES_DEL_10);
    renderizarEn('/agenda?fecha=2026-03-10');

    await screen.findByRole('list', { name: 'Clases del día' });
    expect(renglones()).toEqual([
      '18:00 a 19:00 Ballet Erik Zapata Jazz Iaru Speroni',
      '19:00 a 20:30 Hip-Hop Iaru Speroni suplente',
      '21:00 a 22:00 Salsa Erik Zapata cancelada',
    ]);
    expect(pedidos).toEqual(['?desde=2026-03-10&hasta=2026-03-10']);
  });

  it('sin fecha, al pasar la medianoche la agenda pide el día nuevo con desde y hasta, y el título muestra ese día', async () => {
    vi.setSystemTime(new Date('2026-03-11T02:59:30Z'));
    const pedidos = agendaConElRelojDelServidorAtrasado();
    renderizarEn('/agenda');

    await screen.findByRole('region', { name: 'Agenda de hoy' });
    expect(elTitulo()).toHaveTextContent(/^Martes 10 de marzo$/);
    expect(pedidos).toEqual(['?desde=2026-03-10&hasta=2026-03-10']);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(await screen.findByText('No hay clases hoy.')).toBeInTheDocument();
    expect(elTitulo()).toHaveTextContent(/^Miércoles 11 de marzo$/);
    expect(pedidos).toEqual(['?desde=2026-03-10&hasta=2026-03-10', '?desde=2026-03-11&hasta=2026-03-11']);
  });

  it('"Hoy" pide el día de hoy con desde y hasta, y el título muestra ese día', async () => {
    const pedidos = agendaConElRelojDelServidorAtrasado();
    const { usuario } = renderizarEn('/agenda?fecha=2026-03-10');
    await screen.findByRole('list', { name: 'Clases del día' });

    await usuario.click(screen.getByRole('button', { name: 'Hoy' }));

    expect(await screen.findByText('No hay clases hoy.')).toBeInTheDocument();
    expect(elTitulo()).toHaveTextContent(/^Miércoles 11 de marzo$/);
    expect(pedidos).toEqual(['?desde=2026-03-10&hasta=2026-03-10', '?desde=2026-03-11&hasta=2026-03-11']);
  });

  it('tocar una clase lleva a su asistencia, que ya existe: no la abre con un POST', async () => {
    agendaQueDevuelve(CLASES_DEL_10);
    servidor.use(
      http.get('/api/clases/49', () => HttpResponse.json(CLASES_DEL_10.items[0])),
      http.get('/api/clases/49/asistencias', () => HttpResponse.json({ items: [] })),
      http.get('/api/profesores', () => HttpResponse.json({ items: [] })),
    );
    const { usuario, router } = renderizarEn('/agenda?fecha=2026-03-10');

    await usuario.click(await screen.findByRole('link', { name: /Ballet/ }));

    await screen.findByRole('heading', { name: /^Asistencia ·/ });
    expect(router.state.location.pathname).toBe('/clases/49');
  });

  it('sin fecha en la dirección pide las clases de hoy con desde y hasta, y el título muestra ese día', async () => {
    vi.setSystemTime(new Date('2026-03-10T15:00:00Z'));
    const pedidos = agendaQueDevuelve(CLASES_DEL_10);
    renderizarEn('/agenda');

    await screen.findByRole('region', { name: 'Agenda de hoy' });
    expect(elTitulo()).toHaveTextContent(/^Martes 10 de marzo$/);
    expect(pedidos).toEqual(['?desde=2026-03-10&hasta=2026-03-10']);
  });

  it.each(['2026-02-30', 'hola', '0099-12-31'])(
    'con la fecha inválida %s muestra hoy con sus flechas y no la pide a la API',
    async (fecha) => {
      const pedidos = agendaQueDevuelve({
        desde: '2026-03-11',
        hasta: '2026-03-11',
        finDelHorizonte: '2026-05-03',
        items: [],
      });
      renderizarEn(`/agenda?fecha=${fecha}`);

      expect(await screen.findByText('No hay clases hoy.')).toBeInTheDocument();
      expect(elTitulo()).toHaveTextContent(/^Miércoles 11 de marzo$/);
      expect(screen.getByRole('button', { name: 'Día anterior' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Hoy' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Día siguiente' })).toBeInTheDocument();
      expect(pedidos).toEqual(['?desde=2026-03-11&hasta=2026-03-11']);
    },
  );

  it('una fecha después del horizonte avisa que la grilla de ese día todavía no está armada', async () => {
    agendaQueDevuelve({ desde: '2026-06-10', hasta: '2026-06-10', finDelHorizonte: '2026-05-03', items: [] });
    renderizarEn('/agenda?fecha=2026-06-10');

    expect(await screen.findByText('La grilla de ese día todavía no está armada.')).toBeInTheDocument();
    expect(screen.queryByText('No hay clases este día.')).not.toBeInTheDocument();
  });
});
