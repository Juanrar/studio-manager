import { useEffect } from 'react';

export type ContenidoDelAviso =
  | {
      tipo: 'cambio';
      texto: string;
      todas?: { etiqueta: string; hacer: () => void } | undefined;
      deshacer?: (() => void) | undefined;
    }
  | { tipo: 'error'; texto: string };

const DURACION = 8000;

export function AvisoDeCambio({
  id,
  aviso,
  ocupado,
  alCerrar,
}: {
  id: number;
  aviso: ContenidoDelAviso;
  ocupado: boolean;
  alCerrar: (id: number) => void;
}) {
  useEffect(() => {
    const reloj = setTimeout(() => alCerrar(id), DURACION);
    return () => clearTimeout(reloj);
  }, [id, alCerrar]);

  const accion = 'rounded px-2 py-1 font-medium hover:bg-resalte disabled:pointer-events-none disabled:opacity-40';
  return (
    <div
      role={aviso.tipo === 'error' ? 'alert' : 'status'}
      className={`pointer-events-auto flex items-center gap-3 rounded-lg border py-2 pr-2 pl-3 shadow-2xl shadow-black/60 ${
        aviso.tipo === 'error' ? 'border-red-500/30 bg-red-950 text-red-200' : 'border-borde-fuerte bg-elevado'
      }`}
    >
      <span>{aviso.texto}</span>
      {aviso.tipo === 'cambio' && aviso.todas && (
        <button
          type="button"
          disabled={ocupado}
          className={`${accion} text-acento`}
          onClick={() => {
            aviso.todas!.hacer();
            alCerrar(id);
          }}
        >
          {aviso.todas.etiqueta}
        </button>
      )}
      {aviso.tipo === 'cambio' && aviso.deshacer && (
        <button
          type="button"
          disabled={ocupado}
          className={`${accion} text-tenue hover:text-texto`}
          onClick={() => {
            aviso.deshacer!();
            alCerrar(id);
          }}
        >
          Deshacer
        </button>
      )}
      {aviso.tipo === 'error' && (
        <button type="button" className={accion} onClick={() => alCerrar(id)}>
          Cerrar
        </button>
      )}
    </div>
  );
}
