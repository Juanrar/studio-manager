import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Barras, BarrasConLinea, Dona } from '../Graficos.tsx';

const DATOS = [
  { etiqueta: '1 mar', barra: 4, linea: 0 },
  { etiqueta: '2 mar', barra: 2, linea: 3000 },
  { etiqueta: '3 mar', barra: 0, linea: 1500 },
];

function dibujarBarras() {
  render(
    <BarrasConLinea
      etiqueta="Actividad por día"
      datos={DATOS}
      unidadBarra="asistencias"
      textoLinea={(valor) => `$${valor} cobrados`}
    />,
  );
}

describe('BarrasConLinea', () => {
  it('dibuja una barra por dato con las asistencias y lo cobrado en su nombre accesible', () => {
    dibujarBarras();

    expect(screen.getByRole('group', { name: 'Actividad por día' })).toBeInTheDocument();
    expect(screen.getByLabelText('1 mar: 4 asistencias, $0 cobrados')).toBeInTheDocument();
    expect(screen.getByLabelText('2 mar: 2 asistencias, $3000 cobrados')).toBeInTheDocument();
    expect(screen.getByLabelText('3 mar: 0 asistencias, $1500 cobrados')).toBeInTheDocument();
  });

  it('escala las barras al máximo y deja en 0 la del día sin asistencias', () => {
    dibujarBarras();

    const alturas = ['1 mar: 4 asistencias, $0 cobrados', '2 mar: 2 asistencias, $3000 cobrados', '3 mar: 0 asistencias, $1500 cobrados'].map(
      (nombre) => screen.getByLabelText(nombre).getAttribute('height'),
    );
    expect(alturas).toEqual(['144', '72', '0']);
  });

  it('al pasar el cursor por un día muestra su detalle y resalta su barra, y al salir lo oculta', async () => {
    const usuario = userEvent.setup();
    dibujarBarras();
    const barra = screen.getByLabelText('2 mar: 2 asistencias, $3000 cobrados');

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    await usuario.hover(barra);

    const detalle = screen.getByRole('tooltip');
    expect([...detalle.children].map((linea) => linea.textContent)).toEqual(['2 mar', '2 asistencias', '$3000 cobrados']);
    expect(barra).toHaveClass('fill-acento');
    expect(screen.getByLabelText('1 mar: 4 asistencias, $0 cobrados')).toHaveClass('fill-acento/50');

    await usuario.unhover(barra);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    expect(barra).toHaveClass('fill-acento/50');
  });

  it('dibuja la línea fina con su propia escala y sin puntos', () => {
    const { container } = render(
      <BarrasConLinea
        etiqueta="Actividad por día"
        datos={DATOS}
        unidadBarra="asistencias"
        textoLinea={(valor) => `$${valor} cobrados`}
      />,
    );

    const linea = container.querySelector('polyline');
    expect(linea).toHaveAttribute('points', '100,152 300,8 500,80');
    expect(linea).toHaveAttribute('stroke-width', '1.5');
    expect(linea).toHaveAttribute('pathLength', '1');
    expect(linea).toHaveClass('grafico-trazo');
    expect(container.querySelectorAll('rect.grafico-barra')).toHaveLength(3);
    expect(container.querySelectorAll('circle')).toHaveLength(0);
  });

  it('con todo en 0 no produce alturas negativas ni NaN', () => {
    const { container } = render(
      <BarrasConLinea
        etiqueta="Vacío"
        datos={[{ etiqueta: '1 mar', barra: 0, linea: 0 }]}
        unidadBarra="asistencias"
        textoLinea={(valor) => `$${valor}`}
      />,
    );

    expect(container.querySelector('rect')).toHaveAttribute('height', '0');
    expect(container.querySelector('polyline')).toHaveAttribute('points', '300,152');
  });
});

describe('Barras', () => {
  it('dibuja una barra por dato con su valor en el nombre accesible y escala al máximo', () => {
    render(
      <Barras
        etiqueta="Sueldo por mes"
        datos={[
          { etiqueta: 'Enero 2026', barra: 1000 },
          { etiqueta: 'Febrero 2026', barra: 4000 },
          { etiqueta: 'Marzo 2026', barra: 0 },
        ]}
        textoBarra={(valor) => `$${valor}`}
      />,
    );

    expect(screen.getByRole('group', { name: 'Sueldo por mes' })).toBeInTheDocument();
    const alturas = ['Enero 2026: $1000', 'Febrero 2026: $4000', 'Marzo 2026: $0'].map((nombre) =>
      screen.getByLabelText(nombre).getAttribute('height'),
    );
    expect(alturas).toEqual(['36', '144', '0']);
  });

  it('al pasar el cursor por una barra muestra su detalle', async () => {
    const usuario = userEvent.setup();
    render(
      <Barras
        etiqueta="Sueldo por mes"
        datos={[
          { etiqueta: 'Enero 2026', barra: 1000 },
          { etiqueta: 'Febrero 2026', barra: 4000 },
        ]}
        textoBarra={(valor) => `$${valor}`}
      />,
    );

    await usuario.hover(screen.getByLabelText('Febrero 2026: $4000'));

    expect([...screen.getByRole('tooltip').children].map((linea) => linea.textContent)).toEqual(['Febrero 2026', '$4000']);
  });
});

const PORCIONES = [
  { nombre: 'Efectivo', valor: 9600, color: 'var(--color-exito-fondo)' },
  { nombre: 'Transferencia', valor: 4800, color: 'var(--color-acento)' },
  { nombre: 'Mercado Pago', valor: 1900, color: 'var(--color-aviso-fondo)' },
];

function dibujarDona() {
  return render(
    <Dona
      etiqueta="Ingresos por medio de pago"
      porciones={PORCIONES}
      textoMonto={(valor) => `$${valor}`}
      textoMontoCorto={(valor) => `$${valor / 1000}k`}
    />,
  );
}

function textoDelCentro() {
  return [...screen.getByRole('status').children].map((linea) => linea.textContent);
}

describe('Dona', () => {
  it('dibuja una porción por dato con su monto y su porcentaje, y el total en el centro', () => {
    const { container } = dibujarDona();

    expect(screen.getByRole('group', { name: 'Ingresos por medio de pago' })).toBeInTheDocument();
    expect(screen.getByLabelText('Efectivo: $9600, 59%')).toHaveAttribute('stroke', 'var(--color-exito-fondo)');
    expect(screen.getByLabelText('Transferencia: $4800, 29%')).toHaveAttribute('stroke', 'var(--color-acento)');
    expect(screen.getByLabelText('Mercado Pago: $1900, 12%')).toHaveAttribute('stroke', 'var(--color-aviso-fondo)');
    expect(container.querySelectorAll('circle.grafico-porcion')).toHaveLength(3);
    expect(textoDelCentro()).toEqual(['Total', '$16.3k']);
  });

  it('al pasar el mouse por una porción muestra su detalle en el centro y atenúa las demás, y al salir vuelve al total', async () => {
    const usuario = userEvent.setup();
    dibujarDona();
    const transferencia = screen.getByLabelText('Transferencia: $4800, 29%');

    await usuario.hover(transferencia);

    expect(textoDelCentro()).toEqual(['Transferencia', '$4.8k', '29%']);
    expect(transferencia).toHaveAttribute('opacity', '1');
    expect(screen.getByLabelText('Efectivo: $9600, 59%')).toHaveAttribute('opacity', '0.35');

    await usuario.unhover(transferencia);

    expect(textoDelCentro()).toEqual(['Total', '$16.3k']);
    expect(screen.getByLabelText('Efectivo: $9600, 59%')).toHaveAttribute('opacity', '1');
  });

  it('cada dona usa su propia máscara', () => {
    const { container } = render(
      <>
        <Dona etiqueta="Una" porciones={PORCIONES} textoMonto={String} textoMontoCorto={String} />
        <Dona etiqueta="Otra" porciones={PORCIONES} textoMonto={String} textoMontoCorto={String} />
      </>,
    );

    const ids = [...container.querySelectorAll('mask')].map((mascara) => mascara.id);
    const usos = [...container.querySelectorAll('g[mask]')].map((grupo) => grupo.getAttribute('mask'));
    expect(new Set(ids).size).toBe(2);
    expect(usos).toEqual(ids.map((id) => `url(#${id})`));
  });
});
