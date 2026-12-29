import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export type Ancla = { left: number; right: number; top: number };

const MARGEN = 8;
const ALTO_PREVISTO = 460;

const entre = (minimo: number, valor: number, maximo: number) => Math.max(minimo, Math.min(valor, maximo));

export function Flotante({
  ancla,
  ancho,
  etiqueta,
  alCerrar,
  children,
}: {
  ancla: Ancla;
  ancho: number;
  etiqueta: string;
  alCerrar: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const alApretar = (evento: KeyboardEvent) => evento.key === 'Escape' && alCerrar();
    window.addEventListener('keydown', alApretar);
    return () => window.removeEventListener('keydown', alApretar);
  }, [alCerrar]);

  const cuadro = useRef<HTMLDivElement>(null);
  const [alto, setAlto] = useState(0);
  useLayoutEffect(() => {
    setAlto(cuadro.current!.scrollHeight);
  });

  const anchoQueEntra = Math.min(ancho, window.innerWidth - 2 * MARGEN);
  const entraALaDerecha = ancla.right + MARGEN + anchoQueEntra <= window.innerWidth;
  const izquierda = entraALaDerecha ? ancla.right + MARGEN : Math.max(MARGEN, ancla.left - anchoQueEntra - MARGEN);
  const arriba = entre(MARGEN, ancla.top, window.innerHeight - Math.max(ALTO_PREVISTO, alto + MARGEN));
  const altoLibre = window.innerHeight - 2 * MARGEN;
  const origenHorizontal = entre(0, (ancla.left + ancla.right) / 2 - izquierda, anchoQueEntra);
  const origen = `${origenHorizontal}px ${Math.max(0, ancla.top - arriba)}px`;

  return (
    <>
      <div className="fixed inset-0 z-20" onPointerDown={alCerrar} />
      <div
        ref={cuadro}
        role="dialog"
        aria-label={etiqueta}
        className={`flotante-entrando fixed z-20 rounded-lg border border-borde-fuerte bg-panel p-3 shadow-2xl shadow-black/20 ${alto > altoLibre ? 'overflow-y-auto' : ''}`}
        style={{ left: izquierda, top: arriba, width: anchoQueEntra, maxHeight: alto > altoLibre ? altoLibre : undefined, transformOrigin: origen }}
      >
        {children}
      </div>
    </>
  );
}
