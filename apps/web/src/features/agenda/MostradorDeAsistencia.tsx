import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { SIN_CLASES_DISPONIBLES, type AlumnoEnListado, type AsistenciaRegistrada, type Clase } from '@studio/shared';
import { Avatar, Aviso, Boton, Entrada, Icono, Insignia, enfoque } from '../../components/ui/index.tsx';
import { ErrorDeApi, mensajeDeError } from '../../lib/api.ts';
import { NOMBRES_MEDIO_DE_PAGO, formatearPesos } from '../../lib/formato.ts';
import { useDemorado } from '../../lib/useDemorado.ts';
import { useAlumnos } from '../alumnos/api.ts';
import { useAsistencias, useRegistrarAsistencia } from './api.ts';
import { tieneClases, textoDelEstado } from './estadoParaAnotar.ts';
import { FichaParaAnotar, type CobroElegido } from './FichaParaAnotar.tsx';

const MAXIMO_DE_RESULTADOS = 5;

type Elegido = { alumno: AlumnoEnListado; fechaSinClases: string | null };

function esSinClasesDisponibles(error: unknown): boolean {
  return error instanceof ErrorDeApi && error.codigo === SIN_CLASES_DISPONIBLES;
}

function mensajeDeAnotado(asistencia: AsistenciaRegistrada, pidioCobrar: boolean): string {
  const alumno = `${asistencia.alumno.nombre} ${asistencia.alumno.apellido}`;
  if (asistencia.cobro !== null) {
    const { monto, medio } = asistencia.cobro;
    return `Se anotó a ${alumno}. Cobro: ${asistencia.pack}, ${formatearPesos(monto)}, ${NOMBRES_MEDIO_DE_PAGO[medio] ?? medio}.`;
  }
  const anotado = `Se anotó a ${alumno} con ${asistencia.pack}.`;
  return pidioCobrar ? `${anotado} No se cobró: ya tenía clases para esa fecha.` : anotado;
}

export function MostradorDeAsistencia({ clase }: { clase: Clase }) {
  const idTitulo = useId();
  const buscador = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [elegido, setElegido] = useState<Elegido | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const registrar = useRegistrarAsistencia(clase.id);
  const asistencias = useAsistencias(clase.id);
  const q = useDemorado(texto.trim());
  const buscando = q.length >= 2 && texto.trim().length >= 2;
  const resultados = useAlumnos({ q, pagina: 1, incluirInactivos: true }, { habilitado: buscando });
  const error = registrar.isError && !esSinClasesDisponibles(registrar.error) ? registrar.error : null;
  const estaEnLaClase = (alumno: AlumnoEnListado) =>
    asistencias.data?.some((asistencia) => asistencia.alumno.id === alumno.id) ?? false;

  const volverAlBuscador = (textoDelBuscador: string) => {
    flushSync(() => {
      setElegido(null);
      setTexto(textoDelBuscador);
    });
    buscador.current?.focus();
  };

  const limpiarError = () => {
    if (registrar.isError) registrar.reset();
  };

  const escribir = (valor: string) => {
    setTexto(valor);
    setHecho(null);
    limpiarError();
  };

  const elegir = (alumno: AlumnoEnListado) => {
    limpiarError();
    setElegido({ alumno, fechaSinClases: null });
  };

  const elegirOtro = () => {
    limpiarError();
    volverAlBuscador(texto);
  };

  const anotar = (alumno: AlumnoEnListado) => {
    registrar.mutate(
      { alumnoId: alumno.id },
      {
        onSuccess: (asistencia) => {
          setHecho(mensajeDeAnotado(asistencia, false));
          volverAlBuscador('');
        },
        onError: (errorDeAnotar) => {
          if (esSinClasesDisponibles(errorDeAnotar)) setElegido({ alumno, fechaSinClases: clase.fecha });
        },
      },
    );
  };

  const cobrarYAnotar = (alumno: AlumnoEnListado, cobro: CobroElegido) => {
    registrar.mutate(
      { alumnoId: alumno.id, cobrar: cobro },
      {
        onSuccess: (asistencia) => {
          setHecho(mensajeDeAnotado(asistencia, true));
          volverAlBuscador('');
        },
      },
    );
  };

  return (
    <aside
      aria-labelledby={idTitulo}
      className="flex flex-col gap-3 rounded-lg border border-borde-fuerte bg-panel p-4 lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1"
    >
      <h2 id={idTitulo} className="text-base font-semibold">
        Anotar en {clase.estilo}
      </h2>
      {error !== null && <Aviso>{mensajeDeError(error)}</Aviso>}
      {elegido === null ? (
        <>
          {hecho !== null && <Aviso tipo="exito">{hecho}</Aviso>}
          <Entrada
            ref={buscador}
            type="search"
            aria-label="Buscar alumno para anotar"
            placeholder="Buscar alumno"
            value={texto}
            onChange={(evento) => escribir(evento.target.value)}
          />
          {buscando && resultados.data && (
            <ul className="-mx-2 flex flex-col">
              {resultados.data.items.slice(0, MAXIMO_DE_RESULTADOS).map((alumno) => (
                <ResultadoParaAnotar
                  key={alumno.id}
                  alumno={alumno}
                  enLaClase={estaEnLaClase(alumno)}
                  pendiente={registrar.isPending}
                  alElegir={() => elegir(alumno)}
                  alAnotar={() => anotar(alumno)}
                />
              ))}
              {resultados.data.items.length === 0 && <li className="px-2 text-apagado">No hay coincidencias.</li>}
            </ul>
          )}
        </>
      ) : (
        <FichaParaAnotar
          alumno={elegido.alumno}
          fechaSinClases={elegido.fechaSinClases}
          pendiente={registrar.isPending}
          alVolver={elegirOtro}
          alAnotar={() => anotar(elegido.alumno)}
          alCobrar={(cobro) => cobrarYAnotar(elegido.alumno, cobro)}
        />
      )}
    </aside>
  );
}

type PropsDelResultado = {
  alumno: AlumnoEnListado;
  enLaClase: boolean;
  pendiente: boolean;
  alElegir: () => void;
  alAnotar: () => void;
};

function ResultadoParaAnotar(props: PropsDelResultado) {
  const { alumno, enLaClase, pendiente, alElegir } = props;
  const id = useId();
  const colorDelEstado = tieneClases(alumno) ? 'text-apagado' : 'text-amber-300';

  return (
    <li className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${enLaClase ? '' : 'hover:bg-resalte'}`}>
      <button
        type="button"
        disabled={enLaClase || pendiente}
        onClick={alElegir}
        aria-labelledby={`${id}-nombre`}
        aria-describedby={`${id}-estado`}
        className={`flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left disabled:cursor-not-allowed disabled:opacity-50 ${enfoque}`}
      >
        <Avatar nombre={alumno.nombre} />
        <span className="flex min-w-0 flex-col">
          <span id={`${id}-nombre`} className="truncate">
            {alumno.apellido}, {alumno.nombre}
          </span>
          <span id={`${id}-estado`} className={`truncate text-xs ${colorDelEstado}`}>
            {textoDelEstado(alumno)}
          </span>
        </span>
      </button>
      <AccionDelResultado {...props} />
    </li>
  );
}

function AccionDelResultado({ alumno, enLaClase, pendiente, alElegir, alAnotar }: PropsDelResultado) {
  const nombreCompleto = `${alumno.nombre} ${alumno.apellido}`;
  if (enLaClase) return <Insignia tono="verde">En la clase</Insignia>;
  if (tieneClases(alumno)) {
    return (
      <Boton className="h-7" aria-label={`Anotar a ${nombreCompleto}`} disabled={pendiente} onClick={alAnotar}>
        Anotar
      </Boton>
    );
  }
  return (
    <Boton
      variante="secundario"
      className="h-7"
      aria-label={`Cobrar a ${nombreCompleto}`}
      disabled={pendiente}
      onClick={alElegir}
    >
      <Icono nombre="pesos" />
      Cobrar
    </Boton>
  );
}
