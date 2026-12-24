import { useState } from 'react';
import { Link } from 'react-router';
import type { ProfesorEnListado } from '@studio/shared';
import {
  Aviso,
  Avatar,
  Boton,
  Buscador,
  Cargando,
  Celda,
  Dialogo,
  Insignia,
  Interruptor,
  PaginaDeListado,
  Tabla,
  superficie,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { abreviaturaDelDia, formatearPorcentaje } from '../../lib/formato.ts';
import { useProfesoresConClases } from './api.ts';
import { NuevoProfesorForm } from './ProfesorForm.tsx';

const COLUMNAS = ['Profesor', 'Porcentaje', 'Clases por semana', 'Días', 'Teléfono', 'Alias o CBU', 'Estado'];

function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function coincide(profesor: ProfesorEnListado, busqueda: string): boolean {
  const buscado = sinTildes(busqueda.trim());
  return [
    `${profesor.nombre} ${profesor.apellido}`,
    `${profesor.apellido} ${profesor.nombre}`,
    profesor.dni ?? '',
  ].some((campo) => sinTildes(campo).includes(buscado));
}

export function ProfesoresPage() {
  const [texto, setTexto] = useState('');
  const [incluirInactivos, setIncluirInactivos] = useState(false);
  const [creando, setCreando] = useState(false);
  const profesores = useProfesoresConClases({ incluirInactivos });

  const visibles = profesores.data?.filter((profesor) => coincide(profesor, texto));

  return (
    <PaginaDeListado
      titulo="Profesores"
      interruptor={
        <Interruptor
          etiqueta="Mostrar dados de baja"
          checked={incluirInactivos}
          onChange={(evento) => setIncluirInactivos(evento.target.checked)}
        />
      }
      buscador={
        <Buscador
          etiqueta="Buscar profesor"
          placeholder="Buscar por nombre, apellido o DNI"
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
        />
      }
      acciones={
        <Boton className="max-md:h-10" onClick={() => setCreando(true)}>
          Nuevo profesor
        </Boton>
      }
    >
      {profesores.isPending && <Cargando />}
      {profesores.isError && <Aviso>{mensajeDeError(profesores.error)}</Aviso>}
      {visibles && (
        <>
          {visibles.length === 0 ? (
            <p className={`px-4 py-12 text-center text-tenue ${superficie}`}>No hay profesores que coincidan con la búsqueda.</p>
          ) : (
            <Tabla columnas={COLUMNAS}>
              {visibles.map((profesor) => (
                <FilaDeProfesor key={profesor.id} profesor={profesor} />
              ))}
            </Tabla>
          )}
          <p className="mt-3 text-apagado">
            {visibles.length} profesores · {visibles.filter((profesor) => profesor.activo).length} activos
          </p>
        </>
      )}

      <Dialogo titulo="Nuevo profesor" abierto={creando} alCerrar={() => setCreando(false)}>
        <NuevoProfesorForm alTerminar={() => setCreando(false)} />
      </Dialogo>
    </PaginaDeListado>
  );
}

function FilaDeProfesor({ profesor }: { profesor: ProfesorEnListado }) {
  return (
    <tr>
      <Celda>
        <Link
          to={`/profesores/${profesor.id}`}
          className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 font-medium hover:bg-resalte"
        >
          <Avatar nombre={profesor.nombre} />
          {profesor.apellido}, {profesor.nombre}
        </Link>
      </Celda>
      <Celda>{profesor.porcentajeVigenteBp === null ? '—' : formatearPorcentaje(profesor.porcentajeVigenteBp)}</Celda>
      <Celda>{profesor.clasesPorSemana === 0 ? '—' : profesor.clasesPorSemana}</Celda>
      <Celda>{profesor.diasConClase.length === 0 ? '—' : profesor.diasConClase.map(abreviaturaDelDia).join(', ')}</Celda>
      <Celda>{profesor.telefono ?? '—'}</Celda>
      <Celda>{profesor.aliasCbu ?? '—'}</Celda>
      <Celda>{profesor.activo ? <Insignia tono="verde">Activo</Insignia> : <Insignia>Dado de baja</Insignia>}</Celda>
    </tr>
  );
}
