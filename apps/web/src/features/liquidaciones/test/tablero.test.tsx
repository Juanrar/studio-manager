import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Indicadores, TableroDelMes, TableroDelProfesor } from '@studio/shared';
import { ADMIN, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';
import { celdasDe } from '../../../../test/tabla.ts';

const ERIK = { id: 1, nombre: 'Erik', apellido: 'Zapata' };
const IARU = { id: 2, nombre: 'Iaru', apellido: 'Speroni' };
const MALENA = { id: 3, nombre: 'Malena', apellido: 'Rosas' };

const INDICADORES_DE_FEBRERO: Indicadores = {
  ingresos: 5000,
  sueldos: 6950,
  leQuedaAlEstudio: -1950,
  asistencias: 8,
  alumnosActivos: 8,
  alumnosNuevos: 0,
  clasesPerdidas: 4,
  valorPerdido: 2000,
};

const TABLERO_DE_MARZO: TableroDelMes = {
  periodo: '2026-03',
  actual: {
    ingresos: 6700,
    sueldos: 6950,
    leQuedaAlEstudio: -250,
    asistencias: 10,
    alumnosActivos: 8,
    alumnosNuevos: 3,
    clasesPerdidas: 2,
    valorPerdido: 1000,
  },
  anterior: INDICADORES_DE_FEBRERO,
  porDia: [
    { fecha: '2026-03-01', asistencias: 4, cobrado: 0 },
    { fecha: '2026-03-02', asistencias: 2, cobrado: 6700 },
    { fecha: '2026-03-03', asistencias: 0, cobrado: 0 },
  ],
  ingresosPorMedio: [
    { medio: 'efectivo', cantidad: 1, total: 1500 },
    { medio: 'transferencia', cantidad: 1, total: 5200 },
  ],
  profesores: [
    {
      profesor: IARU,
      asistencias: 5,
      asistenciasMesAnterior: 4,
      montoCalculado: 4000,
      liquidacion: { id: 70, profesorId: 2, periodo: '2026-03', monto: 3600, pagadoEn: null },
    },
    { profesor: ERIK, asistencias: 3, asistenciasMesAnterior: 0, montoCalculado: 2050, liquidacion: null },
    {
      profesor: MALENA,
      asistencias: 2,
      asistenciasMesAnterior: 4,
      montoCalculado: 1300,
      liquidacion: { id: 71, profesorId: 3, periodo: '2026-03', monto: 1300, pagadoEn: '2026-04-02T15:00:00.000Z' },
    },
  ],
  alumnosPorEstado: { vigente: 3, por_vencer: 1, vencido: 1, sin_clases: 1, sin_pack: 2 },
};

function marzo(tablero: TableroDelMes = TABLERO_DE_MARZO) {
  conSesion(ADMIN);
  servidor.use(http.get('/api/tablero', () => HttpResponse.json(tablero)));
  return renderizarEn('/liquidaciones?periodo=2026-03');
}

function fichaDeIaru(periodo: string): TableroDelProfesor {
  return {
    periodo,
    profesor: { ...IARU, aliasCbu: null, porcentajeBp: 5000 },
    liquidacion: null,
    montoCalculado: 0,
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
}

function porcionesDe(ingresos: HTMLElement) {
  const dona = within(ingresos).getByRole('group', { name: 'Ingresos por medio de pago' });
  return [...dona.querySelectorAll('circle.grafico-porcion')].map((porcion) => [
    porcion.getAttribute('aria-label'),
    porcion.getAttribute('stroke'),
  ]);
}

function renglonesDe(ingresos: HTMLElement) {
  const lista = within(ingresos).getByRole('list', { name: 'Ingresos por medio de pago' });
  return within(lista)
    .getAllByRole('listitem')
    .map((renglon) => [...renglon.children].filter((parte) => !parte.hasAttribute('aria-hidden')).map((parte) => parte.textContent));
}

function indicador(nombre: string) {
  return within(screen.getByRole('group', { name: nombre }));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('/liquidaciones', () => {
  it('muestra los indicadores con su variación contra el mes anterior', async () => {
    marzo();

    await screen.findByRole('group', { name: 'Ingresos cobrados' });
    expect(indicador('Ingresos cobrados').getByText('$6.700')).toBeInTheDocument();
    expect(indicador('Ingresos cobrados').getByText('+34%')).toBeInTheDocument();
    expect(indicador('Sueldos del mes').getByText('$6.950')).toBeInTheDocument();
    expect(indicador('Sueldos del mes').getByText('0%')).toBeInTheDocument();
    expect(indicador('Asistencias').getByText('10')).toBeInTheDocument();
    expect(indicador('Asistencias').getByText('+25%')).toBeInTheDocument();
    expect(indicador('Alumnos activos').getByText('8')).toBeInTheDocument();
    expect(indicador('Alumnos activos').getByText('0%')).toBeInTheDocument();
    expect(indicador('Alumnos nuevos').getByText('3')).toBeInTheDocument();
    expect(indicador('Alumnos nuevos').getByText('—')).toBeInTheDocument();
    expect(indicador('Clases que se perdieron').getByText('2')).toBeInTheDocument();
    expect(indicador('Clases que se perdieron').getByText('-50%')).toBeInTheDocument();
    expect(indicador('Clases que se perdieron').getByText('$1.000 sin usar')).toBeInTheDocument();
  });

  it('muestra en rojo lo que le queda al estudio cuando es negativo', async () => {
    marzo();

    await screen.findByRole('group', { name: 'Le queda al estudio' });
    expect(indicador('Le queda al estudio').getByText('-$250')).toHaveClass('text-red-700');
    expect(indicador('Le queda al estudio').getByText('+87%')).toBeInTheDocument();
    expect(indicador('Ingresos cobrados').getByText('$6.700')).not.toHaveClass('text-red-700');
  });

  it('muestra los ingresos en una dona con una porción por medio y la lista de medios debajo', async () => {
    marzo({
      ...TABLERO_DE_MARZO,
      ingresosPorMedio: [
        { medio: 'otro', cantidad: 2, total: 1500 },
        { medio: 'transferencia', cantidad: 3, total: 5200 },
        { medio: 'efectivo', cantidad: 4, total: 9600 },
      ],
    });

    const ingresos = await screen.findByRole('region', { name: 'Ingresos del mes' });
    expect(porcionesDe(ingresos)).toEqual([
      ['Efectivo: $9.600, 59%', 'var(--color-serie-verde)'],
      ['Transferencia: $5.200, 32%', 'var(--color-acento)'],
      ['Otro: $1.500, 9%', 'var(--color-apagado)'],
    ]);
    expect([...within(ingresos).getByRole('status').children].map((linea) => linea.textContent)).toEqual([
      'Total',
      '$16,3k',
    ]);
    expect(renglonesDe(ingresos)).toEqual([
      ['Efectivo · 4 pagos', '$9.600', '59%'],
      ['Transferencia · 3 pagos', '$5.200', '32%'],
      ['Otro · 2 pagos', '$1.500', '9%'],
    ]);
  });

  it('un medio con un solo pago dice "1 pago"', async () => {
    marzo({
      ...TABLERO_DE_MARZO,
      ingresosPorMedio: [
        { medio: 'mercado_pago', cantidad: 1, total: 1500 },
        { medio: 'efectivo', cantidad: 2, total: 4500 },
      ],
    });

    const ingresos = await screen.findByRole('region', { name: 'Ingresos del mes' });
    expect(renglonesDe(ingresos)).toEqual([
      ['Efectivo · 2 pagos', '$4.500', '75%'],
      ['Mercado Pago · 1 pago', '$1.500', '25%'],
    ]);
    expect(porcionesDe(ingresos)).toEqual([
      ['Efectivo: $4.500, 75%', 'var(--color-serie-verde)'],
      ['Mercado Pago: $1.500, 25%', 'var(--color-serie-ambar)'],
    ]);
  });

  it('sin cobros en el mes lo dice y no dibuja la dona', async () => {
    marzo({
      ...TABLERO_DE_MARZO,
      ingresosPorMedio: [{ medio: 'efectivo', cantidad: 0, total: 0 }],
    });

    const ingresos = await screen.findByRole('region', { name: 'Ingresos del mes' });
    expect(within(ingresos).getByText('No hubo cobros en este mes.')).toBeInTheDocument();
    expect(within(ingresos).queryByRole('group')).not.toBeInTheDocument();
    expect(within(ingresos).queryByRole('list')).not.toBeInTheDocument();
  });

  it('muestra el ranking en el orden que manda la API, sin estado, botones ni enlaces', async () => {
    marzo();

    const ranking = await screen.findByRole('region', { name: 'Ranking de profesores' });
    expect(within(ranking).getAllByRole('columnheader').map((columna) => columna.textContent)).toEqual([
      'Profesor',
      'Asistencias',
      'Contra el mes anterior',
      'Sueldo',
    ]);
    const filas = within(ranking).getAllByRole('row').slice(1);
    expect(filas.map(celdasDe)).toEqual([
      ['Speroni, Iaru', '5', '+25%', '$3.600Calculado hoy: $4.000'],
      ['Zapata, Erik', '3', '—', '$2.050'],
      ['Rosas, Malena', '2', '-50%', '$1.300'],
    ]);
    expect(within(ranking).queryByRole('button')).not.toBeInTheDocument();
    expect(within(ranking).queryByRole('link')).not.toBeInTheDocument();
  });

  it('muestra el estado de los alumnos con el total y cuatro números, juntando vencidos y sin clases', async () => {
    marzo();

    const estado = await screen.findByRole('region', { name: 'Alumnos activos hoy: 8' });
    expect(within(estado).getAllByRole('group').map((recuadro) => recuadro.textContent)).toEqual([
      'Al día3',
      'Por vencer1',
      'Sin renovar2',
      'Sin pack2',
    ]);
  });

  it('dibuja la actividad diaria con las asistencias y lo cobrado en el nombre de cada barra', async () => {
    marzo();

    const actividad = await screen.findByRole('region', { name: 'Actividad diaria' });
    expect(within(actividad).getByLabelText('1 mar: 4 asistencias, $0 cobrados')).toBeInTheDocument();
    expect(within(actividad).getByLabelText('2 mar: 2 asistencias, $6.700 cobrados')).toBeInTheDocument();
  });

  it('pide el tablero del período elegido', async () => {
    let periodoPedido: string | null = null;
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/tablero', ({ request }) => {
        periodoPedido = new URL(request.url).searchParams.get('periodo');
        return HttpResponse.json(TABLERO_DE_MARZO);
      }),
    );
    renderizarEn('/liquidaciones?periodo=2026-03');

    await screen.findByRole('group', { name: 'Asistencias' });
    expect(periodoPedido).toBe('2026-03');
  });

  it('sin período en la dirección, el Resumen muestra el mes en curso', async () => {
    let periodoPedido: string | null = null;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-15T15:00:00Z'));
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/tablero', ({ request }) => {
        periodoPedido = new URL(request.url).searchParams.get('periodo');
        return HttpResponse.json(TABLERO_DE_MARZO);
      }),
    );
    renderizarEn('/liquidaciones');

    await screen.findByRole('group', { name: 'Asistencias' });
    expect(periodoPedido).toBe('2026-03');
    expect(screen.getByLabelText('Mes')).toHaveValue('2026-03');
  });

  it('sin período en la dirección, Liquidar muestra el mes anterior', async () => {
    let periodoPedido: string | null = null;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-15T15:00:00Z'));
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/tablero', ({ request }) => {
        periodoPedido = new URL(request.url).searchParams.get('periodo');
        return HttpResponse.json(TABLERO_DE_MARZO);
      }),
    );
    renderizarEn('/liquidaciones?solapa=liquidar');

    await waitFor(() => expect(periodoPedido).toBe('2026-02'));
    expect(screen.getByLabelText('Mes')).toHaveValue('2026-02');
  });

  it.each(['2026', '', '2026-13', '0020-11'])(
    'con periodo=%s en la dirección, muestra el mes por defecto y el menú',
    async (periodoMalFormado) => {
      const periodosPedidos: (string | null)[] = [];
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-15T15:00:00Z'));
      conSesion(ADMIN);
      servidor.use(
        http.get('/api/tablero', ({ request }) => {
          periodosPedidos.push(new URL(request.url).searchParams.get('periodo'));
          return HttpResponse.json(TABLERO_DE_MARZO);
        }),
      );
      renderizarEn(`/liquidaciones?periodo=${periodoMalFormado}`);

      await screen.findByRole('group', { name: 'Asistencias' });
      expect(periodosPedidos).toEqual(['2026-03']);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Liquidaciones de marzo de 2026mes en curso');
      expect(screen.getByLabelText('Mes')).toHaveValue('2026-03');
      expect(
        within(screen.getByRole('navigation', { name: 'Menú' }))
          .getAllByRole('link')
          .map((enlace) => enlace.textContent),
      ).toEqual(['Agenda', 'Grilla', 'Alumnos', 'Asistente', 'Packs', 'Profesores', 'Horarios', 'Usuarios', 'Liquidaciones']);
    },
  );

  it('marca "mes en curso" cuando el período es el mes de hoy', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-15T15:00:00Z'));
    marzo();

    await screen.findByRole('group', { name: 'Asistencias' });
    expect(screen.getByText('mes en curso')).toBeInTheDocument();
  });

  it('no marca "mes en curso" en un mes cerrado', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-04-15T15:00:00Z'));
    marzo();

    await screen.findByRole('group', { name: 'Asistencias' });
    expect(screen.queryByText('mes en curso')).not.toBeInTheDocument();
  });

  it('dibuja las tres solapas con Resumen elegida', async () => {
    marzo();

    const solapas = await screen.findAllByRole('tab');
    expect(solapas.map((solapa) => solapa.textContent)).toEqual(['Resumen', 'Liquidar', 'Estadísticas']);
    expect(solapas.map((solapa) => solapa.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
  });

  it('cambiar de solapa escribe solapa en la dirección y conserva período y profesor', async () => {
    conSesion(ADMIN);
    servidor.use(http.get('/api/tablero', () => HttpResponse.json(TABLERO_DE_MARZO)));
    const { router, usuario } = renderizarEn('/liquidaciones?periodo=2026-03&profesor=2');

    await usuario.click(await screen.findByRole('tab', { name: 'Estadísticas' }));

    expect(router.state.location.search).toBe('?periodo=2026-03&profesor=2&solapa=estadisticas');
    expect(screen.getByRole('tab', { name: 'Estadísticas' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('region', { name: 'Ranking de profesores' })).not.toBeInTheDocument();
  });

  it('cambiar el mes conserva la solapa y el profesor y pide sus datos del mes nuevo', async () => {
    const periodosDelProfesor: (string | null)[] = [];
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/tablero', () => HttpResponse.json(TABLERO_DE_MARZO)),
      http.get('/api/tablero/profesores/2', ({ request }) => {
        const periodo = new URL(request.url).searchParams.get('periodo');
        periodosDelProfesor.push(periodo);
        return HttpResponse.json(fichaDeIaru(periodo ?? ''));
      }),
    );
    const { router } = renderizarEn('/liquidaciones?periodo=2026-03&solapa=liquidar&profesor=2');

    await screen.findByRole('heading', { name: 'Iaru Speroni' });
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '2026-02' } });

    await waitFor(() => expect(router.state.location.search).toBe('?periodo=2026-02&solapa=liquidar&profesor=2'));
    await waitFor(() => expect(periodosDelProfesor).toEqual(['2026-03', '2026-02']));
  });

  it('los valores que manda el selector al tipear el año no cambian la dirección ni piden el tablero', async () => {
    const periodosPedidos: (string | null)[] = [];
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/tablero', ({ request }) => {
        periodosPedidos.push(new URL(request.url).searchParams.get('periodo'));
        return HttpResponse.json(TABLERO_DE_MARZO);
      }),
    );
    const { router } = renderizarEn('/liquidaciones?periodo=2026-03');
    await screen.findByRole('group', { name: 'Asistencias' });
    const selector = screen.getByLabelText('Mes');

    for (const valor of ['0002-11', '0020-11', '0202-11']) {
      fireEvent.change(selector, { target: { value: valor } });
      expect(router.state.location.search).toBe('?periodo=2026-03');
      expect(selector).toHaveValue(valor);
    }
    expect(periodosPedidos).toEqual(['2026-03']);

    fireEvent.change(selector, { target: { value: '2025-11' } });

    await waitFor(() => expect(router.state.location.search).toBe('?periodo=2025-11'));
    expect(router.state.historyAction).toBe('REPLACE');
    await waitFor(() => expect(periodosPedidos).toEqual(['2026-03', '2025-11']));
    expect(selector).toHaveValue('2025-11');
  });

  it.each(['', '0202-11'])('al salir del selector con "%s" escrito, vuelve a mostrar el mes de la pantalla', async (valor) => {
    conSesion(ADMIN);
    servidor.use(http.get('/api/tablero', () => HttpResponse.json(TABLERO_DE_MARZO)));
    const { router } = renderizarEn('/liquidaciones?periodo=2026-03');
    await screen.findByRole('group', { name: 'Asistencias' });
    const selector = screen.getByLabelText('Mes');

    selector.focus();
    fireEvent.change(selector, { target: { value: valor } });
    fireEvent.blur(selector);

    expect(selector).toHaveValue('2026-03');
    expect(router.state.location.search).toBe('?periodo=2026-03');
  });

  it('cambiar de solapa con un año a medio escribir deja en el selector el mes de la pantalla', async () => {
    conSesion(ADMIN);
    servidor.use(http.get('/api/tablero', () => HttpResponse.json(TABLERO_DE_MARZO)));
    const { router, usuario } = renderizarEn('/liquidaciones?periodo=2026-03');
    await screen.findByRole('group', { name: 'Asistencias' });
    const selector = screen.getByLabelText('Mes');

    selector.focus();
    fireEvent.change(selector, { target: { value: '0020-11' } });
    await usuario.click(screen.getByRole('tab', { name: 'Liquidar' }));

    expect(router.state.location.search).toBe('?periodo=2026-03&solapa=liquidar');
    expect(selector).toHaveValue('2026-03');
  });

  it('si la dirección cambia de mes sin pasar por el selector, el selector muestra el mes nuevo', async () => {
    conSesion(ADMIN);
    servidor.use(http.get('/api/tablero', () => HttpResponse.json(TABLERO_DE_MARZO)));
    const { router } = renderizarEn('/liquidaciones?periodo=2026-03');
    await screen.findByRole('group', { name: 'Asistencias' });

    await act(() => router.navigate('/liquidaciones?periodo=2025-10'));

    expect(screen.getByLabelText('Mes')).toHaveValue('2025-10');
  });

  it('una solapa desconocida muestra Resumen', async () => {
    conSesion(ADMIN);
    servidor.use(http.get('/api/tablero', () => HttpResponse.json(TABLERO_DE_MARZO)));
    renderizarEn('/liquidaciones?periodo=2026-03&solapa=otra');

    await screen.findByRole('region', { name: 'Ranking de profesores' });
    expect(screen.getByRole('tab', { name: 'Resumen' })).toHaveAttribute('aria-selected', 'true');
  });
});
