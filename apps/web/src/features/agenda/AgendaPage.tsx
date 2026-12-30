import { Link, useSearchParams } from 'react-router';
import { horaEnEstudio, hoyEnEstudio, sumarDias, type Clase, type FechaDia } from '@studio/shared';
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
import { PanelDeHoy } from './PanelDeHoy.tsx';

export function AgendaPage() {
  const [parametros, setParametros] = useSearchParams();
  const ahora = useAhora();
  const hoy = hoyEnEstudio(ahora);
  const dia = fechaValida(parametros.get('fecha')) ?? hoy;
  const agenda = useAgenda(dia);
  const irA = (nueva: string | undefined) => setParametros(nueva === undefined ? {} : { fecha: nueva });
  const esHoy = dia === hoy;
  const fueraDelHorizonte = agenda.data !== undefined && dia > agenda.data.finDelHorizonte;

  return (
    <Pagina
      titulo={tituloDelDia(dia)}
      acciones={
        <>
          <BotonIcono icono="anterior" etiqueta="Día anterior" onClick={() => irA(sumarDias(dia, -1))} />
          <Boton variante="secundario" onClick={() => irA(undefined)}>
            Hoy
          </Boton>
          <BotonIcono icono="siguiente" etiqueta="Día siguiente" onClick={() => irA(sumarDias(dia, 1))} />
        </>
      }
    >
      {agenda.isPending && <Cargando />}
      {agenda.isError && <Aviso>{mensajeDeError(agenda.error)}</Aviso>}
      {fueraDelHorizonte && <Vacio titulo="La grilla de ese día todavía no está armada." />}
      {agenda.data && !fueraDelHorizonte && esHoy && (
        <PanelDeHoy clases={agenda.data.items} dia={dia} hora={horaEnEstudio(ahora)} />
      )}
      {agenda.data && !fueraDelHorizonte && !esHoy && <ListaPorHora clases={agenda.data.items} />}
    </Pagina>
  );
}

function tituloDelDia(dia: FechaDia): string {
  const fecha = formatearFechaLarga(dia).replace(',', '');
  return fecha.charAt(0).toUpperCase() + fecha.slice(1);
}

function ListaPorHora({ clases }: { clases: Clase[] }) {
  if (clases.length === 0) return <Vacio titulo="No hay clases este día." />;
  return (
    <ol aria-label="Clases del día" className={`${superficie} px-4 py-1`}>
      {agruparPorHora(clases).map((grupo) => (
        <RenglonDeGrupo key={`${grupo.horaInicio}-${grupo.horaFin}`} grupo={grupo} />
      ))}
    </ol>
  );
}

function RenglonDeGrupo({ grupo }: { grupo: GrupoDeClases }) {
  return (
    <li className="flex gap-3 border-b border-borde py-3 last:border-b-0">
      <div className="w-14 flex-none">
        <p className="text-lg leading-6 font-bold tabular-nums">{grupo.horaInicio}</p>
        <p className="text-xs text-apagado tabular-nums">a {grupo.horaFin}</p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {grupo.clases.map((clase) => (
          <ClaseDeLista key={clase.id} clase={clase} />
        ))}
      </div>
    </li>
  );
}

function ClaseDeLista({ clase }: { clase: Clase }) {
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
        </span>
      </span>
      <span className="flex items-center text-apagado">
        <Icono nombre="siguiente" />
      </span>
    </Link>
  );
}
