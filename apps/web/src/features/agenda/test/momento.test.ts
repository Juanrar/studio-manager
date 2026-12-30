import { describe, expect, it } from 'vitest';
import { unaClase } from '../../../../test/datos.ts';
import { claseDestacada, cuandoEs, nombreDeClase, situacionDe } from '../momento.ts';

const BALLET = unaClase({ id: 1, horaInicio: '16:00', horaFin: '17:00' });
const JAZZ_CANCELADO = unaClase({ id: 2, horaInicio: '17:00', horaFin: '18:00', estado: 'cancelada' });
const SALSA = unaClase({ id: 3, horaInicio: '18:00', horaFin: '19:30' });
const TANGO = unaClase({ id: 4, horaInicio: '18:00', horaFin: '19:00' });
const HIPHOP = unaClase({ id: 5, horaInicio: '20:00', horaFin: '21:00' });
const DEL_DIA = [BALLET, JAZZ_CANCELADO, SALSA, TANGO, HIPHOP];

describe('claseDestacada', () => {
  it.each([
    ['antes de la primera', '09:00', 1],
    ['con una en curso, aunque haya otras por venir', '16:30', 1],
    ['en el minuto en que empieza', '18:00', 3],
    ['con la cancelada en horario, saltea a la que sigue', '17:30', 3],
    ['en el minuto en que termina, pasa a la siguiente', '19:30', 5],
  ])('%s', (_caso, hora, id) => {
    expect(claseDestacada(DEL_DIA, hora)?.id).toBe(id);
  });

  it('al terminar la última no destaca ninguna', () => {
    expect(claseDestacada(DEL_DIA, '21:00')).toBeNull();
  });

  it('con solo una cancelada no destaca ninguna', () => {
    expect(claseDestacada([JAZZ_CANCELADO], '09:00')).toBeNull();
  });
});

describe('cuandoEs', () => {
  it.each([
    ['15:20', 'Empieza en 40 min'],
    ['14:50', 'Empieza en 1 h 10 min'],
    ['14:00', 'Empieza en 2 h'],
    ['16:00', 'En curso, queda 1 h'],
    ['16:20', 'En curso, quedan 40 min'],
    ['16:59', 'En curso, queda 1 min'],
  ])('a las %s', (hora, texto) => {
    expect(cuandoEs(BALLET, hora)).toBe(texto);
  });
});

describe('situacionDe', () => {
  it('antes de la primera, la que sigue es próxima y el resto programada', () => {
    expect(DEL_DIA.map((clase) => situacionDe(clase, DEL_DIA, '09:00'))).toEqual([
      'próxima',
      'cancelada',
      'programada',
      'programada',
      'programada',
    ]);
  });

  it('la que termina justo ahora está terminada y las dos que siguen a la misma hora son próximas', () => {
    expect(DEL_DIA.map((clase) => situacionDe(clase, DEL_DIA, '17:00'))).toEqual([
      'terminada',
      'cancelada',
      'próxima',
      'próxima',
      'programada',
    ]);
  });

  it('las que están en horario están en curso', () => {
    expect(DEL_DIA.map((clase) => situacionDe(clase, DEL_DIA, '18:00'))).toEqual([
      'terminada',
      'cancelada',
      'en curso',
      'en curso',
      'próxima',
    ]);
  });
});

describe('nombreDeClase', () => {
  it('une el estilo con el nivel en minúscula', () => {
    expect(nombreDeClase(unaClase({ estilo: 'Salsa', nivel: 'Intermedio' }))).toBe('Salsa intermedio');
  });

  it('sin nivel es el estilo solo', () => {
    expect(nombreDeClase(unaClase({ estilo: 'Ballet', nivel: null }))).toBe('Ballet');
  });
});
