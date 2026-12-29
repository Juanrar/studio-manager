import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { celdasDe } from '../../../../test/tabla.ts';
import { Boton, Celda, CeldaDeAcciones, EnlaceDeFila, Fila, FilaConEnlace, Tabla } from '../index.tsx';

describe('Tabla en renglones', () => {
  it('conserva tabla, filas, celdas y encabezados con sus roles explícitos, y la etiqueta no entra en el texto', () => {
    render(
      <Tabla enRenglones columnas={['Pack', 'Clases', '']}>
        <Fila>
          <Celda>Pack x8</Celda>
          <Celda etiqueta="Clases">8</Celda>
          <CeldaDeAcciones>
            <Boton>Editar</Boton>
          </CeldaDeAcciones>
        </Fila>
      </Tabla>,
    );

    const tabla = screen.getByRole('table');
    const [encabezado, fila] = within(tabla).getAllByRole('row');
    expect(tabla).toHaveAttribute('role', 'table');
    expect(within(tabla).getAllByRole('rowgroup').map((grupo) => grupo.getAttribute('role'))).toEqual(['rowgroup', 'rowgroup']);
    expect(encabezado).toHaveAttribute('role', 'row');
    expect(fila).toHaveAttribute('role', 'row');
    expect(within(encabezado!).getAllByRole('columnheader').map((celda) => [celda.getAttribute('role'), celda.textContent])).toEqual([
      ['columnheader', 'Pack'],
      ['columnheader', 'Clases'],
      ['columnheader', ''],
    ]);
    expect(within(fila!).getAllByRole('cell').map((celda) => celda.getAttribute('role'))).toEqual(['cell', 'cell', 'cell']);
    expect(celdasDe(fila!)).toEqual(['Pack x8', '8', 'Editar']);
    expect(within(fila!).getAllByRole('cell')[1]).toHaveAttribute('data-etiqueta', 'Clases');
  });

  it('una fila con enlace también lleva su rol', () => {
    render(
      <MemoryRouter>
        <Tabla enRenglones columnas={['Nombre']}>
          <FilaConEnlace elegida={false}>
            <Celda>
              <EnlaceDeFila a="/alumnos/10" texto="García, Martina" />
            </Celda>
          </FilaConEnlace>
        </Tabla>
      </MemoryRouter>,
    );

    expect(screen.getByRole('row', { name: 'García, Martina' })).toHaveAttribute('role', 'row');
  });

  it('pasa a renglones según su lugar: cada corte es el ancho en rem que necesita como tabla', () => {
    render(
      <>
        <Tabla columnas={['Fija']}>{null}</Tabla>
        <Tabla enRenglones columnas={['Corta']}>{null}</Tabla>
        <Tabla enRenglones={56} columnas={['Larga']}>{null}</Tabla>
      </>,
    );

    expect(screen.getAllByRole('table').map((tabla) => tabla.closest('[data-corte]')?.getAttribute('data-corte') ?? null)).toEqual([
      null,
      '27',
      '56',
    ]);
  });
});
