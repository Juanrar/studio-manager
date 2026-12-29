import { useState } from 'react';
import type { ProfesorEnListado } from '@studio/shared';
import {
  Aviso,
  Avatar,
  Boton,
  Buscador,
  Cargando,
  Celda,
  Copiable,
  EnlaceDeFila,
  FilaConEnlace,
  Insignia,
  Interruptor,
  PaginaDeListado,
  Tabla,
  Vacio,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { abreviaturaDelDia, formatearPorcentaje } from '../../lib/formato.ts';
import { useProfesoresConClases } from './api.ts';
import { NuevoProfesor } from './ProfesorForm.tsx';

const COLUMNAS = ['Profesor', 'Porcentaje', 'Clases por semana', 'Días', 'Teléfono', 'Alias o CBU', 'Estado'];
const DATO_QUE_PARTE = 'en-tabla:whitespace-normal';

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

function resumenDelPie(profesores: ProfesorEnListado[]): string {
  const total = profesores.length;
  const activos = profesores.filter((profesor) => profesor.activo).length;
  return `${total} ${total === 1 ? 'profesor' : 'profesores'} · ${activos} ${activos === 1 ? 'activo' : 'activos'}`;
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
        <Boton onClick={() => setCreando(true)}>Nuevo profesor</Boton>
      }
    >
      {profesores.isPending && <Cargando />}
      {profesores.isError && <Aviso>{mensajeDeError(profesores.error)}</Aviso>}
      {visibles && (
        <>
          {visibles.length === 0 ? (
            <Vacio titulo="No hay profesores que coincidan con la búsqueda." />
          ) : (
            <Tabla enRenglones={58} columnas={COLUMNAS}>
              {visibles.map((profesor) => (
                <FilaDeProfesor key={profesor.id} profesor={profesor} />
              ))}
            </Tabla>
          )}
          <p className="mt-3.5 px-1 text-tenue">{resumenDelPie(visibles)}</p>
        </>
      )}

      {creando && <NuevoProfesor alTerminar={() => setCreando(false)} />}
    </PaginaDeListado>
  );
}

function FilaDeProfesor({ profesor }: { profesor: ProfesorEnListado }) {
  return (
    <FilaConEnlace elegida={false}>
      <Celda className="w-[24%] max-w-0 min-w-47 renglones:[&_a>span]:whitespace-normal">
        <span className="flex items-center gap-2.5">
          <Avatar nombre={profesor.nombre} mediano />
          <EnlaceDeFila a={`/profesores/${profesor.id}`} texto={`${profesor.apellido}, ${profesor.nombre}`} />
        </span>
      </Celda>
      <Celda etiqueta="Porcentaje" className="tabular-nums">
        {profesor.porcentajeVigenteBp === null ? '—' : formatearPorcentaje(profesor.porcentajeVigenteBp)}
      </Celda>
      <Celda etiqueta="Clases por semana" className="tabular-nums">
        {profesor.clasesPorSemana === 0 ? '—' : profesor.clasesPorSemana}
      </Celda>
      <Celda etiqueta="Días" className={`${DATO_QUE_PARTE} en-tabla:min-w-30`}>
        {profesor.diasConClase.length === 0 ? '—' : profesor.diasConClase.map(abreviaturaDelDia).join(', ')}
      </Celda>
      <Celda etiqueta="Teléfono" className={`${DATO_QUE_PARTE} tabular-nums en-tabla:min-w-36`}>
        <Copiable texto={profesor.telefono} />
      </Celda>
      <Celda etiqueta="Alias o CBU" className={`${DATO_QUE_PARTE} en-tabla:min-w-44 en-tabla:wrap-anywhere`}>
        <Copiable texto={profesor.aliasCbu} />
      </Celda>
      <Celda>{profesor.activo ? <Insignia tono="verde">Activo</Insignia> : <Insignia>Dado de baja</Insignia>}</Celda>
    </FilaConEnlace>
  );
}
