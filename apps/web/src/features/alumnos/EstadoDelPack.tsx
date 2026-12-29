import type { EstadoPack, PagoActual } from '@studio/shared';

const ESTADOS_PACK: Record<EstadoPack, { texto: string; punto: string }> = {
  vigente: { texto: 'Vigente', punto: 'bg-serie-verde' },
  por_vencer: { texto: 'Por vencer', punto: 'bg-serie-ambar' },
  sin_clases: { texto: 'Sin clases', punto: 'bg-red-600' },
  vencido: { texto: 'Vencido', punto: 'bg-red-600' },
  sin_pack: { texto: 'Sin pack', punto: 'bg-acento' },
};

const DADO_DE_BAJA = { texto: 'Dado de baja', punto: 'bg-apagado/60' };

export function EstadoDelAlumno({ activo, estadoPack }: { activo: boolean; estadoPack: EstadoPack }) {
  const { texto, punto } = activo ? ESTADOS_PACK[estadoPack] : DADO_DE_BAJA;
  return (
    <span className={`inline-flex items-center gap-[7px] align-top whitespace-nowrap ${activo ? '' : 'text-tenue'}`}>
      <span aria-hidden="true" className={`size-[7px] flex-none rounded-full ${punto}`} />
      {texto}
    </span>
  );
}

export function ClasesRestantes({ pago }: { pago: PagoActual }) {
  const porcentaje = (pago.clasesRestantes / pago.cantidadClases) * 100;
  return (
    <span className="flex items-center gap-[9px] tabular-nums max-md:inline-flex max-md:align-middle renglones:inline-flex renglones:align-middle">
      <span aria-hidden="true" className="h-[5px] w-12 flex-none overflow-hidden rounded-full bg-resalte">
        <span
          className={`block h-full rounded-full ${pago.clasesRestantes <= 1 ? 'bg-serie-ambar' : 'bg-acento'}`}
          style={{ width: `${porcentaje}%` }}
        />
      </span>
      {pago.clasesRestantes} de {pago.cantidadClases}
    </span>
  );
}
