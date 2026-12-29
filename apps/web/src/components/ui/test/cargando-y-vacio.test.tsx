import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Boton, Cargando, Vacio } from '../index.tsx';

describe('Cargando', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('no aparece en una carga corta', () => {
    const { unmount } = render(<Cargando />);

    act(() => vi.advanceTimersByTime(299));

    expect(screen.queryByText('Cargando…')).not.toBeInTheDocument();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('aparece en una carga larga', () => {
    render(<Cargando />);

    act(() => vi.advanceTimersByTime(300));

    expect(screen.getByText('Cargando…')).toBeInTheDocument();
  });
});

describe('Vacio', () => {
  it('dice qué pasa y ofrece qué hacer', () => {
    render(
      <Vacio titulo="Todavía no hay packs" accion={<Boton>Nuevo pack</Boton>}>
        Creá el primero para poder cobrarlo.
      </Vacio>,
    );

    expect(screen.getByText('Todavía no hay packs')).toBeInTheDocument();
    expect(screen.getByText('Creá el primero para poder cobrarlo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo pack' })).toBeInTheDocument();
  });
});
