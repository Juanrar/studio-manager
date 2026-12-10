import type { AlumnoEnListado } from '@studio/shared';
import { formatearFecha } from '../../lib/formato.ts';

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
