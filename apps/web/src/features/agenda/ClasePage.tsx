import { useParams } from 'react-router';
import { Avatar, Aviso, Boton, Cargando, Celda, CeldaDeAcciones, Insignia, Pagina, Tabla } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearFechaLarga } from '../../lib/formato.ts';
import { useAsistencias, useDetalleDeClase, useQuitarAsistencia } from './api.ts';
import { EditarClase, ProfesorDeLaClase } from './EditarClase.tsx';
import { MostradorDeAsistencia } from './MostradorDeAsistencia.tsx';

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
      acciones={!cancelada && <EditarClase clase={datos} />}
      barra={
        <>
          <p className="text-tenue first-letter:uppercase">
            {formatearFechaLarga(datos.fecha)}, {datos.horaInicio} a {datos.horaFin}
            {datos.nivel !== null && ` · ${datos.nivel}`}
          </p>
          <ProfesorDeLaClase clase={datos} />
          {cancelada && <Insignia tono="rojo">Cancelada</Insignia>}
        </>
      }
    >
      <div className={`grid grid-cols-1 items-start gap-6 ${cancelada ? '' : 'lg:grid-cols-[minmax(0,1fr)_24rem]'}`}>
        {!cancelada && <MostradorDeAsistencia clase={datos} />}
        <div className="lg:col-start-1 lg:row-start-1">
          <ListaDeAsistencias claseId={id} />
        </div>
      </div>
    </Pagina>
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
      {asistencias.isError && <Aviso>{mensajeDeError(asistencias.error)}</Aviso>}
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
