import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { unaClase } from '../../../test/datos.ts';
import { ADMIN, conSesion, renderizarEn } from '../../../test/render.tsx';
import { servidor } from '../../../test/servidor.ts';

const VERDE_DE_FOLKLORE = /#30a46c|rgb\(48, 164, 108\)/;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-03-10T15:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

it.each(['/agenda?fecha=2026-03-11', '/grilla?vista=semana&fecha=2026-03-10', '/grilla?vista=mes&fecha=2026-03-10'])(
  '%s pinta la clase con el color de su estilo',
  async (ruta) => {
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/clases', ({ request }) => {
        const parametros = new URL(request.url).searchParams;
        return HttpResponse.json({
          desde: parametros.get('desde'),
          hasta: parametros.get('hasta'),
          finDelHorizonte: '2026-05-03',
          items: [unaClase({ id: 50, fecha: '2026-03-10', estilo: 'Folklore' })],
        });
      }),
    );
    renderizarEn(ruta);

    const estilo = (await screen.findAllByText(/Folklore/))[0]!;

    expect(estilo.closest('main')!.innerHTML).toMatch(VERDE_DE_FOLKLORE);
  },
);
