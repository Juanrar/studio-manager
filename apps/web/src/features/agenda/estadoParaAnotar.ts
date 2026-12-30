import type { AlumnoEnListado } from '@studio/shared';
import { formatearFecha } from '../../lib/formato.ts';

const sinTildesNiMayusculas = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const nombreComparable = (alumno: AlumnoEnListado) => sinTildesNiMayusculas(`${alumno.apellido}, ${alumno.nombre}`);

export function datoDeHomonimo(alumno: AlumnoEnListado, alumnos: AlumnoEnListado[]): string | null {
  const nombre = nombreComparable(alumno);
  const tieneHomonimo = alumnos.some((otro) => otro.id !== alumno.id && nombreComparable(otro) === nombre);
  if (!tieneHomonimo) return null;
  if (alumno.dni !== null) return `DNI ${alumno.dni}`;
  return alumno.telefono ?? 'Sin DNI ni teléfono';
}

export function tieneClases(alumno: AlumnoEnListado): boolean {
  const vigente = alumno.estadoPack === 'vigente' || alumno.estadoPack === 'por_vencer';
  return vigente && (alumno.pagoActual?.clasesRestantes ?? 0) > 0;
}

export function textoDelEstado(alumno: AlumnoEnListado): string {
  const pago = alumno.pagoActual;
  if (tieneClases(alumno) && pago !== null) {
    const quedan = pago.clasesRestantes === 1 ? 'queda 1' : `quedan ${pago.clasesRestantes}`;
    return `${pago.pack} · ${quedan}`;
  }
  if (alumno.estadoPack === 'sin_clases') return 'Sin clases';
  if (alumno.estadoPack === 'vencido') return 'Pack vencido';
  return 'Sin pack';
}

export function detalleSinClases(alumno: AlumnoEnListado): string {
  const pago = alumno.pagoActual;
  if (alumno.estadoPack === 'sin_clases' && pago !== null) {
    return pago.cantidadClases === 1 ? `Usó su ${pago.pack}.` : `Usó las ${pago.cantidadClases} clases de su ${pago.pack}.`;
  }
  if (alumno.estadoPack === 'vencido' && pago !== null) {
    return `Su ${pago.pack} venció el ${formatearFecha(pago.venceEl)}.`;
  }
  return 'No compró ningún pack todavía.';
}

export function loBuscado(texto: string): string {
  const [apellido = '', ...nombre] = texto.split(',');
  const buscado = [...nombre, apellido].join(' ').replace(/\s+/g, ' ').trim();
  return /^[\d.]+$/.test(buscado) ? buscado.replaceAll('.', '') : buscado;
}
