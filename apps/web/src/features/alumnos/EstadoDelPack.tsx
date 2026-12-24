import type { EstadoPack, PagoActual } from '@studio/shared';
import { Insignia, type TonoInsignia } from '../../components/ui/index.tsx';

const ESTADOS_PACK: Record<EstadoPack, { texto: string; tono: TonoInsignia }> = {
  vigente: { texto: 'Vigente', tono: 'verde' },
  por_vencer: { texto: 'Por vencer', tono: 'ambar' },
  sin_clases: { texto: 'Sin clases', tono: 'rojo' },
  vencido: { texto: 'Vencido', tono: 'rojo' },
  sin_pack: { texto: 'Sin pack', tono: 'azul' },
};

export function EstadoDelAlumno({ activo, estadoPack }: { activo: boolean; estadoPack: EstadoPack }) {
  if (!activo) return <Insignia>Dado de baja</Insignia>;
  const estado = ESTADOS_PACK[estadoPack];
  return <Insignia tono={estado.tono}>{estado.texto}</Insignia>;
}

export function ClasesRestantes({ pago }: { pago: PagoActual }) {
  const porcentaje = (pago.clasesRestantes / pago.cantidadClases) * 100;
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-resalte">
        <span
          className={`block h-full rounded-full ${pago.clasesRestantes <= 1 ? 'bg-serie-ambar' : 'bg-acento'}`}
          style={{ width: `${porcentaje}%` }}
        />
      </span>
      {pago.clasesRestantes} de {pago.cantidadClases}
    </span>
  );
}
