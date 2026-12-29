import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Flotante } from '../index.tsx';

function flotanteEn(anchoDeLaVentana: number, ancla: { left: number; right: number; top: number }, ancho: number) {
  vi.stubGlobal('innerWidth', anchoDeLaVentana);
  render(
    <Flotante ancla={ancla} ancho={ancho} etiqueta="Editor" alCerrar={() => {}}>
      contenido
    </Flotante>,
  );
  return screen.getByRole('dialog', { name: 'Editor' }).style;
}

describe('Flotante', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('crece desde el borde del ancla que tiene al lado', () => {
    const estilo = flotanteEn(1280, { left: 100, right: 200, top: 50 }, 260);

    expect([estilo.left, estilo.top, estilo.width, estilo.transformOrigin]).toEqual(['208px', '50px', '260px', '0px 0px']);
  });

  it('a la izquierda del ancla, crece desde su borde derecho', () => {
    const estilo = flotanteEn(390, { left: 330, right: 380, top: 120 }, 260);

    expect([estilo.left, estilo.transformOrigin]).toEqual(['62px', '260px 0px']);
  });

  it('más ancho que la pantalla, se achica y entra entero', () => {
    const estilo = flotanteEn(360, { left: 100, right: 200, top: 50 }, 380);

    expect([estilo.left, estilo.width, estilo.transformOrigin]).toEqual(['8px', '344px', '142px 0px']);
  });
});
