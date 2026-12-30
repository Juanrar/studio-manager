import { describe, expect, it } from 'vitest';
import { colorDeNombre } from '../../components/ui/index.tsx';
import { colorDeEstilo } from '../colorDeEstilo.ts';

const ESTILOS_DEL_ESTUDIO = [
  'Bachata',
  'Clásico',
  'Contemporáneo',
  'Dancehall',
  'Folklore',
  'Heels',
  'Hip-Hop',
  'Jazz',
  'Reggaetón',
  'Salsa',
  'Stretching',
  'Tango',
  'Urbano',
];

describe('colorDeEstilo', () => {
  it('da un color distinto a cada uno de los 13 estilos del estudio', () => {
    expect(new Set(ESTILOS_DEL_ESTUDIO.map(colorDeEstilo)).size).toBe(13);
  });

  it('da a cada estilo del estudio su color', () => {
    expect(ESTILOS_DEL_ESTUDIO.map(colorDeEstilo)).toEqual([
      '#3e63dd',
      '#00a2c7',
      '#d6409f',
      '#d9a400',
      '#30a46c',
      '#8e4ec6',
      '#978365',
      '#0090ff',
      '#73a300',
      '#e5484d',
      '#f76b15',
      '#8c1d40',
      '#5f6b7a',
    ]);
  });

  it('no distingue tildes, mayúsculas, espacios ni guiones', () => {
    expect(['HIP HOP', 'hiphop', ' Hip - Hop ', 'REGGAETON', 'clasico'].map(colorDeEstilo)).toEqual([
      '#978365',
      '#978365',
      '#978365',
      '#73a300',
      '#00a2c7',
    ]);
  });

  it('a un estilo que no conoce le da el color que sale de su nombre', () => {
    expect(['Zumba', 'constructor'].map(colorDeEstilo)).toEqual(['Zumba', 'constructor'].map(colorDeNombre));
  });
});
