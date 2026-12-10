import { useId, useState } from 'react';
import { useParams } from 'react-router';
import type { Clase } from '@studio/shared';
import {
  Avatar,
  Aviso,
  Boton,
  Campo,
  Cargando,
  Celda,
  CeldaDeAcciones,
  Insignia,
  Pagina,
  Selector,
  Tabla,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearFechaLarga } from '../../lib/formato.ts';
import { useProfesores } from '../profesores/api.ts';
import { AnotarAlumno } from './AnotarAlumno.tsx';
import { useActualizarClase, useAsistencias, useQuitarAsistencia, useDetalleDeClase } from './api.ts';

export function ClasePage() {
  const id = Number(useParams().id);
  const clase = useDetalleDeClase(id);

  if (clase.isPending) return <Cargando />;
  if (clase.isError) return <Aviso>{mensajeDeError(clase.error)}</Aviso>;
  const datos = clase.data;
  const cancelada = datos.estado === 'cancelada';

  return (
    <Pagina
      volverA={{ ruta: `/agenda?fecha=${datos.fecha}`, texto: 'Agenda' }}
      titulo={`Asistencia · ${datos.estilo}`}
      barra={
        <>
          <p className="text-tenue first-letter:uppercase">
            {formatearFechaLarga(datos.fecha)}, {datos.horaInicio} a {datos.horaFin}
            {datos.nivel !== null && ` · ${datos.nivel}`}
          </p>
          {cancelada && <Insignia tono="rojo">Cancelada</Insignia>}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <Suplencia clase={datos} />
        <div className={`grid grid-cols-1 items-start gap-6 ${cancelada ? '' : 'lg:grid-cols-[minmax(0,1fr)_24rem]'}`}>
          {!cancelada && <PanelParaAnotar clase={datos} />}
          <div className="lg:col-start-1 lg:row-start-1">
            <ListaDeAsistencias claseId={id} />
          </div>
        </div>
        {!cancelada && <CancelarClase claseId={id} />}
      </div>
    </Pagina>
  );
}

function PanelParaAnotar({ clase }: { clase: Clase }) {
  const idTitulo = useId();
  return (
    <aside
      aria-labelledby={idTitulo}
      className="flex flex-col gap-3 rounded-lg border border-borde-fuerte bg-panel p-4 lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1"
    >
      <h2 id={idTitulo} className="text-base font-semibold">
        Anotar en {clase.estilo}
      </h2>
      <AnotarAlumno claseId={clase.id} />
    </aside>
  );
}

function Suplencia({ clase }: { clase: Clase }) {
  const profesores = useProfesores();
  const actualizar = useActualizarClase(clase.id);
  const [elegido, setElegido] = useState(String(clase.profesor.id));
  const opciones = profesores.data ?? [];
  const incluyeActual = opciones.some((profesor) => profesor.id === clase.profesor.id);

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-64">
        <Campo etiqueta="Profesor que da la clase">
          {(id) => (
            <Selector id={id} value={elegido} onChange={(evento) => setElegido(evento.target.value)}>
              {!incluyeActual && (
                <option value={clase.profesor.id}>
                  {clase.profesor.nombre} {clase.profesor.apellido}
                </option>
              )}
              {opciones.map((profesor) => (
                <option key={profesor.id} value={profesor.id}>
                  {profesor.nombre} {profesor.apellido}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
      </div>
      <Boton
        variante="secundario"
        disabled={elegido === String(clase.profesor.id) || actualizar.isPending}
        onClick={() => actualizar.mutate({ profesorId: Number(elegido) })}
      >
        Registrar suplencia
      </Boton>
      {actualizar.isError && <Aviso>{mensajeDeError(actualizar.error)}</Aviso>}
    </div>
  );
}

function ListaDeAsistencias({ claseId }: { claseId: number }) {
  const asistencias = useAsistencias(claseId);
  const quitar = useQuitarAsistencia(claseId);

  return (
    <div>
      <div className="mb-2 flex items-baseline gap-2">
        <h2 className="text-base font-semibold">Asistencias</h2>
        {asistencias.data && <span className="text-apagado">{asistencias.data.length}</span>}
      </div>
      {asistencias.isPending && <Cargando />}
      {quitar.isError && <Aviso>{mensajeDeError(quitar.error)}</Aviso>}
      {asistencias.data?.length === 0 && <p className="text-apagado">Todavía no hay asistencias.</p>}
      {asistencias.data && asistencias.data.length > 0 && (
        <Tabla columnas={['Alumno', 'Pack', '']}>
          {asistencias.data.map((asistencia) => (
            <tr key={asistencia.id}>
              <Celda>
                <span className="flex items-center gap-2">
                  <Avatar nombre={asistencia.alumno.nombre} />
                  {asistencia.alumno.apellido}, {asistencia.alumno.nombre}
                </span>
              </Celda>
              <Celda>{asistencia.pack}</Celda>
              <CeldaDeAcciones>
                <Boton variante="secundario" disabled={quitar.isPending} onClick={() => quitar.mutate(asistencia.id)}>
                  Quitar
                </Boton>
              </CeldaDeAcciones>
            </tr>
          ))}
        </Tabla>
      )}
    </div>
  );
}

function CancelarClase({ claseId }: { claseId: number }) {
  const actualizar = useActualizarClase(claseId);
  return (
    <div className="flex flex-col items-start gap-2">
      {actualizar.isError && <Aviso>{mensajeDeError(actualizar.error)}</Aviso>}
      <Boton variante="peligro" disabled={actualizar.isPending} onClick={() => actualizar.mutate({ estado: 'cancelada' })}>
        Cancelar clase
      </Boton>
    </div>
  );
}
