import { useId, useState } from 'react';
import type { Horario } from '@studio/shared';
import { Aviso, BotonIcono, Cargando, Interruptor, superficie } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { DIAS_DE_LA_SEMANA, nombreDelDia } from '../../lib/formato.ts';
import { useHorarios } from '../horarios/api.ts';
import { FilaDeLectura, FilaEnEdicion } from './FilaDeHorario.tsx';

type Edicion = { tipo: 'existente'; horarioId: number } | { tipo: 'nueva'; diaSemana: number } | null;

export function HorarioDelProfesor({ profesorId }: { profesorId: number }) {
  const [incluirInactivos, setIncluirInactivos] = useState(false);
  const horarios = useHorarios({ profesorId, incluirInactivos });
  const [edicion, setEdicion] = useState<Edicion>(null);

  const terminar = (cual: Edicion) => setEdicion((actual) => (actual === cual ? null : actual));

  const agregar = (diaSemana: number) =>
    setEdicion((actual) =>
      actual?.tipo === 'nueva' && actual.diaSemana === diaSemana ? actual : { tipo: 'nueva', diaSemana },
    );

  return (
    <div className="flex flex-col gap-3 px-4 pt-4 md:px-6">
      <div className="flex">
        <Interruptor
          etiqueta="Mostrar clases dadas de baja"
          checked={incluirInactivos}
          onChange={(evento) => setIncluirInactivos(evento.target.checked)}
        />
      </div>
      {horarios.isPending && <Cargando />}
      {horarios.isError && <Aviso>{mensajeDeError(horarios.error)}</Aviso>}
      {horarios.data && (
        <div className={superficie}>
          {DIAS_DE_LA_SEMANA.map((_, indice) => (
            <DiaDelHorario
              key={indice}
              diaSemana={indice + 1}
              horarios={horarios.data.filter((horario) => horario.diaSemana === indice + 1)}
              profesorId={profesorId}
              edicion={edicion}
              alEditar={setEdicion}
              alAgregar={agregar}
              alTerminar={terminar}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function DiaDelHorario({
  diaSemana,
  horarios,
  profesorId,
  edicion,
  alEditar,
  alAgregar,
  alTerminar,
}: {
  diaSemana: number;
  horarios: Horario[];
  profesorId: number;
  edicion: Edicion;
  alEditar: (edicion: Edicion) => void;
  alAgregar: (diaSemana: number) => void;
  alTerminar: (edicion: Edicion) => void;
}) {
  const idTitulo = useId();
  const nombre = nombreDelDia(diaSemana);
  const hayNueva = edicion?.tipo === 'nueva' && edicion.diaSemana === diaSemana;
  const vacio = horarios.length === 0 && !hayNueva;

  return (
    <section
      aria-labelledby={idTitulo}
      className={`grid items-center gap-x-3 border-b border-borde px-3 py-1.5 last:border-b-0 md:grid-cols-[6rem_auto_minmax(0,1fr)] md:items-start md:px-4 md:py-2 ${vacio ? 'grid-cols-[6rem_minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_auto] gap-y-1'}`}
    >
      <h3 id={idTitulo} className="col-start-1 row-start-1 font-medium md:flex md:min-h-11 md:items-center">
        {nombre}
      </h3>
      <BotonIcono
        icono="mas"
        etiqueta={`Agregar una clase el ${nombre.toLowerCase()}`}
        onClick={() => alAgregar(diaSemana)}
        className={`row-start-1 border border-borde-fuerte md:col-start-2 md:mt-1.5 ${vacio ? 'col-start-3' : 'col-start-2'}`}
      />
      <div
        className={`@container min-w-0 md:col-span-1 md:col-start-3 md:row-start-1 ${vacio ? 'col-start-2 row-start-1' : 'col-span-2 row-start-2'}`}
      >
        {vacio ? (
          <p className="flex min-h-10 items-center text-apagado md:min-h-11 md:px-2">Sin clases</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {horarios.map((horario) =>
              edicion?.tipo === 'existente' && edicion.horarioId === horario.id ? (
                <FilaEnEdicion
                  key={horario.id}
                  horario={horario}
                  diaSemana={diaSemana}
                  profesorId={profesorId}
                  alTerminar={() => alTerminar(edicion)}
                />
              ) : (
                <FilaDeLectura
                  key={horario.id}
                  horario={horario}
                  alEditar={() => alEditar({ tipo: 'existente', horarioId: horario.id })}
                />
              ),
            )}
            {hayNueva && (
              <FilaEnEdicion
                key="nueva"
                diaSemana={diaSemana}
                profesorId={profesorId}
                alTerminar={() => alTerminar(edicion)}
              />
            )}
          </ul>
        )}
      </div>
    </section>
  );
}
