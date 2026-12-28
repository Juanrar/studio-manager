import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FilaDelRanking } from '@studio/shared';
import { Boton, Entrada, Icono, enfoque, superficie } from '../../components/ui/index.tsx';
import { formatearPesos } from '../../lib/formato.ts';
import { useMedia, useTelefono } from '../../lib/useMedia.ts';
import { sueldoDe } from './sueldo.ts';

export const LISTA_O_DETALLE = '(width < 64rem)';

function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function coincideConBusqueda(fila: FilaDelRanking, busqueda: string): boolean {
  const nombre = sinTildes(`${fila.profesor.nombre} ${fila.profesor.apellido}`);
  return sinTildes(busqueda)
    .split(/\s+/)
    .filter((palabra) => palabra !== '')
    .every((palabra) => nombre.includes(palabra));
}

function apellidoYNombre(fila: FilaDelRanking): string {
  return `${fila.profesor.apellido}, ${fila.profesor.nombre}`;
}

function ordenarPorApellido(profesores: FilaDelRanking[]): FilaDelRanking[] {
  return [...profesores].sort((a, b) => apellidoYNombre(a).localeCompare(apellidoYNombre(b), 'es'));
}

export function ListaDeProfesores({
  profesores,
  elegido,
  alElegir,
  alVolver,
  datoDe,
  sinElegido,
  children,
}: {
  profesores: FilaDelRanking[];
  elegido: number | null;
  alElegir: (id: number) => void;
  alVolver: () => void;
  datoDe: (fila: FilaDelRanking) => ReactNode;
  sinElegido: string;
  children: ReactNode;
}) {
  const [busqueda, setBusqueda] = useState('');
  const filtrados = ordenarPorApellido(profesores).filter((fila) => coincideConBusqueda(fila, busqueda));

  const telefono = useTelefono();
  const listaODetalle = useMedia(LISTA_O_DETALLE);
  const lista = useRef<HTMLUListElement>(null);
  const volver = useRef<HTMLDivElement>(null);
  const elegidoAntes = useRef(elegido);

  useEffect(() => {
    const anterior = elegidoAntes.current;
    elegidoAntes.current = elegido;
    if (!listaODetalle || anterior === elegido) return;
    if (elegido !== null) volver.current?.querySelector('button')?.focus();
    else lista.current?.querySelector<HTMLButtonElement>(`[data-profesor="${anterior}"]`)?.focus();
  }, [elegido, listaODetalle]);

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:min-h-[28rem] lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)]">
      {elegido !== null && (
        <div ref={volver} className="lg:hidden">
          <Boton variante="secundario" onClick={alVolver}>
            <Icono nombre="anterior" />
            Volver a la lista
          </Boton>
        </div>
      )}
      <div className={`flex min-w-0 flex-col gap-2 ${elegido === null ? '' : 'max-lg:hidden'}`}>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-apagado">
            <Icono nombre="persona" />
          </span>
          <Entrada
            autoFocus={!telefono}
            aria-label="Buscar profesor"
            placeholder="Buscar profesor por nombre o apellido"
            className="pl-8"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            onKeyDown={(evento) => {
              const primero = filtrados[0];
              if (evento.key === 'Enter' && primero !== undefined) alElegir(primero.profesor.id);
            }}
          />
        </div>
        {filtrados.length === 0 && (
          <p className="px-3 py-2 text-apagado">
            {profesores.length === 0 ? 'No hay profesores en este mes.' : 'Ningún profesor con ese nombre.'}
          </p>
        )}
        <ul ref={lista} aria-label="Profesores" className={`${superficie} flex flex-col overflow-hidden empty:hidden`}>
          {filtrados.map((fila) => {
            const activo = fila.profesor.id === elegido;
            return (
              <li key={fila.profesor.id} className="border-b border-borde last:border-b-0">
                <button
                  type="button"
                  aria-current={activo}
                  data-profesor={fila.profesor.id}
                  onClick={() => alElegir(fila.profesor.id)}
                  className={`se-aprieta flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left focus-visible:-outline-offset-2! ${enfoque} ${activo ? 'bg-acento-fondo' : 'hover:bg-elevado active:bg-resalte'}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium wrap-anywhere">{apellidoYNombre(fila)}</span>
                    <span className="text-xs tabular-nums text-tenue">{formatearPesos(sueldoDe(fila))}</span>
                  </span>
                  {datoDe(fila)}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <section
        aria-label="Profesor elegido"
        className={`${superficie} min-w-0 p-4 ${elegido === null ? 'max-lg:hidden' : ''}`}
      >
        {elegido === null ? <p className="text-apagado">{sinElegido}</p> : children}
      </section>
    </div>
  );
}
