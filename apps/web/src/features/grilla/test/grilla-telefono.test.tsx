import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clase, ClasesDelRango } from '@studio/shared';
import { unaClase } from '../../../../test/datos.ts';
import { simularPantallaAngosta } from '../../../../test/pantalla.ts';
import { ADMIN, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

const desplazamientos = new WeakMap<Element, number>();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-03-10T15:00:00Z'));
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
    configurable: true,
    get(this: Element) {
      return desplazamientos.get(this) ?? 0;
    },
    set(this: Element, valor: number) {
      desplazamientos.set(this, valor);
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollTop');
});

const A_LA_NOCHE = unaClase({ id: 50, fecha: '2026-03-10' });
const A_LA_MANANA = unaClase({ id: 51, fecha: '2026-03-10', estilo: 'Salsa', nivel: null, horaInicio: '09:00', horaFin: '10:00' });

function grillaCon(clases: Clase[]) {
  conSesion(ADMIN);
  const pedidos: string[] = [];
  servidor.use(
    http.get('/api/clases', ({ request }) => {
      const url = new URL(request.url);
      pedidos.push(url.search);
      const desde = url.searchParams.get('desde')!;
      const hasta = url.searchParams.get('hasta')!;
      const respuesta: ClasesDelRango = {
        desde,
        hasta,
        finDelHorizonte: '2026-05-03',
        items: clases.filter((clase) => clase.fecha >= desde && clase.fecha <= hasta),
      };
      return HttpResponse.json(respuesta);
    }),
  );
  return pedidos;
}

const desplazamientoDeLaGrilla = () => screen.getByRole('group', { name: /^Martes \d+$/ }).closest('.overflow-auto')!.scrollTop;

describe('/grilla en el teléfono', () => {
  it('sin "vista" en la dirección abre el día de hoy, sin escribirla', async () => {
    const pedidos = grillaCon([A_LA_NOCHE]);
    simularPantallaAngosta(true);
    const { router } = renderizarEn('/grilla');

    await screen.findByRole('button', { name: /^Hip-Hop/ });

    expect(screen.getByRole('button', { name: 'Día' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('group', { name: 'Lunes 9' })).not.toBeInTheDocument();
    expect(pedidos).toEqual(['?desde=2026-03-10&hasta=2026-03-10']);
    expect(router.state.location.search).toBe('');
  });

  it('elegir Semana queda en la dirección y se respeta al recargar', async () => {
    grillaCon([A_LA_NOCHE]);
    simularPantallaAngosta(true);
    const { usuario, router } = renderizarEn('/grilla');
    await screen.findByRole('button', { name: /^Hip-Hop/ });

    await usuario.click(screen.getByRole('button', { name: 'Semana' }));

    await screen.findByRole('group', { name: 'Lunes 9' });
    expect(router.state.location.search).toBe('?vista=semana');
    cleanup();
    renderizarEn('/grilla?vista=semana');
    expect(await screen.findByRole('group', { name: 'Lunes 9' })).toBeInTheDocument();
  });

  it('la semana elegida en una pantalla ancha sigue al girar a una angosta', async () => {
    grillaCon([A_LA_NOCHE]);
    const { usuario } = renderizarEn('/grilla?vista=dia');
    await screen.findByRole('button', { name: /^Hip-Hop/ });
    await usuario.click(screen.getByRole('button', { name: 'Semana' }));
    await screen.findByRole('group', { name: 'Lunes 9' });

    act(() => simularPantallaAngosta(true));

    expect(screen.getByRole('group', { name: 'Lunes 9' })).toBeInTheDocument();
  });
});

describe('/grilla al abrir', () => {
  it('se desplaza hasta la primera clase cuando es más tarde que la hora actual', async () => {
    grillaCon([A_LA_NOCHE]);
    renderizarEn('/grilla');

    await screen.findByRole('button', { name: /^Hip-Hop/ });

    expect(desplazamientoDeLaGrilla()).toBe((18 * 60 + 30 - 8 * 60) * 1.05);
  });

  it('se desplaza hasta la hora actual cuando las primeras clases ya pasaron', async () => {
    grillaCon([A_LA_MANANA]);
    renderizarEn('/grilla');

    await screen.findByRole('button', { name: /^Salsa/ });

    expect(desplazamientoDeLaGrilla()).toBe((10 * 60 + 30 - 8 * 60) * 1.05);
  });

  it('pasar de semana no vuelve a mover el desplazamiento', async () => {
    grillaCon([A_LA_NOCHE, unaClase({ id: 60, fecha: '2026-03-17', horaInicio: '09:00', horaFin: '10:00' })]);
    const { usuario } = renderizarEn('/grilla');
    await screen.findByRole('button', { name: /^Hip-Hop/ });
    const antes = desplazamientoDeLaGrilla();

    await usuario.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    await screen.findByRole('button', { name: /09:00 a 10:00/ });

    expect(desplazamientoDeLaGrilla()).toBe(antes);
  });

  it('al pasar del mes a un día espera las clases de ese día y no usa las del mes', async () => {
    grillaCon([
      unaClase({ id: 61, fecha: '2026-03-03', horaInicio: '08:30', horaFin: '09:30' }),
      unaClase({ id: 62, fecha: '2026-03-17', horaInicio: '20:00', horaFin: '21:00' }),
    ]);
    const { usuario } = renderizarEn('/grilla?vista=mes');

    await usuario.click(await screen.findByRole('button', { name: 'Martes 17, 1 clase' }));
    await screen.findByRole('button', { name: /20:00 a 21:00/ });

    await waitFor(() => expect(desplazamientoDeLaGrilla()).toBe((19 * 60 + 30 - 8 * 60) * 1.05));
  });

  it('una vez abierta en una semana sin clases, llegar a una con clases no la mueve', async () => {
    grillaCon([unaClase({ id: 60, fecha: '2026-03-17', horaInicio: '19:00', horaFin: '20:00' })]);
    const { usuario } = renderizarEn('/grilla');
    await waitFor(() => expect(desplazamientoDeLaGrilla()).toBe((10 * 60 + 30 - 8 * 60) * 1.05));

    await usuario.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    await screen.findByRole('button', { name: /19:00 a 20:00/ });

    expect(desplazamientoDeLaGrilla()).toBe((10 * 60 + 30 - 8 * 60) * 1.05);
  });

  it('avisa que está cargando mientras las clases no llegan', async () => {
    conSesion(ADMIN);
    servidor.use(http.get('/api/clases', () => new Promise<never>(() => {})));
    renderizarEn('/grilla');

    expect(await screen.findByText('Cargando…')).toBeInTheDocument();
  });
});
