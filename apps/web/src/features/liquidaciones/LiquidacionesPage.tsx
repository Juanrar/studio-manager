import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { hoyEnEstudio, periodoDe, sumarMeses, type TableroDelMes } from '@studio/shared';
import { Aviso, Cargando, Entrada, Pagina, Pestanas, type Pestana } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { periodoValido } from '../../lib/direccion.ts';
import { formatearPeriodo } from '../../lib/formato.ts';
import { useMedia, useTelefono } from '../../lib/useMedia.ts';
import { useTablero } from './api.ts';
import { Estadisticas } from './Estadisticas.tsx';
import { Liquidar } from './Liquidar.tsx';
import { LISTA_O_DETALLE } from './ListaDeProfesores.tsx';
import { ResumenDelMes } from './ResumenDelMes.tsx';

export type PropsDeSolapa = {
  tablero: TableroDelMes;
  periodo: string;
  profesorId: number | null;
  alElegir: (id: number) => void;
  alVolver: () => void;
};

type IdSolapa = 'resumen' | 'liquidar' | 'estadisticas';

const SOLAPAS: readonly Pestana<IdSolapa>[] = [
  { id: 'resumen', texto: 'Resumen', icono: 'tablero' },
  { id: 'liquidar', texto: 'Liquidar', icono: 'billetera' },
  { id: 'estadisticas', texto: 'Estadísticas', icono: 'barras' },
];

function solapaDe(valor: string | null): IdSolapa {
  return SOLAPAS.find((solapa) => solapa.id === valor)?.id ?? 'resumen';
}

function periodoPorDefecto(solapa: IdSolapa): string {
  const hoy = hoyEnEstudio();
  return periodoDe(solapa === 'resumen' ? hoy : sumarMeses(hoy, -1));
}

function laEntradaAnteriorEsLaLista(estado: unknown, periodo: string): boolean {
  return typeof estado === 'object' && estado !== null && 'listaDe' in estado && estado.listaDe === periodo;
}

const ESTILO_DE_MES_EN_CURSO = 'ml-2 text-sm font-normal tracking-normal text-apagado';

function profesorDe(valor: string | null): number | null {
  const id = Number(valor);
  return valor !== null && Number.isInteger(id) && id > 0 ? id : null;
}

function SelectorDeMes({ periodo, alElegir }: { periodo: string; alElegir: (periodo: string) => void }) {
  const [escrito, setEscrito] = useState(periodo);
  const [periodoMostrado, setPeriodoMostrado] = useState(periodo);
  if (periodo !== periodoMostrado) {
    setPeriodoMostrado(periodo);
    setEscrito(periodo);
  }

  return (
    <Entrada
      type="month"
      aria-label="Mes"
      className="w-auto max-md:w-52"
      value={escrito}
      onChange={(evento) => {
        setEscrito(evento.target.value);
        const elegido = periodoValido(evento.target.value);
        if (elegido !== undefined) alElegir(elegido);
      }}
      onBlur={() => setEscrito(periodo)}
    />
  );
}

export function LiquidacionesPage() {
  const [parametros, setParametros] = useSearchParams();
  const solapa = solapaDe(parametros.get('solapa'));
  const periodo = periodoValido(parametros.get('periodo')) ?? periodoPorDefecto(solapa);
  const profesorId = profesorDe(parametros.get('profesor'));
  const tablero = useTablero(periodo);
  const esMesEnCurso = periodo === periodoDe(hoyEnEstudio());
  const telefono = useTelefono();
  const listaODetalle = useMedia(LISTA_O_DETALLE);
  const navigate = useNavigate();
  const estadoDeLaEntrada: unknown = useLocation().state;

  function escribir(editar: (parametros: URLSearchParams) => void, reemplazar: boolean, state: unknown) {
    setParametros(
      (actuales) => {
        const siguientes = new URLSearchParams(actuales);
        editar(siguientes);
        return siguientes;
      },
      { replace: reemplazar, state },
    );
  }

  function cambiar(nombre: string, valor: string, reemplazar = false) {
    escribir((siguientes) => siguientes.set(nombre, valor), reemplazar, reemplazar ? estadoDeLaEntrada : null);
  }

  function elegirProfesor(id: number) {
    if (listaODetalle && profesorId === null) {
      escribir((siguientes) => siguientes.set('profesor', String(id)), false, { listaDe: periodo });
    } else cambiar('profesor', String(id), true);
  }

  function volverALaLista() {
    if (laEntradaAnteriorEsLaLista(estadoDeLaEntrada, periodo)) void navigate(-1);
    else escribir((siguientes) => siguientes.delete('profesor'), true, null);
  }

  function propsDeSolapa(datos: TableroDelMes): PropsDeSolapa {
    return { tablero: datos, periodo, profesorId, alElegir: elegirProfesor, alVolver: volverALaLista };
  }

  const selectorDeMes = <SelectorDeMes periodo={periodo} alElegir={(elegido) => cambiar('periodo', elegido, true)} />;

  return (
    <Pagina
      titulo={
        <>
          Liquidaciones de <span className="whitespace-nowrap">{formatearPeriodo(periodo)}</span>
          {esMesEnCurso && <span className={telefono ? 'sr-only' : ESTILO_DE_MES_EN_CURSO}>mes en curso</span>}
        </>
      }
      acciones={telefono ? undefined : selectorDeMes}
      barra={
        telefono && (
          <>
            {selectorDeMes}
            {esMesEnCurso && (
              <span aria-hidden="true" className="text-apagado">
                mes en curso
              </span>
            )}
          </>
        )
      }
    >
      <div className="-mx-4 md:-mx-6">
        <Pestanas pestanas={SOLAPAS} activa={solapa} alCambiar={(id) => cambiar('solapa', id)}>
          <div className="px-4 pt-4 md:px-6">
            {tablero.isPending && <Cargando />}
            {tablero.isError && <Aviso>{mensajeDeError(tablero.error)}</Aviso>}
            {tablero.data && solapa === 'resumen' && <ResumenDelMes {...propsDeSolapa(tablero.data)} />}
            {tablero.data && solapa === 'liquidar' && <Liquidar {...propsDeSolapa(tablero.data)} />}
            {tablero.data && solapa === 'estadisticas' && <Estadisticas {...propsDeSolapa(tablero.data)} />}
          </div>
        </Pestanas>
      </div>
    </Pagina>
  );
}
