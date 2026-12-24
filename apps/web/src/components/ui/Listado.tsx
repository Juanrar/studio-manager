import type { InputHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';
import { useMedia } from '../../lib/useMedia.ts';
import { Icono, Pagina, enfoque } from './index.tsx';

const NO_ENTRA_EN_UNA_FILA = '(width < 1100px)';

export function PaginaDeListado({
  titulo,
  interruptor,
  buscador,
  acciones,
  children,
}: {
  titulo: string;
  interruptor: ReactNode;
  buscador: ReactNode;
  acciones: ReactNode;
  children: ReactNode;
}) {
  const angosta = useMedia(NO_ENTRA_EN_UNA_FILA);
  if (angosta) {
    return (
      <Pagina
        titulo={titulo}
        acciones={acciones}
        barra={
          <>
            <div className="w-full">{buscador}</div>
            {interruptor}
          </>
        }
      >
        {children}
      </Pagina>
    );
  }
  return (
    <Pagina
      titulo={titulo}
      acciones={
        <div className="flex items-center gap-4">
          {interruptor}
          <div className="w-[270px]">{buscador}</div>
          {acciones}
        </div>
      }
    >
      {children}
    </Pagina>
  );
}

export function Buscador({
  etiqueta,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & { etiqueta: string }) {
  return (
    <div className="relative">
      <Icono nombre="lupa" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-tenue" />
      <input
        type="search"
        aria-label={etiqueta}
        className="h-8 w-full rounded-lg bg-resalte pr-2.5 pl-[33px] text-texto outline-hidden placeholder:text-tenue focus:bg-panel focus:ring-2 focus:ring-acento max-md:h-10 max-md:text-base"
        {...props}
      />
    </div>
  );
}

export function Interruptor({
  etiqueta,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role' | 'className'> & { etiqueta: string }) {
  return (
    <label className="flex min-h-8 cursor-pointer items-center gap-2 whitespace-nowrap text-tenue">
      {etiqueta}
      <input
        type="checkbox"
        role="switch"
        className={`h-5 w-[34px] flex-none cursor-pointer appearance-none rounded-full bg-apagado/80 p-0.5 before:block before:size-4 before:rounded-full before:bg-white before:shadow-sm before:transition-transform before:duration-200 before:ease-out checked:bg-acento checked:before:translate-x-3.5 motion-reduce:before:transition-none ${enfoque}`}
        {...props}
      />
    </label>
  );
}

export function FilaConEnlace({ elegida, children }: { elegida: boolean; children: ReactNode }) {
  return (
    <tr
      className={`relative isolate after:pointer-events-none after:absolute after:right-0 after:bottom-0 after:left-[50px] after:h-px after:bg-borde last:after:hidden has-[a:focus-visible]:after:hidden [&>td]:border-b-0 ${elegida ? 'bg-acento-fondo' : 'has-[a:active]:bg-borde!'}`}
    >
      {children}
    </tr>
  );
}

export function EnlaceDeFila({ a, texto }: { a: string; texto: string }) {
  return (
    <Link
      to={a}
      className="font-medium after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-acento"
    >
      <span title={texto} className="relative z-1 block max-w-46 truncate">
        {texto}
      </span>
    </Link>
  );
}

export function Copiable({ texto }: { texto: string | null }) {
  if (texto === null) return '—';
  return <span className="relative z-1 cursor-text select-text">{texto}</span>;
}
