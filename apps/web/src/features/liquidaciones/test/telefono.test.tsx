import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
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
    const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }).format(Date.now());
    abrirEnElTelefono(`/liquidaciones?periodo=${hoy.slice(0, 7)}`);

    await screen.findByRole('group', { name: 'Asistencias' });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^Liquidaciones de \p{L}+ de \d{4}mes en curso$/u);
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

    expect(actividad.getByText('máximo 4')).toBeInTheDocument();
    expect(actividad.getByText('máximo $6.700')).toBeInTheDocument();
  });

  it('sin profesores, el ranking lo dice', async () => {
    abrir('/liquidaciones?periodo=2026-03', { ...TABLERO, profesores: [] });

    const ranking = within(await screen.findByRole('region', { name: 'Ranking de profesores' }));

    await waitFor(() => expect(ranking.getByText('No hay profesores en este mes.')).toBeInTheDocument());
    expect(ranking.queryByRole('table')).not.toBeInTheDocument();
  });
});
