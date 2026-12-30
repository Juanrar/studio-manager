import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTelefono } from '../../lib/useMedia.ts';
import { BotonIcono, hayAlgo } from './index.tsx';

const FONDO = 'fixed z-20 flex justify-center before:fixed before:inset-0 before:-z-10 before:bg-black/25';

function useCierreConElFondo(alCerrar: () => void) {
  const bajoEnElFondo = useRef(false);
  const subioEnElFondo = useRef(false);
  return {
    onMouseDown: (evento: MouseEvent) => {
      bajoEnElFondo.current = evento.target === evento.currentTarget;
      if (bajoEnElFondo.current) evento.preventDefault();
    },
    onMouseUp: (evento: MouseEvent) => {
      subioEnElFondo.current = evento.target === evento.currentTarget;
    },
    onClick: (evento: MouseEvent) => {
      if (evento.target === evento.currentTarget && bajoEnElFondo.current && subioEnElFondo.current) alCerrar();
    },
  };
}

export function salvoMientrasGuarda(guardando: boolean, alCerrar: () => void) {
  return guardando ? () => {} : alCerrar;
}

const CON_FOCO_POSIBLE = 'a[href], button, input, select, textarea, [tabindex]';

function seVe(elemento: HTMLElement) {
  return elemento.checkVisibility?.({ visibilityProperty: true }) ?? true;
}

function enfocablesDe(contenedor: HTMLElement) {
  return [...contenedor.querySelectorAll<HTMLElement>(CON_FOCO_POSIBLE)].filter(
    (elemento) => elemento.tabIndex >= 0 && !elemento.matches(':disabled') && !elemento.closest('[inert]') && seVe(elemento),
  );
}

function perdioElFoco(contenedor: HTMLElement) {
  const enfocado = document.activeElement;
  if (enfocado === null || enfocado === document.body) return contenedor.querySelector('[role="dialog"]') === null;
  return enfocado.matches(':disabled') && enfocado.closest('[role="dialog"]') === contenedor;
}

function useFocoAdentro(contenedor: RefObject<HTMLDivElement | null>) {
  const [alDibujar] = useState(() => document.activeElement);
  const abridor = useRef(alDibujar);

  useEffect(() => {
    const dialogo = contenedor.current!;
    const antes = document.activeElement;
    if (antes !== document.body && !dialogo.contains(antes)) abridor.current = antes;
    if (!dialogo.contains(antes)) dialogo.focus();
    const vigia = new MutationObserver(() => {
      if (perdioElFoco(dialogo)) dialogo.focus();
    });
    vigia.observe(dialogo, { subtree: true, childList: true, attributeFilter: ['disabled'] });
    return () => {
      vigia.disconnect();
      const seCerro = !dialogo.isConnected && document.activeElement === document.body;
      const destino = abridor.current;
      if (seCerro && destino instanceof HTMLElement && destino.isConnected) destino.focus();
    };
  }, [contenedor]);
}

function TopeDeFoco({ contenedor, irA }: { contenedor: RefObject<HTMLDivElement | null>; irA: 'primero' | 'ultimo' }) {
  function darLaVuelta() {
    const dialogo = contenedor.current!;
    const destino = enfocablesDe(dialogo).at(irA === 'primero' ? 0 : -1);
    (destino ?? dialogo).focus();
  }

  return <span tabIndex={0} className="sr-only" onFocus={darLaVuelta} />;
}

type PropsDeDialogo = { titulo: string; alCerrar: () => void; children: ReactNode };

export function Dialogo({ abierto, ...props }: PropsDeDialogo & { abierto: boolean }) {
  return abierto ? <DialogoAbierto {...props} /> : null;
}

function DialogoAbierto({ titulo, alCerrar, children }: PropsDeDialogo) {
  const idTitulo = useId();
  const contenedor = useRef<HTMLDivElement>(null);
  const cierreConElFondo = useCierreConElFondo(alCerrar);
  const [relevaAOtro] = useState(() => document.querySelector('[data-dialogo]') !== null);
  useFocoAdentro(contenedor);

  function cerrarConEscape(evento: KeyboardEvent) {
    if (evento.key !== 'Escape' || evento.nativeEvent.isComposing) return;
    evento.stopPropagation();
    alCerrar();
  }

  return (
    <div
      className={`${FONDO} inset-x-0 top-0 h-dvh items-end max-md:pt-6 md:items-center md:p-4 ${relevaAOtro ? '' : 'fondo-entrando'}`}
      {...cierreConElFondo}
    >
      <TopeDeFoco contenedor={contenedor} irA="ultimo" />
      <div
        ref={contenedor}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        data-dialogo=""
        tabIndex={-1}
        className={`flex max-h-full w-full flex-col rounded-t-[14px] metal shadow-2xl shadow-black/20 outline-none md:max-w-lg md:rounded-b-[14px] ${relevaAOtro ? '' : 'dialogo-entrando hoja-entrando'}`}
        onClick={(evento) => evento.stopPropagation()}
        onKeyDown={cerrarConEscape}
      >
        <h2 id={idTitulo} className="flex-none px-5 pt-5 pb-3 text-base font-semibold">
          {titulo}
        </h2>
        <div className="min-h-0 scroll-pb-24 overflow-y-auto overscroll-contain px-5 pt-1 pb-5 has-data-pie:pb-0 md:rounded-b-[14px]">
          {children}
        </div>
      </div>
      <TopeDeFoco contenedor={contenedor} irA="primero" />
    </div>
  );
}

export function PieDeDialogo({ children }: { children: ReactNode }) {
  return (
    <div data-pie="" className="sticky bottom-0 -mx-5 -mt-3 flex justify-end gap-2 metal-sin-brillo px-5 pt-3 pb-5">
      {children}
    </div>
  );
}

export function Ventana({
  etiqueta,
  alCerrar,
  encabezado,
  accion,
  children,
}: {
  etiqueta: string;
  alCerrar: () => void;
  encabezado: ReactNode;
  accion?: ReactNode;
  children: ReactNode;
}) {
  const telefono = useTelefono();
  const contenedor = useRef<HTMLDivElement>(null);
  useFocoAdentro(contenedor);
  useEffect(() => {
    function alTeclear(evento: globalThis.KeyboardEvent) {
      if (evento.key === 'Escape' && document.querySelectorAll('[role="dialog"]').length === 1) alCerrar();
    }
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [alCerrar]);

  const cierreConElFondo = useCierreConElFondo(alCerrar);
  const botones = [
    hayAlgo(accion) && (
      <div
        key="accion"
        className="max-md:basis-full max-md:[&>button]:w-full max-md:[&>button]:justify-center md:-ml-0.5 md:flex md:items-center md:self-stretch"
      >
        {accion}
      </div>
    ),
    <BotonIcono key="cerrar" icono="cerrar" etiqueta="Cerrar" onClick={alCerrar} />,
  ];

  return (
    <div className={`${FONDO} fondo-entrando inset-0 items-center p-2 md:p-6`} {...cierreConElFondo}>
      <TopeDeFoco contenedor={contenedor} irA="ultimo" />
      <div
        ref={contenedor}
        role="dialog"
        aria-modal="true"
        aria-label={etiqueta}
        tabIndex={-1}
        className="dialogo-entrando flex max-h-full w-full max-w-5xl flex-col rounded-[14px] metal shadow-2xl shadow-black/20 outline-none max-md:h-full"
      >
        <div className="flex items-start gap-x-2 gap-y-3 px-4 pt-3 pb-3 max-md:flex-wrap md:gap-4 md:px-6 md:pt-5 md:pb-4">
          <div className="min-w-0 flex-1">{encabezado}</div>
          {telefono ? botones.toReversed() : botones}
        </div>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      </div>
      <TopeDeFoco contenedor={contenedor} irA="primero" />
    </div>
  );
}
