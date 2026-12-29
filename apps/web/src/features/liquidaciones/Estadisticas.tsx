import { Fragment, useState } from 'react';
import type { AlumnoDeLaClase, FilaDelRanking, FilaPorHorario, TableroDelProfesor } from '@studio/shared';
import { Aviso, Barras, Boton, Cargando, Celda, CeldaDeAcciones, Fila, Tabla, Vacio } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import {
  formatearFecha,
  formatearMes,
  formatearPesos,
  formatearPorcentaje,
  nombreDelDia,
  nombreDelMes,
} from '../../lib/formato.ts';
import { useTableroDelProfesor } from './api.ts';
import { descargarCsv, detalleACsv, nombreDelCsv } from './csv.ts';
import { Eje, Escala } from './Ejes.tsx';
import type { PropsDeSolapa } from './LiquidacionesPage.tsx';
import { ListaDeProfesores } from './ListaDeProfesores.tsx';
import { Panel, TABLA_SIN_DESPLAZAR } from './Panel.tsx';
import { calculadoHoy, SIN_DATO, sueldoDe } from './sueldo.ts';

const formateadorDecimal = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function asistentesPorClase(asistencias: number, clases: number): string {
  return clases === 0 ? SIN_DATO : formateadorDecimal.format(asistencias / clases);
}

function nombreDelHorario(fila: FilaPorHorario): string {
  if (fila.horarioId === null || fila.diaSemana === null || fila.horaInicio === null) return 'Clases únicas';
  return `${fila.estilo} · ${nombreDelDia(fila.diaSemana)} · ${fila.horaInicio.slice(0, 5)}`;
}

function claveDeFila({ horarioId, diaSemana, horaInicio, estilo }: FilaPorHorario): string {
  return JSON.stringify([horarioId, diaSemana, horaInicio, estilo]);
}

function cantidadDeAsistencias(cantidad: number): string {
  return `${cantidad} ${cantidad === 1 ? 'asistencia' : 'asistencias'}`;
}

export function Estadisticas({ tablero, periodo, profesorId, alElegir, alVolver }: PropsDeSolapa) {
  const elegida = tablero.profesores.find((fila) => fila.profesor.id === profesorId);

  return (
    <ListaDeProfesores
      profesores={tablero.profesores}
      elegido={profesorId}
      alElegir={alElegir}
      alVolver={alVolver}
      datoDe={(fila) => <span className="text-xs tabular-nums text-tenue">{cantidadDeAsistencias(fila.asistencias)}</span>}
      sinElegido="Elegí un profesor de la lista para ver sus estadísticas del mes."
    >
      {elegida === undefined ? (
        <p className="text-apagado">Ese profesor no tiene datos en este mes.</p>
      ) : (
        <EstadisticasDelProfesor key={elegida.profesor.id} fila={elegida} periodo={periodo} />
      )}
    </ListaDeProfesores>
  );
}

function EstadisticasDelProfesor({ fila, periodo }: { fila: FilaDelRanking; periodo: string }) {
  const ficha = useTableroDelProfesor(fila.profesor.id, periodo);
  const nombre = `${fila.profesor.nombre} ${fila.profesor.apellido}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{nombre}</h2>
          {ficha.data !== undefined && <DatosDeCobro ficha={ficha.data} />}
        </div>
        {ficha.data !== undefined && (
          <Boton variante="secundario" onClick={() => descargarCsv(nombreDelCsv(ficha.data), detalleACsv(ficha.data.clases))}>
            Descargar CSV
          </Boton>
        )}
      </div>
      {ficha.isPending && <Cargando />}
      {ficha.isError && <Aviso>{mensajeDeError(ficha.error)}</Aviso>}
      {ficha.data !== undefined && <Contenido ficha={ficha.data} />}
    </div>
  );
}

function DatosDeCobro({ ficha }: { ficha: TableroDelProfesor }) {
  const { profesor } = ficha;
  const porcentaje = profesor.porcentajeBp === null ? SIN_DATO : formatearPorcentaje(profesor.porcentajeBp);
  return <p className="text-tenue tabular-nums wrap-anywhere">{`Porcentaje: ${porcentaje} · Alias o CBU: ${profesor.aliasCbu ?? SIN_DATO}`}</p>;
}

function Contenido({ ficha }: { ficha: TableroDelProfesor }) {
  return (
    <div className="@container flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 @xl:grid-cols-3">
        <Indicador
          nombre="Sueldo"
          valor={formatearPesos(sueldoDe(ficha))}
          detalle={calculadoHoy(ficha) ?? undefined}
          principal
        />
        <Indicador nombre="Clases dictadas" valor={String(ficha.clasesDictadas)} />
        <Indicador nombre="Clases canceladas" valor={String(ficha.clasesCanceladas)} />
        <Indicador nombre="Asistentes por clase" valor={asistentesPorClase(ficha.asistencias, ficha.clasesDictadas)} />
        <Indicador nombre="Alumnos distintos" valor={String(ficha.alumnosDistintos)} />
        <Indicador nombre="Suplencias dadas" valor={String(ficha.suplenciasDadas)} />
        <Indicador nombre="Suplencias recibidas" valor={String(ficha.suplenciasRecibidas)} />
      </div>
      <Panel incrustado id="titulo-sueldo-mensual" titulo="Sueldo de los últimos 6 meses">
        <Escala barras={`máximo ${formatearPesos(Math.max(0, ...ficha.sueldoPorMes.map((mes) => mes.monto)))} de sueldo`} />
        <Barras
          etiqueta="Sueldo por mes"
          textoBarra={formatearPesos}
          datos={ficha.sueldoPorMes.map((mes) => ({ etiqueta: formatearMes(mes.periodo), barra: mes.monto }))}
        />
        <Eje marcas={ficha.sueldoPorMes.map((mes) => ({ texto: nombreDelMes(mes.periodo).slice(0, 3) }))} />
      </Panel>
      <Panel incrustado id="titulo-por-horario" titulo="Por horario">
        {ficha.porHorario.length === 0 ? (
          <Vacio incrustado titulo="No hay clases para agrupar por horario." />
        ) : (
          <div className={TABLA_SIN_DESPLAZAR}>
            <Tabla enRenglones incrustada columnas={['Horario', 'Clases dictadas', 'Asistentes por clase', 'Monto']}>
              {ficha.porHorario.map((fila) => (
                <Fila key={claveDeFila(fila)}>
                  <Celda>{nombreDelHorario(fila)}</Celda>
                  <Celda etiqueta="Clases dictadas" className="tabular-nums">{fila.clases}</Celda>
                  <Celda etiqueta="Asistentes por clase" className="tabular-nums">{asistentesPorClase(fila.asistencias, fila.clases)}</Celda>
                  <Celda etiqueta="Monto" className="tabular-nums">{formatearPesos(fila.monto)}</Celda>
                </Fila>
              ))}
            </Tabla>
          </div>
        )}
      </Panel>
      <Panel incrustado id="titulo-clases" titulo="Clases del mes">
        {ficha.clases.length === 0 && <p className="text-apagado">No dio clases con asistentes este mes.</p>}
        {ficha.clases.length > 0 && <ClasesConDetalle clases={ficha.clases} />}
      </Panel>
    </div>
  );
}

function ClasesConDetalle({ clases }: { clases: TableroDelProfesor['clases'] }) {
  const [abiertas, setAbiertas] = useState<ReadonlySet<number>>(new Set());

  function alternar(claseId: number) {
    setAbiertas((previas) => {
      const siguientes = new Set(previas);
      if (siguientes.has(claseId)) siguientes.delete(claseId);
      else siguientes.add(claseId);
      return siguientes;
    });
  }

  return (
    <div className={TABLA_SIN_DESPLAZAR}>
    <Tabla enRenglones incrustada columnas={['Fecha', 'Clase', 'Asistentes', 'Monto', '']}>
      {clases.map((clase) => {
        const abierta = abiertas.has(clase.claseId);
        return (
          <Fragment key={clase.claseId}>
            <Fila>
              <Celda className="tabular-nums">{formatearFecha(clase.fecha).slice(0, 5)}</Celda>
              <Celda>{clase.estilo}</Celda>
              <Celda etiqueta="Asistentes" className="tabular-nums">{clase.asistentes}</Celda>
              <Celda etiqueta="Monto" className="tabular-nums">{formatearPesos(clase.monto)}</Celda>
              <CeldaDeAcciones>
                <Boton variante="secundario" aria-expanded={abierta} onClick={() => alternar(clase.claseId)}>
                  {abierta ? 'Ocultar' : 'Detalle'}
                </Boton>
              </CeldaDeAcciones>
            </Fila>
            {abierta && (
              <tr role="row" className="max-md:block">
                <td
                  role="cell"
                  colSpan={5}
                  className="border-b border-borde bg-elevado px-3 py-3 max-md:block max-md:px-0 max-md:py-0 [&_tbody>tr:hover]:bg-resalte! [&_td]:border-borde-fuerte"
                >
                  <TablaDeAlumnos alumnos={clase.alumnos} />
                </td>
              </tr>
            )}
          </Fragment>
        );
      })}
    </Tabla>
    </div>
  );
}

function TablaDeAlumnos({ alumnos }: { alumnos: AlumnoDeLaClase[] }) {
  return (
    <Tabla enRenglones incrustada columnas={['Alumno', 'Pack', 'Valor de la clase', 'Parte del profesor']}>
      {alumnos.map((alumno) => (
        <Fila key={alumno.alumnoId}>
          <Celda>{`${alumno.nombre} ${alumno.apellido}`}</Celda>
          <Celda etiqueta="Pack">{alumno.pack}</Celda>
          <Celda etiqueta="Valor de la clase" className="tabular-nums">{formatearPesos(alumno.valorClase)}</Celda>
          <Celda etiqueta="Parte del profesor" className="tabular-nums">{formatearPesos(alumno.parte)}</Celda>
        </Fila>
      ))}
    </Tabla>
  );
}

function Indicador({
  nombre,
  valor,
  detalle,
  principal = false,
}: {
  nombre: string;
  valor: string;
  detalle?: string | undefined;
  principal?: boolean;
}) {
  return (
    <div role="group" aria-label={nombre} className={`rounded-lg bg-elevado p-3 tabular-nums ${principal ? 'col-span-full' : ''}`}>
      <p className="text-apagado">{nombre}</p>
      <p className={`font-semibold ${principal ? 'text-3xl' : 'text-2xl'}`}>{valor}</p>
      {detalle !== undefined && <p className="text-xs text-amber-800">{detalle}</p>}
    </div>
  );
}
