import { useRef, type KeyboardEvent } from 'react';
import { enfoque } from './index.tsx';

const PASO_CON_FLECHA: Record<string, number | undefined> = { ArrowRight: 1, ArrowLeft: -1 };

export function Segmentado<T extends string>({
  etiqueta,
  opciones,
  elegida,
  alElegir,
  className = '',
}: {
  etiqueta: string;
  opciones: readonly { id: T; texto: string }[];
  elegida: T;
  alElegir: (id: T) => void;
  className?: string;
}) {
  const grupo = useRef<HTMLDivElement>(null);

  function moverConFlechas(evento: KeyboardEvent) {
    const paso = PASO_CON_FLECHA[evento.key];
    if (paso === undefined || evento.altKey || evento.metaKey || evento.ctrlKey) return;
    evento.preventDefault();
    const botones = [...grupo.current!.querySelectorAll('button')];
    const actual = botones.indexOf(evento.target as HTMLButtonElement);
    const siguiente = (actual + paso + opciones.length) % opciones.length;
    botones[siguiente]!.focus();
    alElegir(opciones[siguiente]!.id);
  }

  return (
    <div ref={grupo} role="group" aria-label={etiqueta} className={`flex rounded-lg bg-resalte p-0.5 ${className}`} onKeyDown={moverConFlechas}>
      {opciones.map((opcion) => (
        <button
          key={opcion.id}
          type="button"
          aria-pressed={elegida === opcion.id}
          onClick={() => alElegir(opcion.id)}
          className={`se-aprieta h-7 rounded-md px-2 font-medium sm:px-3.5 max-md:min-h-10 max-md:min-w-10 ${enfoque} ${
            elegida === opcion.id ? 'bg-panel text-texto shadow-sm shadow-black/15' : 'text-tenue hover:text-texto'
          }`}
        >
          {opcion.texto}
        </button>
      ))}
    </div>
  );
}
