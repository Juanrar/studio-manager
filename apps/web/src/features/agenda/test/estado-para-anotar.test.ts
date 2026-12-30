import { describe, expect, it } from 'vitest';
import type { PagoActual } from '@studio/shared';
import { unAlumnoEnListado } from '../../../../test/datos.ts';
import { datoDeHomonimo, detalleSinClases, loBuscado, tieneClases, textoDelEstado } from '../estadoParaAnotar.ts';

describe('loBuscado', () => {
  it.each([
    ['  Ana   Paz ', 'Ana Paz'],
    ['Paz, Ana', 'Ana Paz'],
    ['De la Cruz, Ana María', 'Ana María De la Cruz'],
    ['Paz,', 'Paz'],
    ['30.111.222', '30111222'],
    ['Ana P.', 'Ana P.'],
  ])('"%s" se busca como "%s"', (texto, esperado) => {
    expect(loBuscado(texto)).toBe(esperado);
  });
});

function unPagoActual(datos: Partial<PagoActual> = {}): PagoActual {
  return { pack: 'Pack x8', cantidadClases: 8, clasesRestantes: 3, venceEl: '2026-03-31', ...datos };
}

const vigente = unAlumnoEnListado({ estadoPack: 'vigente', pagoActual: unPagoActual() });
const porVencerConUna = unAlumnoEnListado({ estadoPack: 'por_vencer', pagoActual: unPagoActual({ clasesRestantes: 1 }) });
const sinClases = unAlumnoEnListado({ estadoPack: 'sin_clases', pagoActual: unPagoActual({ clasesRestantes: 0 }) });
const vencidoConClases = unAlumnoEnListado({
  estadoPack: 'vencido',
  pagoActual: unPagoActual({ clasesRestantes: 2, venceEl: '2026-02-28' }),
});
const sinPack = unAlumnoEnListado({ estadoPack: 'sin_pack', pagoActual: null });

describe('estado del pack para anotar', () => {
  it('cada estado dice si tiene clases y da su texto para la búsqueda', () => {
    const estados = [vigente, porVencerConUna, sinClases, vencidoConClases, sinPack].map((alumno) => [
      tieneClases(alumno),
      textoDelEstado(alumno),
    ]);

    expect(estados).toEqual([
      [true, 'Pack x8 · quedan 3'],
      [true, 'Pack x8 · queda 1'],
      [false, 'Sin clases'],
      [false, 'Pack vencido'],
      [false, 'Sin pack'],
    ]);
  });

  it('a quien no tiene clases, la ficha de cobro le dice por qué', () => {
    const usoSuClaseSuelta = unAlumnoEnListado({
      estadoPack: 'sin_clases',
      pagoActual: unPagoActual({ pack: 'Clase suelta', cantidadClases: 1, clasesRestantes: 0 }),
    });

    expect([sinClases, usoSuClaseSuelta, vencidoConClases, sinPack].map(detalleSinClases)).toEqual([
      'Usó las 8 clases de su Pack x8.',
      'Usó su Clase suelta.',
      'Su Pack x8 venció el 28/02/2026.',
      'No compró ningún pack todavía.',
    ]);
  });

  it('a quien comparte nombre y apellido, sin mirar tildes ni mayúsculas, lo distingue su DNI o su teléfono', () => {
    const conDni = unAlumnoEnListado({ id: 1, nombre: 'José', apellido: 'Pérez', dni: '30111222', telefono: '11 4444-0000' });
    const conTelefono = unAlumnoEnListado({ id: 2, nombre: 'JOSE', apellido: 'perez', dni: null, telefono: '11 5555-0000' });
    const sinNada = unAlumnoEnListado({ id: 3, nombre: 'jose', apellido: 'PEREZ', dni: null, telefono: null });
    const otroApellido = unAlumnoEnListado({ id: 4, nombre: 'José', apellido: 'Paz' });
    const todos = [conDni, conTelefono, sinNada, otroApellido];

    expect(todos.map((alumno) => datoDeHomonimo(alumno, todos))).toEqual([
      'DNI 30111222',
      '11 5555-0000',
      'Sin DNI ni teléfono',
      null,
    ]);
  });
});
