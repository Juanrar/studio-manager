import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Indicadores, TableroDelMes, TableroDelProfesor } from '@studio/shared';
import { simularPantallaAngosta } from '../../../../test/pantalla.ts';
import { ADMIN, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

const SIN_MOVIMIENTO: Indicadores = {
  ingresos: 0,
  sueldos: 0,
  leQuedaAlEstudio: 0,
  asistencias: 0,
  alumnosActivos: 0,
  alumnosNuevos: 0,
  clasesPerdidas: 0,
  valorPerdido: 0,
};

const IARU = { id: 2, nombre: 'Iaru', apellido: 'Speroni' };

const TABLERO: TableroDelMes = {
  periodo: '2026-03',
  actual: { ...SIN_MOVIMIENTO, ingresos: 6700, asistencias: 6 },
  anterior: SIN_MOVIMIENTO,
  porDia: [
    { fecha: '2026-03-01', asistencias: 4, cobrado: 0 },
    { fecha: '2026-03-02', asistencias: 2, cobrado: 6700 },
  ],
  ingresosPorMedio: [],
  profesores: [{ profesor: IARU, asistencias: 6, asistenciasMesAnterior: 0, montoCalculado: 4000, liquidacion: null }],
  alumnosPorEstado: { vigente: 0, por_vencer: 0, vencido: 0, sin_clases: 0, sin_pack: 0 },
};

const FICHA: TableroDelProfesor = {
  periodo: '2026-03',
  profesor: { ...IARU, aliasCbu: null, porcentajeBp: 5000 },
  liquidacion: null,
  montoCalculado: 4000,
  clasesDictadas: 0,
  clasesCanceladas: 0,
  asistencias: 0,
  alumnosDistintos: 0,
  suplenciasDadas: 0,
  suplenciasRecibidas: 0,
  sueldoPorMes: [],
  porHorario: [],
  clases: [],
};

const LIQUIDAR = '/liquidaciones?periodo=2026-03&solapa=liquidar';

function abrir(direccion: string, tablero: TableroDelMes = TABLERO) {
  conSesion(ADMIN);
  servidor.use(
    http.get('/api/tablero', () => HttpResponse.json(tablero)),
    http.get('/api/tablero/profesores/2', () => HttpResponse.json(FICHA)),
  );
  return renderizarEn(direccion);
}

function abrirEnElTelefono(direccion: string) {
  simularPantallaAngosta(true);
  return abrir(direccion);
}

async function filaDeIaru() {
  return within(await screen.findByRole('list', { name: 'Profesores' })).getByRole('button', { name: /Speroni, Iaru/ });
}

function volverALaLista() {
  return screen.getByRole('button', { name: 'Volver a la lista' });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('lista y detalle en el teléfono', () => {
  it('elegir un profesor suma una entrada al historial y lleva el foco a "Volver a la lista"', async () => {
    const { router, usuario } = abrirEnElTelefono(LIQUIDAR);

    await usuario.click(await filaDeIaru());

    expect(router.state.location.search).toBe('?periodo=2026-03&solapa=liquidar&profesor=2');
    expect(router.state.historyAction).toBe('PUSH');
    expect(volverALaLista()).toHaveFocus();
  });

  it('"Volver a la lista" vuelve atrás en el historial y deja el foco en el profesor que estaba elegido', async () => {
    const { router, usuario } = abrirEnElTelefono(LIQUIDAR);
    await usuario.click(await filaDeIaru());

    await usuario.click(volverALaLista());

    expect(router.state.location.search).toBe('?periodo=2026-03&solapa=liquidar');
    expect(router.state.historyAction).toBe('POP');
    expect(screen.queryByRole('button', { name: 'Volver a la lista' })).not.toBeInTheDocument();
    expect(await filaDeIaru()).toHaveFocus();
  });

  it('el botón Atrás del navegador vuelve a la lista', async () => {
    const { router, usuario } = abrirEnElTelefono(LIQUIDAR);
    await usuario.click(await filaDeIaru());

    await act(() => router.navigate(-1));

    expect(router.state.location.search).toBe('?periodo=2026-03&solapa=liquidar');
    expect(screen.queryByRole('heading', { name: 'Iaru Speroni' })).not.toBeInTheDocument();
  });

  it('después de cambiar el mes, "Volver a la lista" conserva el mes elegido', async () => {
    const { router, usuario } = abrirEnElTelefono(LIQUIDAR);
    await usuario.click(await filaDeIaru());
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '2026-02' } });
    await screen.findByRole('heading', { name: 'Iaru Speroni' });

    await usuario.click(volverALaLista());

    expect(router.state.location.search).toBe('?periodo=2026-02&solapa=liquidar');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('al volver al mes en que se eligió, "Volver a la lista" vuelve atrás sin duplicar la entrada', async () => {
    const { router, usuario } = abrirEnElTelefono(LIQUIDAR);
    await usuario.click(await filaDeIaru());
    for (const mes of ['2026-02', '2026-03']) {
      fireEvent.change(screen.getByLabelText('Mes'), { target: { value: mes } });
      await screen.findByRole('heading', { name: 'Iaru Speroni' });
    }

    await usuario.click(volverALaLista());

    expect(router.state.historyAction).toBe('POP');
    expect(router.state.location.search).toBe('?periodo=2026-03&solapa=liquidar');
  });

  it('entrando con el profesor en la dirección, "Volver a la lista" lo saca sin sumar historial', async () => {
    const { router, usuario } = abrirEnElTelefono(`${LIQUIDAR}&profesor=2`);

    await usuario.click(await screen.findByRole('button', { name: 'Volver a la lista' }));

    expect(router.state.location.search).toBe('?periodo=2026-03&solapa=liquidar');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('el buscador no toma el foco, para no abrir el teclado', async () => {
    abrirEnElTelefono(LIQUIDAR);

    expect(await screen.findByRole('textbox', { name: 'Buscar profesor' })).not.toHaveFocus();
  });

  it('el título conserva su texto y "mes en curso" se ve junto al selector', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-15T15:00:00Z'));
    abrirEnElTelefono('/liquidaciones?periodo=2026-03');

    await screen.findByRole('group', { name: 'Asistencias' });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Liquidaciones de marzo de 2026mes en curso');
    expect(screen.getAllByText('mes en curso')).toHaveLength(2);
  });
});

describe('Resumen', () => {
  it('si no hay mes anterior con qué comparar, lo dice una sola vez', async () => {
    abrir('/liquidaciones?periodo=2026-03');

    expect(await screen.findByText('Sin datos del mes anterior para comparar.')).toBeInTheDocument();
    expect(screen.queryByText('contra el mes anterior', { exact: false, selector: 'p' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Ingresos cobrados' })).queryByText('—')).not.toBeInTheDocument();
  });

  it('la actividad diaria dice hasta dónde llegan las barras y la línea', async () => {
    abrir('/liquidaciones?periodo=2026-03');

    const actividad = within(await screen.findByRole('region', { name: 'Actividad diaria' }));

    expect(actividad.getByText('máximo 4 asistencias')).toBeInTheDocument();
    expect(actividad.getByText('máximo $6.700 cobrados')).toBeInTheDocument();
  });

  it('con una sola asistencia en el mejor día lo dice en singular', async () => {
    abrir('/liquidaciones?periodo=2026-03', { ...TABLERO, porDia: [{ fecha: '2026-03-01', asistencias: 1, cobrado: 0 }] });

    expect(await screen.findByText('máximo 1 asistencia')).toBeInTheDocument();
  });

  it('el gráfico de sueldos dice que el máximo es un sueldo', async () => {
    abrir('/liquidaciones?periodo=2026-03&solapa=estadisticas&profesor=2');

    expect(await screen.findByText('máximo $0 de sueldo')).toBeInTheDocument();
  });

  it('sin profesores, el ranking lo dice', async () => {
    abrir('/liquidaciones?periodo=2026-03', { ...TABLERO, profesores: [] });

    const ranking = within(await screen.findByRole('region', { name: 'Ranking de profesores' }));

    await waitFor(() => expect(ranking.getByText('No hay profesores en este mes.')).toBeInTheDocument());
    expect(ranking.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('foco después de avanzar la liquidación', () => {
  const liquidacion = { id: 70, profesorId: 2, periodo: '2026-03', monto: 4000, pagadoEn: null };
  const pagada = { ...liquidacion, pagadoEn: '2026-04-02T15:00:00.000Z' };
  const con = (datos: typeof liquidacion | typeof pagada): TableroDelMes => ({
    ...TABLERO,
    profesores: [{ ...TABLERO.profesores[0]!, liquidacion: datos }],
  });
  const titulo = () => screen.getByRole('heading', { name: 'Iaru Speroni' });

  it('después de "Cerrar liquidación" queda en el título del detalle', async () => {
    const { usuario } = abrir(`${LIQUIDAR}&profesor=2`);
    servidor.use(
      http.post('/api/liquidaciones', () => {
        servidor.use(http.get('/api/tablero', () => HttpResponse.json(con(liquidacion))));
        return HttpResponse.json(liquidacion, { status: 201 });
      }),
    );

    await usuario.click(await screen.findByRole('button', { name: 'Cerrar liquidación' }));
    await usuario.click(
      within(screen.getByRole('dialog', { name: 'Cerrar liquidación' })).getByRole('button', { name: 'Cerrar liquidación' }),
    );

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(titulo()).toHaveFocus());
  });

  it('después de "Marcar como pagada" queda en el título del detalle', async () => {
    const { usuario } = abrir(`${LIQUIDAR}&profesor=2`, con(liquidacion));
    servidor.use(
      http.post('/api/liquidaciones/70/pagar', () => {
        servidor.use(http.get('/api/tablero', () => HttpResponse.json(con(pagada))));
        return HttpResponse.json(pagada);
      }),
    );

    await usuario.click(await screen.findByRole('button', { name: 'Marcar como pagada' }));

    await waitFor(() => expect(titulo()).toHaveFocus());
  });

  it('al abrir un detalle el título no toma el foco', async () => {
    abrir(`${LIQUIDAR}&profesor=2`, con(liquidacion));

    await screen.findByRole('button', { name: 'Marcar como pagada' });

    expect(titulo()).not.toHaveFocus();
  });
});
