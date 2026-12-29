import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { SIN_CLASES_DISPONIBLES, type AlumnoEnListado, type AsistenciaRegistradaParaRecepcion, type Clase } from '@studio/shared';
import { Avatar, Aviso, Boton, Entrada, Icono, Insignia, enfoque, superficie } from '../../components/ui/index.tsx';
import { ErrorDeApi, mensajeDeError } from '../../lib/api.ts';
import { useDemorado } from '../../lib/useDemorado.ts';
import { useAlumnos } from '../alumnos/api.ts';
import { useAsistencias, useRegistrarAsistencia, yaTieneClasesDisponibles } from './api.ts';
import { AvisoDeAnotado, type Anotado } from './AvisoDeAnotado.tsx';
import { tieneClases, textoDelEstado } from './estadoParaAnotar.ts';
import { FichaParaAnotar, type CobroElegido } from './FichaParaAnotar.tsx';

const MAXIMO_DE_RESULTADOS = 5;
const estiloAccionDelResultado = 'h-10 w-24 flex-none justify-center';

type Elegido = { alumno: AlumnoEnListado; fechaSinClases: string | null; fechaConClasesNuevas: string | null };

function esSinClasesDisponibles(error: unknown): boolean {
  return error instanceof ErrorDeApi && error.codigo === SIN_CLASES_DISPONIBLES;
}

function estadoDeLaBusqueda(mostrados: AlumnoEnListado[] | undefined, fallo: boolean): string {
  if (fallo) return '';
  if (mostrados === undefined) return 'Buscando…';
  if (mostrados.length === 0) return 'No hay coincidencias.';
  return mostrados.length === 1 ? '1 alumno encontrado.' : `${mostrados.length} alumnos encontrados.`;
}

function anotadoDe(asistencia: AsistenciaRegistradaParaRecepcion, pidioCobrar: boolean, numero: number): Anotado {
  return {
    numero,
    alumno: `${asistencia.alumno.nombre} ${asistencia.alumno.apellido}`,
    sinCobrar: pidioCobrar && asistencia.cobro === null,
  };
}

export function MostradorDeAsistencia({ clase }: { clase: Clase }) {
  const idTitulo = useId();
  const buscador = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [elegido, setElegido] = useState<Elegido | null>(null);
  const [hecho, setHecho] = useState<Anotado | null>(null);
  const registrar = useRegistrarAsistencia(clase.id);
  const asistencias = useAsistencias(clase.id);
  const buscado = texto.trim();
  const q = useDemorado(buscado);
  const buscando = q.length >= 2 && q === buscado;
  const resultados = useAlumnos({ q, pagina: 1, incluirInactivos: true }, { habilitado: buscando });
  const encontrados =
    buscando && !resultados.isPlaceholderData && asistencias.isSuccess ? resultados.data?.items : undefined;
  const mostrados = encontrados?.slice(0, MAXIMO_DE_RESULTADOS);
  const errorDeBusqueda = buscando && resultados.isError ? resultados.error : null;
  const error =
    registrar.isError && !esSinClasesDisponibles(registrar.error) && !yaTieneClasesDisponibles(registrar.error)
      ? registrar.error
      : null;
  const alumnoActualizado = (alumno: AlumnoEnListado) =>
    resultados.data?.items.find((encontrado) => encontrado.id === alumno.id) ?? alumno;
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
    setElegido({ alumno, fechaSinClases: null, fechaConClasesNuevas: null });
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
          setHecho(anotadoDe(asistencia, false, (hecho?.numero ?? 0) + 1));
          volverAlBuscador('');
        },
        onError: (errorDeAnotar) => {
          if (esSinClasesDisponibles(errorDeAnotar)) {
            setElegido({ alumno, fechaSinClases: clase.fecha, fechaConClasesNuevas: null });
          }
        },
      },
    );
  };

  const cobrarYAnotar = (alumno: AlumnoEnListado, cobro: CobroElegido) => {
    registrar.mutate(
      { alumnoId: alumno.id, cobrar: cobro },
      {
        onSuccess: (asistencia) => {
          setHecho(anotadoDe(asistencia, true, (hecho?.numero ?? 0) + 1));
          volverAlBuscador('');
        },
        onError: (errorDelCobro) => {
          if (yaTieneClasesDisponibles(errorDelCobro)) {
            setElegido({ alumno, fechaSinClases: null, fechaConClasesNuevas: clase.fecha });
          }
        },
      },
    );
  };

  return (
    <aside
      aria-labelledby={idTitulo}
      className={`${superficie} relative flex min-w-0 flex-col gap-3 p-4 lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1`}
    >
      <h2 id={idTitulo} className="text-base font-semibold wrap-anywhere">
        Anotar en {clase.estilo}
      </h2>
      {error !== null && <Aviso>{mensajeDeError(error)}</Aviso>}
      {elegido === null ? (
        <>
          <div className="relative">
            <Icono nombre="lupa" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-tenue" />
            <Entrada
              ref={buscador}
              type="search"
              aria-label="Buscar alumno para anotar"
              placeholder="Buscar alumno"
              className="h-12 pl-10 text-base"
              value={texto}
              disabled={asistencias.isError}
              onChange={(evento) => escribir(evento.target.value)}
            />
            {hecho !== null && <AvisoDeAnotado key={hecho.numero} anotado={hecho} alTerminar={() => setHecho(null)} />}
          </div>
          {errorDeBusqueda !== null && <Aviso>{mensajeDeError(errorDeBusqueda)}</Aviso>}
          {buscado.length >= 2 && (
            <p role="status" className="text-apagado empty:absolute">
              {estadoDeLaBusqueda(mostrados, errorDeBusqueda !== null || asistencias.isError)}
            </p>
          )}
          {mostrados && mostrados.length > 0 && (
            <ul className="-mx-2 flex flex-col">
              {mostrados.map((alumno) => (
                <ResultadoParaAnotar
                  key={alumno.id}
                  alumno={alumno}
                  enLaClase={estaEnLaClase(alumno)}
                  pendiente={registrar.isPending}
                  alElegir={() => elegir(alumno)}
                  alAnotar={() => anotar(alumno)}
                />
              ))}
            </ul>
          )}
        </>
      ) : (
        <FichaParaAnotar
          alumno={elegido.fechaConClasesNuevas === null ? elegido.alumno : alumnoActualizado(elegido.alumno)}
          fechaSinClases={elegido.fechaSinClases}
          fechaConClasesNuevas={elegido.fechaConClasesNuevas}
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
  const colorDelEstado = tieneClases(alumno) ? 'text-apagado' : 'text-amber-800';
  const respuesta = enLaClase ? '' : 'hover:bg-elevado has-[button:enabled:active]:bg-resalte';

  return (
    <li className={`flex min-h-14 items-center gap-3 border-b border-borde px-2 last:border-b-0 ${respuesta}`}>
      <button
        type="button"
        disabled={enLaClase || pendiente}
        onClick={alElegir}
        aria-labelledby={`${id}-nombre`}
        aria-describedby={`${id}-estado`}
        className={`flex min-w-0 flex-1 items-center gap-2.5 self-stretch rounded-sm py-2 text-left disabled:cursor-not-allowed ${enfoque}`}
      >
        <Avatar nombre={alumno.nombre} mediano />
        <span className="flex min-w-0 flex-col wrap-anywhere">
          <span id={`${id}-nombre`} className={`text-[15px] font-medium ${enLaClase ? 'text-apagado' : ''}`}>
            {alumno.apellido}, {alumno.nombre}
          </span>
          <span id={`${id}-estado`} className={colorDelEstado}>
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
  if (enLaClase) {
    return (
      <span className="flex w-24 flex-none justify-center">
        <Insignia tono="verde">En la clase</Insignia>
      </span>
    );
  }
  if (tieneClases(alumno)) {
    return (
      <Boton className={estiloAccionDelResultado} aria-label={`Anotar a ${nombreCompleto}`} disabled={pendiente} onClick={alAnotar}>
        Anotar
      </Boton>
    );
  }
  return (
    <Boton
      variante="secundario"
      className={estiloAccionDelResultado}
      aria-label={`Cobrar a ${nombreCompleto}`}
      disabled={pendiente}
      onClick={alElegir}
    >
      <Icono nombre="pesos" />
      Cobrar
    </Boton>
  );
}
