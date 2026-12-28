import { describe, expect, it } from 'vitest';
import { AHORA } from '../../../../test/app.ts';
import { DemasiadosIntentosError } from '../../../lib/errores.ts';
import { crearContadorDeIntentos, type ContadorDeIntentos } from '../intentos-de-login.ts';

function anotar(contador: ContadorDeIntentos, email: string, existeElUsuario = false, veces = 1) {
  for (let intento = 0; intento < veces; intento += 1) {
    contador.anotar(email, { existeElUsuario, ahora: AHORA });
  }
}

function estaBloqueado(contador: ContadorDeIntentos, email: string, existeElUsuario = false): boolean {
  try {
    contador.anotar(email, { existeElUsuario, ahora: AHORA }).descontar();
    return false;
  } catch (error) {
    if (error instanceof DemasiadosIntentosError) return true;
    throw error;
  }
}

describe('el tope de emails guardados', () => {
  it('mandar emails de más no borra un bloqueo vigente', () => {
    const contador = crearContadorDeIntentos({ topeDeDesconocidos: 2 });
    anotar(contador, 'bloqueado@estudio.test', false, 10);
    anotar(contador, 'ana@estudio.test', true, 10);

    for (const email of ['a@x.test', 'b@x.test', 'c@x.test', 'd@x.test']) anotar(contador, email);

    expect(estaBloqueado(contador, 'bloqueado@estudio.test')).toBe(true);
    expect(estaBloqueado(contador, 'ana@estudio.test', true)).toBe(true);
  });

  it('con el tope lleno, un email nuevo desplaza a la cuenta sin bloquear más vieja', () => {
    const contador = crearContadorDeIntentos({ topeDeDesconocidos: 2 });
    anotar(contador, 'vieja@x.test', false, 9);
    anotar(contador, 'otra@x.test', false, 9);

    anotar(contador, 'nueva@x.test', false, 10);
    anotar(contador, 'otra@x.test');

    expect(estaBloqueado(contador, 'nueva@x.test')).toBe(true);
    expect(estaBloqueado(contador, 'otra@x.test')).toBe(true);
    anotar(contador, 'vieja@x.test');
    expect(estaBloqueado(contador, 'vieja@x.test')).toBe(false);
  });

  it('con el tope lleno de bloqueos, un email desconocido no se guarda y uno con usuario sí', () => {
    const contador = crearContadorDeIntentos({ topeDeDesconocidos: 1 });
    anotar(contador, 'bloqueado@x.test', false, 10);

    anotar(contador, 'sin-lugar@x.test', false, 11);
    anotar(contador, 'ana@estudio.test', true, 10);

    expect(estaBloqueado(contador, 'sin-lugar@x.test')).toBe(false);
    expect(estaBloqueado(contador, 'ana@estudio.test', true)).toBe(true);
    expect(estaBloqueado(contador, 'bloqueado@x.test')).toBe(true);
  });

  it('las cuentas vencidas dejan lugar', () => {
    const contador = crearContadorDeIntentos({ topeDeDesconocidos: 1 });
    anotar(contador, 'bloqueado@x.test', false, 10);
    const despues = new Date(AHORA.getTime() + 15 * 60 * 1000);

    for (let intento = 0; intento < 10; intento += 1) {
      contador.anotar('nueva@x.test', { existeElUsuario: false, ahora: despues });
    }

    expect(() => contador.anotar('nueva@x.test', { existeElUsuario: false, ahora: despues })).toThrow(
      DemasiadosIntentosError,
    );
  });
});

function aLos(minutos: number): Date {
  return new Date(AHORA.getTime() + minutos * 60 * 1000);
}

function esperaDe(contador: ContadorDeIntentos, email: string, ahora: Date): number | null {
  try {
    contador.anotar(email, { existeElUsuario: true, ahora }).descontar();
    return null;
  } catch (error) {
    if (error instanceof DemasiadosIntentosError) return error.segundosDeEspera;
    throw error;
  }
}

function bloquearA(contador: ContadorDeIntentos, email: string, ahora: Date): void {
  for (let intento = 0; intento < 10; intento += 1) {
    contador.anotar(email, { existeElUsuario: true, ahora });
  }
}

describe('el vencimiento', () => {
  it('una cuenta vencida no bloquea aunque haya otra vigente guardada antes', () => {
    const contador = crearContadorDeIntentos();
    bloquearA(contador, 'primera@estudio.test', aLos(10));
    bloquearA(contador, 'segunda@estudio.test', aLos(0));

    expect(esperaDe(contador, 'segunda@estudio.test', aLos(15))).toBeNull();
    expect(esperaDe(contador, 'primera@estudio.test', aLos(15))).toBe(600);
  });

  it('si el reloj retrocede, el bloqueo no pasa de 15 minutos', () => {
    const contador = crearContadorDeIntentos();
    bloquearA(contador, 'ana@estudio.test', aLos(0));

    expect(esperaDe(contador, 'ana@estudio.test', aLos(-60))).toBe(900);
    expect(esperaDe(contador, 'ana@estudio.test', aLos(-45))).toBeNull();
  });
});
