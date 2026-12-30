import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvisoDeCambio } from '../AvisoDeCambio.tsx';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AvisoDeCambio', () => {
  it.each(['cambio', 'error'] as const)('un aviso de %s se cierra solo a los 8 segundos, aunque se vuelva a dibujar', (tipo) => {
    const alCerrar = vi.fn();
    const { rerender } = render(<AvisoDeCambio id={7} aviso={{ tipo, texto: 'Salsa cambia' }} ocupado={false} alCerrar={alCerrar} />);

    vi.advanceTimersByTime(5000);
    rerender(<AvisoDeCambio id={7} aviso={{ tipo, texto: 'Salsa cambia' }} ocupado alCerrar={alCerrar} />);
    vi.advanceTimersByTime(2999);
    expect(alCerrar).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(alCerrar.mock.calls).toEqual([[7]]);
  });
});
