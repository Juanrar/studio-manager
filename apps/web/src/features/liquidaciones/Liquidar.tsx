import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  hoyEnEstudio,
  periodoDe,
  rangoDelPeriodo,
  type ClaseDelMes,
  type FilaDelRanking,
  type Liquidacion,
} from '@studio/shared';
import { Aviso, Boton, Cargando, Dialogo, Icono, Insignia, salvoMientrasGuarda, PieDeDialogo, enfoque } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearDiaCompleto, formatearFecha, formatearPesos, formatearPorcentaje } from '../../lib/formato.ts';
import { useCerrarLiquidacion, useMarcarPagada, useTableroDelProfesor } from './api.ts';
import { cantidadDeAlumnos, descargarCsv, detalleACsv, nombreDelCsv } from './csv.ts';
import type { PropsDeSolapa } from './LiquidacionesPage.tsx';
import { ListaDeProfesores } from './ListaDeProfesores.tsx';
import { calculadoHoy, SIN_DATO, sueldoDe } from './sueldo.ts';

type EstadoDeLiquidacion = 'abierta' | 'cerrada' | 'pagada';

function estadoDeLiquidacion(liquidacion: Liquidacion | null): EstadoDeLiquidacion {
  if (liquidacion === null) return 'abierta';
  return liquidacion.pagadoEn === null ? 'cerrada' : 'pagada';
}

const TEXTO_DE_ESTADO: Record<EstadoDeLiquidacion, string> = {
  abierta: 'Sin cerrar',
  cerrada: 'Por pagar',
  pagada: 'Pagada',
};

const TONO_DE_ESTADO = { abierta: 'ambar', cerrada: 'azul', pagada: 'verde' } as const;

export function Liquidar({ tablero, periodo, profesorId, alElegir, alVolver }: PropsDeSolapa) {
  const { profesores } = tablero;
  const pendientes = profesores.filter((fila) => estadoDeLiquidacion(fila.liquidacion) !== 'pagada');
  const faltaPagar = pendientes.reduce((suma, fila) => suma + sueldoDe(fila), 0);
  const elegida = profesores.find((fila) => fila.profesor.id === profesorId);

  return (
    <div className="flex flex-col gap-4">
      <div className={`flex flex-wrap items-baseline gap-x-6 gap-y-1 tabular-nums ${profesorId === null ? '' : 'max-lg:hidden'}`}>
        <p className="text-lg font-semibold">{`${profesores.length - pendientes.length} de ${profesores.length} profesores pagados`}</p>
        <p className="text-tenue">{`Falta pagar ${formatearPesos(faltaPagar)}`}</p>
      </div>
      <ListaDeProfesores
        profesores={profesores}
        elegido={profesorId}
        alElegir={alElegir}
        alVolver={alVolver}
        datoDe={(fila) => {
          const estado = estadoDeLiquidacion(fila.liquidacion);
          return <Insignia tono={TONO_DE_ESTADO[estado]}>{TEXTO_DE_ESTADO[estado]}</Insignia>;
        }}
        sinElegido="Elegí un profesor de la lista para ver y liquidar su sueldo."
      >
        {elegida === undefined ? (
          <p className="text-apagado">Ese profesor no tiene liquidación en este mes.</p>
        ) : (
          <LiquidacionDelProfesor key={`${periodo}-${elegida.profesor.id}`} fila={elegida} periodo={periodo} />
        )}
      </ListaDeProfesores>
    </div>
  );
}

function useFocoAlAvanzar(estado: EstadoDeLiquidacion, confirmando: boolean) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const estadoVisto = useRef(estado);

  useEffect(() => {
    if (confirmando || estadoVisto.current === estado) return;
    estadoVisto.current = estado;
    if (document.activeElement === document.body) titulo.current?.focus();
  }, [estado, confirmando]);

  return titulo;
}

function LiquidacionDelProfesor({ fila, periodo }: { fila: FilaDelRanking; periodo: string }) {
  const ficha = useTableroDelProfesor(fila.profesor.id, periodo);
  const pagar = useMarcarPagada(periodo);
  const [confirmando, setConfirmando] = useState(false);
  const { liquidacion } = fila;
  const estado = estadoDeLiquidacion(liquidacion);
  const nombre = `${fila.profesor.nombre} ${fila.profesor.apellido}`;
  const sueldo = sueldoDe(fila);
  const textoCalculadoHoy = calculadoHoy(fila);
  const porcentajeBp = ficha.data?.profesor.porcentajeBp ?? null;
  const titulo = useFocoAlAvanzar(estado, confirmando);
  const idDelAviso = useId();
  const mesSinTerminar = periodo >= periodoDe(hoyEnEstudio());

  return (
    <div className="@container flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <h2 ref={titulo} tabIndex={-1} className={`rounded-sm text-lg font-semibold ${enfoque}`}>
            {nombre}
          </h2>
          <Pasos estado={estado} />
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap gap-2">
            {ficha.data !== undefined && (
              <Boton variante="secundario" onClick={() => descargarCsv(nombreDelCsv(ficha.data), detalleACsv(ficha.data.clases))}>
                Descargar CSV
              </Boton>
            )}
            {estado === 'abierta' && (
              <Boton
                disabled={mesSinTerminar}
                aria-describedby={mesSinTerminar ? idDelAviso : undefined}
                onClick={() => setConfirmando(true)}
              >
                Cerrar liquidación
              </Boton>
            )}
            {estado === 'cerrada' && liquidacion !== null && (
              <Boton disabled={pagar.isPending} onClick={() => pagar.mutate(liquidacion.id)}>
                Marcar como pagada
              </Boton>
            )}
          </div>
          {estado === 'abierta' && mesSinTerminar && (
            <p id={idDelAviso} className="text-xs text-apagado">
              {`Se puede cerrar desde el ${formatearDiaCompleto(rangoDelPeriodo(periodo).hasta)}.`}
            </p>
          )}
        </div>
      </div>
      {pagar.isError && <Aviso>{mensajeDeError(pagar.error)}</Aviso>}
      <div className="grid grid-cols-2 gap-3 rounded-lg bg-elevado p-3 tabular-nums @xl:grid-cols-3">
        <Dato nombre="Sueldo" valor={formatearPesos(sueldo)} grande className="col-span-full">
          {textoCalculadoHoy !== null && <p className="text-xs text-amber-800">{textoCalculadoHoy}</p>}
        </Dato>
        <Dato nombre="Clases dictadas" valor={ficha.data === undefined ? SIN_DATO : String(ficha.data.clasesDictadas)} />
        <Dato nombre="Porcentaje" valor={porcentajeBp === null ? SIN_DATO : formatearPorcentaje(porcentajeBp)} />
        <Dato nombre="Alias o CBU" valor={ficha.data?.profesor.aliasCbu ?? SIN_DATO} className="col-span-full wrap-anywhere @xl:col-span-1" />
      </div>
      {ficha.isPending && <Cargando />}
      {ficha.isError && <Aviso>{mensajeDeError(ficha.error)}</Aviso>}
      {ficha.data !== undefined && <ClasesResumidas clases={ficha.data.clases} />}
      {confirmando && <ConfirmarCierre fila={fila} periodo={periodo} alCerrar={() => setConfirmando(false)} />}
    </div>
  );
}

function ConfirmarCierre({ fila, periodo, alCerrar }: { fila: FilaDelRanking; periodo: string; alCerrar: () => void }) {
  const cerrar = useCerrarLiquidacion(periodo);
  const { id: profesorId, nombre, apellido } = fila.profesor;
  const monto = sueldoDe(fila);
  const yaEstaCerrada = fila.liquidacion !== null;

  return (
    <Dialogo titulo="Cerrar liquidación" abierto alCerrar={salvoMientrasGuarda(cerrar.isPending, alCerrar)}>
      <div className="flex flex-col gap-4">
        <p>
          {`¿Cerrar la liquidación de ${nombre} ${apellido} por ${formatearPesos(monto)}? Después el monto no cambia aunque se carguen asistencias.`}
        </p>
        {cerrar.isError && <Aviso>{mensajeDeError(cerrar.error)}</Aviso>}
        <PieDeDialogo>
          <Boton variante="secundario" disabled={cerrar.isPending} onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton
            disabled={cerrar.isPending || yaEstaCerrada}
            onClick={() => cerrar.mutate({ profesorId, monto }, { onSuccess: alCerrar })}
          >
            Cerrar liquidación
          </Boton>
        </PieDeDialogo>
      </div>
    </Dialogo>
  );
}

const PASOS: readonly EstadoDeLiquidacion[] = ['abierta', 'cerrada', 'pagada'];

const NOMBRE_DEL_PASO: Record<EstadoDeLiquidacion, string> = { abierta: 'Abierta', cerrada: 'Cerrada', pagada: 'Pagada' };

function Pasos({ estado }: { estado: EstadoDeLiquidacion }) {
  const actual = estado === 'pagada' ? PASOS.length : PASOS.indexOf(estado);
  return (
    <ol aria-label="Pasos de la liquidación" className="flex flex-wrap items-center gap-2 text-sm">
      {PASOS.map((paso, indice) => {
        const hecho = indice < actual;
        const esActual = indice === actual;
        const situacion = hecho ? 'hecho' : esActual ? 'actual' : 'pendiente';
        return (
          <li
            key={paso}
            aria-label={`${NOMBRE_DEL_PASO[paso]}: ${situacion}`}
            aria-current={esActual ? 'step' : undefined}
            className="flex items-center gap-2"
          >
            {indice > 0 && <span aria-hidden="true" className={`h-px w-6 ${indice <= actual ? 'bg-acento' : 'bg-borde-fuerte'}`} />}
            <span
              className={`flex items-center gap-1.5 ${esActual ? 'font-semibold text-texto' : hecho ? 'text-tenue' : 'text-apagado'}`}
            >
              <span
                aria-hidden="true"
                className={`grid size-5 flex-none place-items-center rounded-full text-[11px] leading-none tabular-nums ${hecho ? 'bg-acento text-white' : esActual ? 'ring-2 ring-acento ring-inset' : 'ring-1 ring-borde-fuerte ring-inset'}`}
              >
                {hecho ? <Icono nombre="tilde" className="size-3" /> : indice + 1}
              </span>
              {NOMBRE_DEL_PASO[paso]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Dato({
  nombre,
  valor,
  grande = false,
  className = '',
  children,
}: {
  nombre: string;
  valor: string;
  grande?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div role="group" aria-label={nombre} className={`min-w-0 ${className}`}>
      <p className="text-xs text-apagado">{nombre}</p>
      <p className={grande ? 'text-2xl font-semibold whitespace-nowrap' : 'text-base'}>{valor}</p>
      {children}
    </div>
  );
}

function ClasesResumidas({ clases }: { clases: ClaseDelMes[] }) {
  if (clases.length === 0) return <p className="text-apagado">No dio clases con asistentes este mes.</p>;
  return (
    <div className="flex flex-col gap-2">
      <h3 id="titulo-clases-a-liquidar" className="font-semibold">
        Clases del mes
      </h3>
      <ul aria-labelledby="titulo-clases-a-liquidar" className="overflow-hidden rounded-md border border-borde">
        {clases.map((clase) => (
          <li
            key={clase.claseId}
            className="flex flex-wrap items-baseline gap-x-3 border-b border-borde px-3 py-2 last:border-b-0 @lg:flex-nowrap"
          >
            <span className="w-12 font-medium tabular-nums">{formatearFecha(clase.fecha).slice(0, 5)}</span>
            <span className="min-w-0 flex-1 wrap-anywhere">{clase.estilo}</span>
            <span className="tabular-nums text-tenue @max-lg:order-last @max-lg:w-full @max-lg:pl-15 @lg:w-24">
              {cantidadDeAlumnos(clase.asistentes)}
            </span>
            <span className="min-w-24 text-right font-semibold tabular-nums">{formatearPesos(clase.monto)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
