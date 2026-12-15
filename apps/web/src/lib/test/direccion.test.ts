import { describe, expect, it } from 'vitest';
import { fechaValida, periodoValido } from '../direccion.ts';

describe('fechaValida', () => {
  it('devuelve la fecha cuando pasa fechaDiaSchema', () => {
    expect(['2026-03-11', '1900-01-01', '2200-12-31'].map(fechaValida)).toEqual([
      '2026-03-11',
      '1900-01-01',
      '2200-12-31',
    ]);
  });

  it('cuenta como ausente una fecha que no existe, mal formada, vacía, fuera de rango o que no está', () => {
    expect(['2026-02-30', 'hola', '', '0099-12-31', '2201-01-01', null].map(fechaValida)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe('periodoValido', () => {
  it('devuelve el período cuando pasa periodoSchema', () => {
    expect(['2026-03', '1900-01', '2200-12'].map(periodoValido)).toEqual(['2026-03', '1900-01', '2200-12']);
  });

  it('cuenta como ausente un período mal formado, vacío, fuera de rango o que no está', () => {
    expect(['2026', '', '2026-13', '0020-11', '2201-01', null].map(periodoValido)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});
