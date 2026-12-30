import { useEffect, useId, useRef, useState } from 'react';
import {
  MEDIOS_PAGO,
  type AlumnoEnListado,
  type MedioPago,
  type Pack,
  type PagoActual,
  type RegistrarAsistenciaInput,
} from '@studio/shared';
import { Avatar, Aviso, Boton, Campo, Cargando, Selector, enfoque } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { NOMBRES_MEDIO_DE_PAGO, formatearFecha, formatearFechaLarga, formatearPesos } from '../../lib/formato.ts';
import { ClasesRestantes } from '../alumnos/EstadoDelPack.tsx';
import { usePacks } from '../packs/api.ts';
import { detalleSinClases, tieneClases } from './estadoParaAnotar.ts';

export type CobroElegido = NonNullable<RegistrarAsistenciaInput['cobrar']>;

const estiloBotonGrande = 'h-12 w-full justify-center text-base';

export function FichaParaAnotar({
  alumno,
  dato,
  fechaSinClases,
  fechaConClasesNuevas,
  pendiente,
  alVolver,
  alAnotar,
  alCobrar,
}: {
  alumno: AlumnoEnListado;
  dato: string | null;
  fechaSinClases: string | null;
  fechaConClasesNuevas: string | null;
  pendiente: boolean;
  alVolver: () => void;
  alAnotar: () => void;
  alCobrar: (cobro: CobroElegido) => void;
}) {
  const idNombre = useId();
  const nombre = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!pendiente && document.activeElement === document.body) nombre.current?.focus();
  }, [pendiente, fechaSinClases, fechaConClasesNuevas]);
  const pago = fechaConClasesNuevas !== null && !tieneClases(alumno) ? null : alumno.pagoActual;
  const puedeAnotar =
    fechaConClasesNuevas !== null || (fechaSinClases === null && tieneClases(alumno) && pago !== null);
  const motivoDelCobro =
    fechaSinClases === null
      ? detalleSinClases(alumno)
      : `No tiene clases disponibles para el ${formatearFechaLarga(fechaSinClases)}.`;

  return (
    <section aria-labelledby={idNombre} className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Avatar nombre={alumno.nombre} grande />
        <div className="flex min-w-0 flex-1 flex-col items-start">
          <h3
            ref={nombre}
            id={idNombre}
            tabIndex={-1}
            className={`max-w-full rounded-sm text-lg leading-6 font-semibold wrap-anywhere ${enfoque}`}
          >
            {alumno.nombre} {alumno.apellido}
          </h3>
          {dato !== null && <span className="max-w-full text-tenue wrap-anywhere">{dato}</span>}
          <button
            type="button"
            disabled={pendiente}
            onClick={alVolver}
            className={`se-aprieta inline-flex items-center rounded-sm text-tenue underline underline-offset-2 hover:text-texto disabled:cursor-not-allowed disabled:opacity-50 max-md:min-h-10 ${enfoque}`}
          >
            Elegir otro alumno
          </button>
        </div>
      </div>
      {fechaConClasesNuevas !== null && (
        <Aviso tipo="exito">
          Ya tiene clases disponibles para el {formatearFechaLarga(fechaConClasesNuevas)}. No hace falta cobrar.
        </Aviso>
      )}
      {puedeAnotar ? (
        <PackParaAnotar pago={pago} pendiente={pendiente} alAnotar={alAnotar} />
      ) : (
        <CobroParaAnotar motivo={motivoDelCobro} pendiente={pendiente} alCobrar={alCobrar} />
      )}
    </section>
  );
}

function PackParaAnotar({
  pago,
  pendiente,
  alAnotar,
}: {
  pago: PagoActual | null;
  pendiente: boolean;
  alAnotar: () => void;
}) {
  return (
    <>
      {pago !== null && (
        <div className="flex flex-col gap-1.5 rounded-lg bg-elevado p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 font-medium wrap-anywhere">{pago.pack}</span>
            <span className="text-tenue">
              <ClasesRestantes pago={pago} />
            </span>
          </div>
          <span className="text-apagado">Vence el {formatearFecha(pago.venceEl)}</span>
        </div>
      )}
      <Boton className={estiloBotonGrande} disabled={pendiente} onClick={alAnotar}>
        Anotar
      </Boton>
    </>
  );
}

function packPorDefecto(packs: Pack[]): Pack | undefined {
  return packs.find((pack) => pack.cantidadClases === 1) ?? packs[0];
}

function CobroParaAnotar({
  motivo,
  pendiente,
  alCobrar,
}: {
  motivo: string;
  pendiente: boolean;
  alCobrar: (cobro: CobroElegido) => void;
}) {
  const packs = usePacks();
  const grupo = useId();
  const [packElegido, setPackElegido] = useState<number | null>(null);
  const [medio, setMedio] = useState<MedioPago>('efectivo');
  const opciones = packs.data ?? [];
  const pack = opciones.find((opcion) => opcion.id === packElegido) ?? packPorDefecto(opciones);

  return (
    <form
      aria-label="Cobrar y anotar"
      className="flex flex-col gap-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (pack !== undefined) alCobrar({ packId: pack.id, medio });
      }}
    >
      <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-800">{motivo}</p>
      {packs.isPending && <Cargando />}
      {packs.isError && <Aviso>{mensajeDeError(packs.error)}</Aviso>}
      {packs.data?.length === 0 && <p className="text-apagado">No hay packs a la venta.</p>}
      {pack !== undefined && (
        <>
          <fieldset className="flex flex-col">
            <legend className="mb-1 font-medium text-tenue">Qué compra</legend>
            {opciones.map((opcion) => (
              <OpcionDePack
                key={opcion.id}
                grupo={grupo}
                pack={opcion}
                elegido={opcion.id === pack.id}
                alElegir={() => setPackElegido(opcion.id)}
              />
            ))}
          </fieldset>
          <Campo etiqueta="Medio de pago">
            {(id) => (
              <Selector id={id} value={medio} onChange={(evento) => setMedio(evento.target.value as MedioPago)}>
                {MEDIOS_PAGO.map((opcion) => (
                  <option key={opcion} value={opcion}>
                    {NOMBRES_MEDIO_DE_PAGO[opcion]}
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
          <Boton type="submit" className={estiloBotonGrande} disabled={pendiente}>
            Cobrar {formatearPesos(pack.precio)} y anotar
          </Boton>
        </>
      )}
    </form>
  );
}

function OpcionDePack({
  grupo,
  pack,
  elegido,
  alElegir,
}: {
  grupo: string;
  pack: Pack;
  elegido: boolean;
  alElegir: () => void;
}) {
  const id = useId();
  return (
    <label
      className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 max-md:min-h-11 ${elegido ? 'bg-acento-fondo' : 'hover:bg-elevado active:bg-resalte'}`}
    >
      <input
        type="radio"
        name={grupo}
        checked={elegido}
        onChange={alElegir}
        aria-labelledby={`${id}-nombre`}
        aria-describedby={`${id}-precio`}
      />
      <span id={`${id}-nombre`} className="min-w-0 flex-1 wrap-anywhere">
        {pack.nombre}
      </span>
      <span id={`${id}-precio`} className="text-tenue tabular-nums">
        {formatearPesos(pack.precio)}
      </span>
    </label>
  );
}
