import { useState } from 'react';
import { Link } from 'react-router';
import { horaEnEstudio, type Clase, type CompraDeHoy, type FechaDia } from '@studio/shared';
import {
  Aviso,
  Cargando,
  Icono,
  Insignia,
  Vacio,
  claseDeBoton,
  enfoque,
  superficie,
  type TonoInsignia,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearPesos } from '../../lib/formato.ts';
import { useComprasDeHoy } from '../pagos/api.ts';
import { claseDestacada, cuandoEs, nombreDeClase, situacionDe, terminoA, type Situacion } from './momento.ts';

const profesorDe = (clase: Clase) => `${clase.profesor.nombre} ${clase.profesor.apellido}`;

const anotadosDe = (clase: Clase) => `${clase.asistentes} ${clase.asistentes === 1 ? 'anotado' : 'anotados'}`;

export function PanelDeHoy({ clases, dia, hora }: { clases: Clase[]; dia: FechaDia; hora: string }) {
  return (
    <div className="flex flex-col gap-4">
      <ClaseDestacada clases={clases} hora={hora} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <AgendaDeHoy clases={clases} hora={hora} />
        <ComprasDelDia dia={dia} />
      </div>
    </div>
  );
}

function ClaseDestacada({ clases, hora }: { clases: Clase[]; hora: string }) {
  const clase = claseDestacada(clases, hora);
  const botonGrande = 'h-10 px-4';
  return (
    <section aria-label="Clase actual o siguiente" className={`p-6 max-md:p-5 ${superficie}`}>
      {clase === null ? (
        <h2 className="text-[26px] leading-tight font-bold tracking-[-0.02em]">
          {clases.length === 0 ? 'No hay clases hoy' : 'No quedan clases por hoy'}
        </h2>
      ) : (
        <>
          <p className="font-medium text-acento">{cuandoEs(clase, hora)}</p>
          <h2 className="mt-0.5 text-[30px] leading-tight font-bold tracking-[-0.022em] wrap-anywhere">
            {nombreDeClase(clase)}
          </h2>
          <p className="mt-1 text-[15px] text-tenue">
            {`${clase.horaInicio} a ${clase.horaFin}, con ${profesorDe(clase)}. ${anotadosDe(clase)}.`}
          </p>
        </>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {clase !== null && (
          <Link to={`/clases/${clase.id}`} className={`${claseDeBoton('primario')} ${botonGrande} font-semibold`}>
            Tomar asistencia
          </Link>
        )}
        <Link to="/alumnos" className={`${claseDeBoton('secundario')} ${botonGrande}`}>
          <Icono nombre="mas" />
          Registrar compra
        </Link>
      </div>
    </section>
  );
}

function AgendaDeHoy({ clases, hora }: { clases: Clase[]; hora: string }) {
  const [conTerminadas, setConTerminadas] = useState(false);
  const porVenir = clases.filter((clase) => !terminoA(clase, hora));
  const terminadas = clases.length - porVenir.length;
  return (
    <section aria-labelledby="titulo-agenda-de-hoy" className={`${superficie} overflow-hidden`}>
      <header className="flex items-center justify-between gap-3 px-4 py-3">
        <h2 id="titulo-agenda-de-hoy" className="text-base font-semibold">
          Agenda de hoy
        </h2>
        <Link to="/grilla" className={`rounded font-medium text-acento hover:underline ${enfoque}`}>
          Ver la grilla
        </Link>
      </header>
      {clases.length === 0 && <Vacio incrustado titulo="No hay clases hoy." />}
      {terminadas > 0 && (
        <button
          type="button"
          aria-expanded={conTerminadas}
          onClick={() => setConTerminadas(!conTerminadas)}
          className={`flex min-h-10 w-full items-center gap-2 border-t border-borde bg-elevado px-4 text-left text-tenue hover:text-texto active:bg-resalte ${enfoque} -outline-offset-2!`}
        >
          <Icono nombre="siguiente" className={`size-3.5 transition-transform ${conTerminadas ? 'rotate-90' : ''}`} />
          {terminadas === 1 ? '1 clase terminada' : `${terminadas} clases terminadas`}
        </button>
      )}
      <ol>
        {(conTerminadas ? clases : porVenir).map((clase) => (
          <FilaDeClase key={clase.id} clase={clase} situacion={situacionDe(clase, clases, hora)} />
        ))}
      </ol>
    </section>
  );
}

const TONOS: Record<Situacion, TonoInsignia> = {
  cancelada: 'rojo',
  terminada: 'gris',
  'en curso': 'verde',
  próxima: 'azul',
  programada: 'gris',
};

function FilaDeClase({ clase, situacion }: { clase: Clase; situacion: Situacion }) {
  const esSuplente = clase.profesorTitular !== null && clase.profesor.id !== clase.profesorTitular.id;
  const fondo = situacion === 'en curso' ? 'bg-acento-fondo' : 'hover:bg-elevado active:bg-resalte';
  return (
    <li className="border-t border-borde">
      <Link
        to={`/clases/${clase.id}`}
        className={`grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 md:grid-cols-[3.25rem_minmax(0,1fr)_6rem_6.5rem] ${enfoque} -outline-offset-2! ${fondo}`}
      >
        <span className="text-[15px] font-semibold tabular-nums">{clase.horaInicio}</span>
        <span className="min-w-0 wrap-anywhere">
          <span className={`block font-semibold ${situacion === 'cancelada' ? 'text-apagado line-through' : ''}`}>
            {nombreDeClase(clase)}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 text-tenue">
            <span>{profesorDe(clase)}</span>
            {esSuplente && <Insignia tono="ambar">suplente</Insignia>}
          </span>
        </span>
        <span className="text-tenue tabular-nums max-md:hidden">{anotadosDe(clase)}</span>
        <span className="justify-self-end">
          <Insignia tono={TONOS[situacion]}>{situacion.charAt(0).toUpperCase() + situacion.slice(1)}</Insignia>
        </span>
      </Link>
    </li>
  );
}

function ComprasDelDia({ dia }: { dia: FechaDia }) {
  const compras = useComprasDeHoy(dia);
  const items = compras.data?.items ?? [];
  const total = compras.data?.total ?? null;
  return (
    <section aria-labelledby="titulo-compras-de-hoy" className={`${superficie} overflow-hidden`}>
      <header className="px-4 py-3">
        <h2 id="titulo-compras-de-hoy" className="text-base font-semibold">
          Compras de hoy
        </h2>
        {total !== null && items.length > 0 && (
          <p className="mt-1 text-2xl font-bold tracking-[-0.02em] tabular-nums">{formatearPesos(total)}</p>
        )}
      </header>
      {compras.isPending && (
        <div className="px-4 pb-4">
          <Cargando />
        </div>
      )}
      {compras.isError && (
        <div className="px-4 pb-4">
          <Aviso>{mensajeDeError(compras.error)}</Aviso>
        </div>
      )}
      {compras.isSuccess && items.length === 0 && (
        <div className="px-4 pb-4 text-tenue">
          <p className="mb-3">Todavía no hubo compras.</p>
          <Link to="/alumnos" className={claseDeBoton('secundario')}>
            Registrar compra
          </Link>
        </div>
      )}
      {items.length > 0 && (
        <ul>
          {items.map((compra) => (
            <FilaDeCompra key={compra.id} compra={compra} />
          ))}
        </ul>
      )}
    </section>
  );
}

function FilaDeCompra({ compra }: { compra: CompraDeHoy }) {
  return (
    <li className="flex justify-between gap-3 border-t border-borde px-4 py-2.5">
      <span className="min-w-0 wrap-anywhere">
        <span className="block font-medium">{`${compra.alumno.nombre} ${compra.alumno.apellido}`}</span>
        <span className="block text-tenue">{compra.pack}</span>
      </span>
      <span className="text-right tabular-nums">
        <span className="block font-semibold">{formatearPesos(compra.monto)}</span>
        <span className="block text-tenue">{horaEnEstudio(new Date(compra.fecha))}</span>
      </span>
    </li>
  );
}
