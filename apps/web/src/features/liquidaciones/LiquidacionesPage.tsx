import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { hoyEnEstudio, periodoDe, periodoSchema, sumarMeses, type TableroDelMes } from '@studio/shared';
import { Aviso, Cargando, Entrada, Pagina, Pestanas, type Pestana } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearPeriodo } from '../../lib/formato.ts';
import { useTablero } from './api.ts';
import { Estadisticas } from './Estadisticas.tsx';
import { Liquidar } from './Liquidar.tsx';
import { ResumenDelMes } from './ResumenDelMes.tsx';

export type PropsDeSolapa = {
  tablero: TableroDelMes;
  periodo: string;
  profesorId: number | null;
  alElegir: (id: number) => void;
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

function periodoValido(valor: string | null): string | null {
  const resultado = periodoSchema.safeParse(valor);
  return resultado.success ? resultado.data : null;
}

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
      className="w-auto"
      value={escrito}
      onChange={(evento) => {
        setEscrito(evento.target.value);
        const elegido = periodoValido(evento.target.value);
        if (elegido !== null) alElegir(elegido);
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

  function cambiar(nombre: string, valor: string, reemplazar = false) {
    setParametros(
      (actuales) => {
        const siguientes = new URLSearchParams(actuales);
        siguientes.set(nombre, valor);
        return siguientes;
      },
      { replace: reemplazar },
    );
  }

  function propsDeSolapa(datos: TableroDelMes): PropsDeSolapa {
    return { tablero: datos, periodo, profesorId, alElegir: (id) => cambiar('profesor', String(id), true) };
  }

  return (
    <Pagina
      titulo={
        <>
          Liquidaciones de {formatearPeriodo(periodo)}
          {esMesEnCurso && <span className="ml-2 font-normal text-apagado">mes en curso</span>}
        </>
      }
      acciones={
        <SelectorDeMes periodo={periodo} alElegir={(elegido) => cambiar('periodo', elegido, true)} />
      }
    >
      <div className="-m-4">
        <Pestanas pestanas={SOLAPAS} activa={solapa} alCambiar={(id) => cambiar('solapa', id)}>
          <div className="p-4">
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
