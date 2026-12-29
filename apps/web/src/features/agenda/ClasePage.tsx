import { useEffect, useRef } from 'react';
import { useParams } from 'react-router';
import type { EstadoClase } from '@studio/shared';
import {
  Avatar,
  Aviso,
  Boton,
  Cargando,
  Celda,
  CeldaDeAcciones,
  Fila,
  Insignia,
  Pagina,
  Tabla,
  Vacio,
  enfoque,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearFechaLarga } from '../../lib/formato.ts';
import { useAsistencias, useDetalleDeClase, useQuitarAsistencia } from './api.ts';
import { EditarClase, ProfesorDeLaClase } from './EditarClase.tsx';
import { MostradorDeAsistencia } from './MostradorDeAsistencia.tsx';

export function ClasePage() {
  const id = Number(useParams().id);
  const clase = useDetalleDeClase(id);
  const titulo = useFocoAlCancelar(clase.data?.estado);

  if (clase.isPending || clase.isError) {
    return (
      <Pagina volverA={{ ruta: '/agenda', texto: 'Agenda' }} titulo="Asistencia">
        {clase.isPending ? <Cargando /> : <Aviso>{mensajeDeError(clase.error)}</Aviso>}
      </Pagina>
    );
  }
  const datos = clase.data;
  const cancelada = datos.estado === 'cancelada';

  return (
    <Pagina
      volverA={{ ruta: `/agenda?fecha=${datos.fecha}`, texto: 'Agenda' }}
      titulo={
        <span ref={titulo} tabIndex={-1} className={`rounded-sm wrap-anywhere ${enfoque}`}>
          <span className="max-md:sr-only">Asistencia ·</span>{' '}
          {datos.estilo}
        </span>
      }
      acciones={!cancelada && <EditarClase clase={datos} />}
      barra={
        <>
          <p className="text-[15px] font-medium first-letter:uppercase">
            {formatearFechaLarga(datos.fecha)},{' '}
            <span className="font-semibold tabular-nums">
              {datos.horaInicio} a {datos.horaFin}
            </span>
            {datos.nivel !== null && <span className="font-normal text-tenue"> · {datos.nivel}</span>}
          </p>
          <ProfesorDeLaClase clase={datos} />
          {cancelada && <Insignia tono="rojo">Cancelada</Insignia>}
        </>
      }
    >
      <div className={`grid grid-cols-1 items-start gap-6 ${cancelada ? '' : 'lg:grid-cols-[minmax(0,1fr)_24rem]'}`}>
        {!cancelada && <MostradorDeAsistencia clase={datos} />}
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <ListaDeAsistencias claseId={id} />
        </div>
      </div>
    </Pagina>
  );
}

function useFocoAlCancelar(estado: EstadoClase | undefined) {
  const titulo = useRef<HTMLSpanElement>(null);
  const anterior = useRef(estado);
  useEffect(() => {
    const seCancelo = anterior.current !== undefined && anterior.current !== 'cancelada' && estado === 'cancelada';
    anterior.current = estado;
    if (seCancelo && document.activeElement === document.body) titulo.current?.focus();
  }, [estado]);
  return titulo;
}

function ListaDeAsistencias({ claseId }: { claseId: number }) {
  const asistencias = useAsistencias(claseId);
  const quitar = useQuitarAsistencia(claseId);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if ((quitar.isSuccess || quitar.isError) && document.activeElement === document.body) titulo.current?.focus();
  }, [quitar.isSuccess, quitar.isError]);

  return (
    <div>
      <div className="mb-2 flex items-baseline gap-2">
        <h2 ref={titulo} tabIndex={-1} className={`rounded-sm text-base font-semibold ${enfoque}`}>
          Asistencias
        </h2>
        {asistencias.data && <span className="text-apagado tabular-nums">{asistencias.data.length}</span>}
      </div>
      {asistencias.isPending && <Cargando />}
      {asistencias.isError && <Aviso>{mensajeDeError(asistencias.error)}</Aviso>}
      {quitar.isError && <Aviso>{mensajeDeError(quitar.error)}</Aviso>}
      {asistencias.data?.length === 0 && <Vacio titulo="Todavía no hay asistencias." />}
      {asistencias.data && asistencias.data.length > 0 && (
        <Tabla enRenglones accionAlLado columnas={['Alumno', 'Pack', '']}>
          {asistencias.data.map((asistencia) => (
            <Fila key={asistencia.id}>
              <Celda className="en-tabla:whitespace-normal">
                <span className="flex items-center gap-2.5">
                  <Avatar nombre={asistencia.alumno.nombre} mediano />
                  <span className="min-w-0 font-medium">
                    {asistencia.alumno.apellido}, {asistencia.alumno.nombre}
                  </span>
                </span>
              </Celda>
              <Celda className="text-tenue en-tabla:whitespace-normal">{asistencia.pack}</Celda>
              <CeldaDeAcciones>
                <Boton variante="secundario" disabled={quitar.isPending} onClick={() => quitar.mutate(asistencia.id)}>
                  Quitar
                </Boton>
              </CeldaDeAcciones>
            </Fila>
          ))}
        </Tabla>
      )}
    </div>
  );
}
