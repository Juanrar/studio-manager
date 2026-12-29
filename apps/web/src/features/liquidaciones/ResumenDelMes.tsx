import { MEDIOS_PAGO, type FilaDelRanking, type Indicadores, type TableroDelMes } from '@studio/shared';
import { BarrasConLinea, Celda, Dona, Fila, Tabla, Vacio, superficie } from '../../components/ui/index.tsx';
import {
  NOMBRES_MEDIO_DE_PAGO,
  formatearDiaYMes,
  formatearPesos,
  formatearPesosCortos,
  porcentajeDe,
} from '../../lib/formato.ts';
import { Eje, Escala } from './Ejes.tsx';
import type { PropsDeSolapa } from './LiquidacionesPage.tsx';
import { Panel, TABLA_SIN_DESPLAZAR } from './Panel.tsx';
import { calculadoHoy, sueldoDe } from './sueldo.ts';
import { variacion } from './variacion.ts';

export function ResumenDelMes({ tablero }: PropsDeSolapa) {
  return (
    <div className="flex flex-col gap-6">
      <PanelDeIndicadores actual={tablero.actual} anterior={tablero.anterior} />
      <ActividadDiaria porDia={tablero.porDia} />
      <Ingresos tablero={tablero} />
      <Ranking profesores={tablero.profesores} />
      <EstadoDeAlumnos alumnosPorEstado={tablero.alumnosPorEstado} />
    </div>
  );
}

function ActividadDiaria({ porDia }: { porDia: TableroDelMes['porDia'] }) {
  const masAsistencias = Math.max(0, ...porDia.map((dia) => dia.asistencias));
  const masCobrado = Math.max(0, ...porDia.map((dia) => dia.cobrado));
  return (
    <Panel id="titulo-actividad" titulo="Actividad diaria">
      <Escala
        barras={`máximo ${masAsistencias} ${masAsistencias === 1 ? 'asistencia' : 'asistencias'}`}
        linea={`máximo ${formatearPesos(masCobrado)} cobrados`}
      />
      <BarrasConLinea
        etiqueta="Asistencias y cobrado por día"
        unidadBarra="asistencias"
        textoLinea={(valor) => `${formatearPesos(valor)} cobrados`}
        datos={porDia.map((dia) => ({
          etiqueta: formatearDiaYMes(dia.fecha),
          barra: dia.asistencias,
          linea: dia.cobrado,
        }))}
      />
      <Eje
        marcas={porDia.map((dia) => {
          const numero = Number(dia.fecha.slice(8));
          return { texto: String(numero), soloAncha: numero !== 1 && numero % 5 !== 0 };
        })}
      />
      <p className="mt-2 text-xs text-apagado">Barras: asistencias por día. Línea: lo cobrado ese día.</p>
    </Panel>
  );
}

function PanelDeIndicadores({ actual, anterior }: { actual: Indicadores; anterior: Indicadores }) {
  const comparable = COMPARADOS.some((clave) => anterior[clave] !== 0);
  const comparado = (clave: (typeof COMPARADOS)[number]) =>
    comparable ? { actual: actual[clave], anterior: anterior[clave] } : undefined;

  return (
    <div className="@container flex flex-col gap-3">
      {!comparable && <p className="text-tenue">Sin datos del mes anterior para comparar.</p>}
      <div className="grid gap-3 @2xl:grid-cols-3">
        <Indicador
          nombre="Ingresos cobrados"
          valor={formatearPesos(actual.ingresos)}
          comparacion={comparado('ingresos')}
          principal
        />
        <Indicador nombre="Sueldos del mes" valor={formatearPesos(actual.sueldos)} comparacion={comparado('sueldos')} principal />
        <Indicador
          nombre="Le queda al estudio"
          valor={formatearPesos(actual.leQuedaAlEstudio)}
          negativo={actual.leQuedaAlEstudio < 0}
          comparacion={comparado('leQuedaAlEstudio')}
          principal
        />
      </div>
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <Indicador nombre="Asistencias" valor={String(actual.asistencias)} comparacion={comparado('asistencias')} />
        <Indicador nombre="Alumnos activos" valor={String(actual.alumnosActivos)} comparacion={comparado('alumnosActivos')} />
        <Indicador nombre="Alumnos nuevos" valor={String(actual.alumnosNuevos)} comparacion={comparado('alumnosNuevos')} />
        <Indicador
          nombre="Clases que se perdieron"
          valor={String(actual.clasesPerdidas)}
          detalle={`${formatearPesos(actual.valorPerdido)} sin usar`}
          comparacion={comparado('clasesPerdidas')}
        />
      </div>
    </div>
  );
}

const COMPARADOS = [
  'ingresos',
  'sueldos',
  'leQuedaAlEstudio',
  'asistencias',
  'alumnosActivos',
  'alumnosNuevos',
  'clasesPerdidas',
] as const;

function Indicador({
  nombre,
  valor,
  detalle,
  negativo = false,
  principal = false,
  comparacion,
}: {
  nombre: string;
  valor: string;
  detalle?: string;
  negativo?: boolean;
  principal?: boolean;
  comparacion: { actual: number; anterior: number } | undefined;
}) {
  return (
    <div role="group" aria-label={nombre} className={`${superficie} p-4 tabular-nums`}>
      <p className="text-apagado">{nombre}</p>
      <p className={`font-semibold whitespace-nowrap ${principal ? 'text-3xl @2xl:text-2xl @3xl:text-3xl' : 'text-2xl'} ${negativo ? 'text-red-700' : ''}`}>
        {valor}
      </p>
      {detalle !== undefined && <p className="text-tenue">{detalle}</p>}
      {comparacion !== undefined && (
        <p className="text-xs text-apagado">
          <span className="font-medium text-tenue">{variacion(comparacion.actual, comparacion.anterior)}</span> contra el
          mes anterior
        </p>
      )}
    </div>
  );
}

const COLORES_DE_MEDIO: Record<(typeof MEDIOS_PAGO)[number], string> = {
  efectivo: 'var(--color-serie-verde)',
  transferencia: 'var(--color-acento)',
  mercado_pago: 'var(--color-serie-ambar)',
  otro: 'var(--color-apagado)',
};

function mediosConCobros(ingresosPorMedio: TableroDelMes['ingresosPorMedio']) {
  return MEDIOS_PAGO.flatMap((medio) => {
    const fila = ingresosPorMedio.find((ingreso) => ingreso.medio === medio);
    if (fila === undefined || fila.total <= 0) return [];
    return [
      {
        nombre: NOMBRES_MEDIO_DE_PAGO[medio] ?? medio,
        valor: fila.total,
        cantidad: fila.cantidad,
        color: COLORES_DE_MEDIO[medio],
      },
    ];
  });
}

function Ingresos({ tablero }: { tablero: TableroDelMes }) {
  const medios = mediosConCobros(tablero.ingresosPorMedio);
  const total = medios.reduce((suma, medio) => suma + medio.valor, 0);
  return (
    <Panel id="titulo-ingresos" titulo="Ingresos del mes">
      {medios.length === 0 ? (
        <p className="text-apagado">No hubo cobros en este mes.</p>
      ) : (
        <div className="grid items-center gap-4 md:grid-cols-[14rem_minmax(0,28rem)] md:gap-8">
          <Dona
            etiqueta="Ingresos por medio de pago"
            porciones={medios}
            textoMonto={formatearPesos}
            textoMontoCorto={formatearPesosCortos}
          />
          <ul aria-label="Ingresos por medio de pago" className="flex flex-col gap-2">
            {medios.map((medio) => (
              <li key={medio.nombre} className="flex items-center gap-2">
                <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: medio.color }} />
                <span className="flex-1 text-tenue">
                  {medio.nombre} <span className="text-apagado">· {medio.cantidad === 1 ? '1 pago' : `${medio.cantidad} pagos`}</span>
                </span>
                <span className="tabular-nums">{formatearPesos(medio.valor)}</span>
                <span className="w-10 text-right text-xs tabular-nums text-apagado">{porcentajeDe(medio.valor, total)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function Ranking({ profesores }: { profesores: FilaDelRanking[] }) {
  return (
    <Panel id="titulo-ranking" titulo="Ranking de profesores">
      {profesores.length === 0 ? (
        <Vacio incrustado titulo="No hay profesores en este mes." />
      ) : (
      <div className={TABLA_SIN_DESPLAZAR}>
      <Tabla enRenglones incrustada columnas={['Profesor', 'Asistencias', 'Contra el mes anterior', 'Sueldo']}>
        {profesores.map((fila) => {
          const textoCalculadoHoy = calculadoHoy(fila);
          return (
            <Fila key={fila.profesor.id}>
              <Celda>
                {fila.profesor.apellido}, {fila.profesor.nombre}
              </Celda>
              <Celda etiqueta="Asistencias" className="tabular-nums">{fila.asistencias}</Celda>
              <Celda etiqueta="Contra el mes anterior" className="tabular-nums">{variacion(fila.asistencias, fila.asistenciasMesAnterior)}</Celda>
              <Celda etiqueta="Sueldo" className="tabular-nums">
                {formatearPesos(sueldoDe(fila))}
                {textoCalculadoHoy !== null && <span className="block text-xs text-amber-800">{textoCalculadoHoy}</span>}
              </Celda>
            </Fila>
          );
        })}
      </Tabla>
      </div>
      )}
    </Panel>
  );
}

const PUNTOS_DE_ESTADO = {
  verde: 'bg-green-600',
  ambar: 'bg-amber-600',
  rojo: 'bg-red-600',
  neutro: 'bg-apagado',
} as const;

function EstadoDeAlumnos({ alumnosPorEstado }: { alumnosPorEstado: TableroDelMes['alumnosPorEstado'] }) {
  const total =
    alumnosPorEstado.vigente +
    alumnosPorEstado.por_vencer +
    alumnosPorEstado.vencido +
    alumnosPorEstado.sin_clases +
    alumnosPorEstado.sin_pack;
  const recuadros: { texto: string; valor: number; tono: keyof typeof PUNTOS_DE_ESTADO }[] = [
    { texto: 'Al día', valor: alumnosPorEstado.vigente, tono: 'verde' },
    { texto: 'Por vencer', valor: alumnosPorEstado.por_vencer, tono: 'ambar' },
    { texto: 'Sin renovar', valor: alumnosPorEstado.vencido + alumnosPorEstado.sin_clases, tono: 'rojo' },
    { texto: 'Sin pack', valor: alumnosPorEstado.sin_pack, tono: 'neutro' },
  ];
  return (
    <Panel id="titulo-alumnos" titulo={`Alumnos activos hoy: ${total}`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {recuadros.map((recuadro) => (
          <div key={recuadro.texto} role="group" aria-label={recuadro.texto} className="rounded-lg bg-elevado p-3">
            <p className="flex items-center gap-1.5 text-tenue">
              <span aria-hidden="true" className={`size-2 rounded-full ${PUNTOS_DE_ESTADO[recuadro.tono]}`} />
              {recuadro.texto}
            </p>
            <p className="text-2xl font-semibold tabular-nums">{recuadro.valor}</p>
          </div>
        ))}
      </div>
    </Panel>
  );
}
