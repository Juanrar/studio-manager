import { useId, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import type { Profesor } from '@studio/shared';
import {
  Aviso,
  Avatar,
  Boton,
  Cargando,
  Icono,
  Insignia,
  Pagina,
  Pestanas,
  superficie,
  type NombreIcono,
  type Pestana,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearPorcentaje } from '../../lib/formato.ts';
import { useHorarios } from '../horarios/api.ts';
import { useActualizarProfesor, useProfesor } from './api.ts';
import { HorarioDelProfesor } from './HorarioDelProfesor.tsx';
import { HistorialDePorcentajes } from './PorcentajesDelProfesor.tsx';
import { EditarProfesor } from './ProfesorForm.tsx';

type IdPestana = 'horario' | 'datos' | 'porcentajes';

const PESTANAS: Pestana<IdPestana>[] = [
  { id: 'horario', texto: 'Horario', icono: 'horarios' },
  { id: 'datos', texto: 'Datos', icono: 'lista' },
  { id: 'porcentajes', texto: 'Porcentajes', icono: 'porcentaje' },
];

const VOLVER = { ruta: '/profesores', texto: 'Profesores' };
const TARJETA_DE_PESTANA = `${superficie} max-w-2xl p-4 md:p-6`;

export function FichaProfesorPage() {
  const id = Number(useParams().id);
  const profesor = useProfesor(id);

  if (profesor.data === undefined) {
    return (
      <Pagina titulo="Profesor" volverA={VOLVER}>
        {profesor.isError ? <Aviso>{mensajeDeError(profesor.error)}</Aviso> : <Cargando />}
      </Pagina>
    );
  }
  return <Ficha key={profesor.data.id} profesor={profesor.data} />;
}

function Ficha({ profesor }: { profesor: Profesor }) {
  const [pestana, setPestana] = useState<IdPestana>('horario');
  const horarios = useHorarios({ profesorId: profesor.id });
  const nombre = `${profesor.nombre} ${profesor.apellido}`;
  const porSemana = horarios.data?.filter((horario) => horario.activo).length;

  const titulo = (
    <span className="flex items-center gap-3">
      <Avatar nombre={profesor.nombre} grande />
      <span className="min-w-0 wrap-anywhere">{nombre}</span>
    </span>
  );
  const resumen = (
    <div className="flex flex-wrap gap-1.5">
      {profesor.activo ? <Insignia tono="verde">Activo</Insignia> : <Insignia>Dado de baja</Insignia>}
      {profesor.porcentajeVigenteBp !== null && (
        <Insignia tono="violeta">{formatearPorcentaje(profesor.porcentajeVigenteBp)} por alumno</Insignia>
      )}
      {porSemana !== undefined && (
        <Insignia tono="azul">
          {porSemana} {porSemana === 1 ? 'clase' : 'clases'} por semana
        </Insignia>
      )}
    </div>
  );

  return (
    <Pagina titulo={titulo} volverA={VOLVER} barra={resumen}>
      <div className="-mx-4 md:-mx-6">
        <Pestanas pestanas={PESTANAS} activa={pestana} alCambiar={setPestana}>
          {pestana === 'horario' && <HorarioDelProfesor profesorId={profesor.id} />}
          {pestana === 'datos' && <Datos profesor={profesor} />}
          {pestana === 'porcentajes' && (
            <div className={`${TARJETA_DE_PESTANA} mx-4 mt-4 md:mx-6`}>
              <HistorialDePorcentajes profesorId={profesor.id} />
            </div>
          )}
        </Pestanas>
      </div>
    </Pagina>
  );
}

function Titulo({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-[15px] font-semibold">
      {children}
    </h2>
  );
}

function FilaDeContacto({ icono, etiqueta, valor }: { icono: NombreIcono; etiqueta: string; valor: string | null }) {
  return (
    <li className="flex items-center gap-3 p-3">
      <Icono nombre={icono} className="size-4 flex-none text-apagado" />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-apagado">{etiqueta}</div>
        <div className="wrap-anywhere">{valor ?? <span className="text-apagado">Vacío</span>}</div>
      </div>
    </li>
  );
}

function Datos({ profesor }: { profesor: Profesor }) {
  const actualizar = useActualizarProfesor();
  const [editando, setEditando] = useState(false);
  const idContacto = useId();
  const idIdentidad = useId();

  return (
    <div className={`${TARJETA_DE_PESTANA} mx-4 mt-4 flex flex-col gap-6 md:mx-6`}>
      <section aria-labelledby={idContacto}>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <Titulo id={idContacto}>Contacto</Titulo>
          <div className="flex gap-2">
            <Boton variante="secundario" onClick={() => setEditando(true)}>
              Editar
            </Boton>
            <Boton
              variante="secundario"
              disabled={actualizar.isPending}
              onClick={() => actualizar.mutate({ id: profesor.id, datos: { activo: !profesor.activo } })}
            >
              {profesor.activo ? 'Dar de baja' : 'Reactivar'}
            </Boton>
          </div>
        </div>
        {actualizar.isError && (
          <div className="mb-2.5">
            <Aviso>{mensajeDeError(actualizar.error)}</Aviso>
          </div>
        )}
        <ul className="flex flex-col divide-y divide-borde rounded-md border border-borde">
          <FilaDeContacto icono="telefono" etiqueta="Teléfono" valor={profesor.telefono} />
          <FilaDeContacto icono="correo" etiqueta="Email" valor={profesor.email} />
          <FilaDeContacto icono="billetera" etiqueta="Alias o CBU" valor={profesor.aliasCbu} />
        </ul>
      </section>

      <section aria-labelledby={idIdentidad}>
        <div className="mb-2.5">
          <Titulo id={idIdentidad}>Identidad</Titulo>
        </div>
        <dl>
          <dt className="text-xs text-apagado">DNI</dt>
          <dd className="mt-0.5 wrap-anywhere tabular-nums">{profesor.dni ?? <span className="text-apagado">Vacío</span>}</dd>
        </dl>
      </section>

      {editando && <EditarProfesor profesor={profesor} alTerminar={() => setEditando(false)} />}
    </div>
  );
}
