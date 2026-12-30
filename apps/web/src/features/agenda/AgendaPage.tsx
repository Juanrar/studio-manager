import { Fragment, useEffect, useRef, type RefObject } from 'react';
import { Link, useSearchParams } from 'react-router';
import { horaEnEstudio, hoyEnEstudio, sumarDias, type Clase } from '@studio/shared';
import {
  Aviso,
  Avatar,
  Boton,
  BotonIcono,
  Cargando,
  Icono,
  Insignia,
  Pagina,
  Vacio,
  enfoque,
  superficie,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { colorDeEstilo } from '../../lib/colorDeEstilo.ts';
import { fechaValida } from '../../lib/direccion.ts';
import { formatearFechaLarga } from '../../lib/formato.ts';
import { useAhora } from '../../lib/useAhora.ts';
import { useAgenda } from './api.ts';
import { agruparPorHora, type GrupoDeClases } from './grupos.ts';

export function AgendaPage() {
  const [parametros, setParametros] = useSearchParams();
  const ahora = useAhora();
  const hoy = hoyEnEstudio(ahora);
  const dia = fechaValida(parametros.get('fecha')) ?? hoy;
  const agenda = useAgenda(dia);
  const irA = (nueva: string | undefined) => setParametros(nueva === undefined ? {} : { fecha: nueva });
  const esHoy = dia === hoy;
  const hora = esHoy ? horaEnEstudio(ahora) : null;
  const hayClases = agenda.data !== undefined && agenda.data.items.length > 0;
  const lineaDeAhora = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (esHoy && hayClases) lineaDeAhora.current?.scrollIntoView?.({ block: 'center' });
  }, [esHoy, hayClases, dia]);
  const fueraDelHorizonte = agenda.data !== undefined && dia > agenda.data.finDelHorizonte;

  return (
    <Pagina
      titulo="Agenda"
      acciones={
        <>
          <BotonIcono icono="anterior" etiqueta="Día anterior" onClick={() => irA(sumarDias(dia, -1))} />
          <Boton variante="secundario" onClick={() => irA(undefined)}>
            Hoy
          </Boton>
          <BotonIcono icono="siguiente" etiqueta="Día siguiente" onClick={() => irA(sumarDias(dia, 1))} />
        </>
      }
      barra={<p className="font-medium first-letter:uppercase">{formatearFechaLarga(dia)}</p>}
    >
      {agenda.isPending && <Cargando />}
      {agenda.isError && <Aviso>{mensajeDeError(agenda.error)}</Aviso>}
      {fueraDelHorizonte && <Vacio titulo="La grilla de ese día todavía no está armada." />}
      {agenda.data && !fueraDelHorizonte && agenda.data.items.length === 0 && <Vacio titulo="No hay clases este día." />}
      {agenda.data && agenda.data.items.length > 0 && (
        <ol aria-label="Clases del día" className={`${superficie} px-4 py-1`}>
          {renglonesDelDia(agruparPorHora(agenda.data.items), hora, lineaDeAhora)}
        </ol>
      )}
    </Pagina>
  );
}

function renglonesDelDia(grupos: GrupoDeClases[], hora: string | null, referenciaDeLinea: RefObject<HTMLLIElement | null>) {
  const posicionDeLinea =
    hora === null ? -1 : grupos.findIndex((grupo) => grupo.clases.some((clase) => !terminada(clase, hora)));
  const renglones = grupos.map((grupo, i) => (
    <Fragment key={`${grupo.horaInicio}-${grupo.horaFin}`}>
      {i === posicionDeLinea && <LineaDeAhora referencia={referenciaDeLinea} />}
      <RenglonDeGrupo grupo={grupo} hora={hora} />
    </Fragment>
  ));
  if (hora !== null && posicionDeLinea === -1) renglones.push(<LineaDeAhora key="ahora" referencia={referenciaDeLinea} />);
  return renglones;
}

const terminada = (clase: Clase, hora: string) => clase.horaFin <= hora;
const enCurso = (clase: Clase, hora: string) =>
  clase.estado !== 'cancelada' && clase.horaInicio <= hora && hora < clase.horaFin;

function LineaDeAhora({ referencia }: { referencia: RefObject<HTMLLIElement | null> }) {
  return (
    <li ref={referencia} className="flex items-center gap-3 py-2">
      <Insignia tono="verde">Ahora</Insignia>
      <span aria-hidden="true" className="h-0.5 flex-1 bg-green-700" />
    </li>
  );
}

function RenglonDeGrupo({ grupo, hora }: { grupo: GrupoDeClases; hora: string | null }) {
  const activo = hora !== null && grupo.clases.some((clase) => enCurso(clase, hora));
  const terminado = hora !== null && grupo.horaFin <= hora;
  return (
    <li
      className={`flex gap-3 py-3 ${activo ? '-mx-3 rounded-lg bg-elevado px-3' : 'border-b border-borde last:border-b-0'} ${terminado ? 'text-apagado grayscale' : ''}`}
    >
      <div className="w-14 flex-none">
        <p className="text-lg leading-6 font-bold tabular-nums">{grupo.horaInicio}</p>
        <p className="text-xs text-apagado tabular-nums">a {grupo.horaFin}</p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {grupo.clases.map((clase) => (
          <ClaseDeLista key={clase.id} clase={clase} hora={hora} />
        ))}
      </div>
    </li>
  );
}

function ClaseDeLista({ clase, hora }: { clase: Clase; hora: string | null }) {
  const esSuplente = clase.profesorTitular !== null && clase.profesor.id !== clase.profesorTitular.id;
  const cancelada = clase.estado === 'cancelada';
  const tachado = cancelada ? 'line-through text-apagado' : '';
  const nombreDelProfesor = `${clase.profesor.nombre} ${clase.profesor.apellido}`;

  return (
    <Link
      to={`/clases/${clase.id}`}
      className={`se-aprieta -mx-1.5 flex items-stretch gap-3 rounded-lg px-1.5 py-1 hover:bg-resalte/50 active:bg-resalte ${enfoque}`}
    >
      <span
        aria-hidden="true"
        className={`w-[3px] flex-none rounded-full ${cancelada ? 'bg-borde-fuerte' : ''}`}
        style={cancelada ? undefined : { backgroundColor: colorDeEstilo(clase.estilo) }}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere">
        <span className={`text-[15px] font-semibold ${tachado}`}>{clase.estilo}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-tenue">
          <span className="flex min-w-0 items-center gap-1.5">
            <Avatar nombre={clase.profesor.nombre} />
            <span className={`min-w-0 ${tachado}`}>{nombreDelProfesor}</span>
          </span>
          {esSuplente && <Insignia tono="ambar">suplente</Insignia>}
          {cancelada && <Insignia tono="rojo">cancelada</Insignia>}
          {hora !== null && enCurso(clase, hora) && <Insignia tono="verde">en curso</Insignia>}
        </span>
      </span>
      <span className="flex items-center text-apagado">
        <Icono nombre="siguiente" />
      </span>
    </Link>
  );
}
