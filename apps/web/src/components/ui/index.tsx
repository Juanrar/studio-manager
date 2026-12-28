import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  KeyboardEvent,
  MouseEvent,
  ReactNode,
  Ref,
  RefObject,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useMedia } from '../../lib/useMedia.ts';
import { Icono, type NombreIcono } from './Icono.tsx';

export { Icono, type NombreIcono } from './Icono.tsx';
export { Flotante, type Ancla } from './Flotante.tsx';
export { SelectorDeHora } from './SelectorDeHora.tsx';
export { Barras, BarrasConLinea, Dona, type PorcionDeDona } from './Graficos.tsx';
export { BuscadorDeOpciones } from './BuscadorDeOpciones.tsx';
export { Buscador, Copiable, EnlaceDeFila, FilaConEnlace, Interruptor, PaginaDeListado } from './Listado.tsx';

type VarianteBoton = 'primario' | 'secundario' | 'peligro';

const estilosBoton: Record<VarianteBoton, string> = {
  primario: 'bg-acento text-white hover:brightness-90',
  secundario: 'bg-resalte text-texto hover:brightness-95',
  peligro: 'border border-red-500/30 bg-red-500/15 text-red-800 hover:bg-red-500/25',
};

export const superficie = 'rounded-xl bg-panel shadow-superficie';

export const enfoque = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento';

export function claseDeBoton(variante: VarianteBoton = 'primario') {
  return `se-aprieta inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-medium whitespace-nowrap max-md:min-h-10 disabled:cursor-not-allowed disabled:opacity-50 ${enfoque} ${estilosBoton[variante]}`;
}

export function Boton({
  variante = 'primario',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: VarianteBoton }) {
  return <button type={type} className={`${claseDeBoton(variante)} ${className}`} {...props} />;
}

export function BotonIcono({
  icono,
  etiqueta,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icono: NombreIcono; etiqueta: string; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      className={`se-aprieta grid size-8 flex-none place-items-center rounded-lg text-tenue hover:bg-resalte hover:text-texto not-disabled:active:bg-resalte not-disabled:active:text-texto max-md:min-h-10 max-md:min-w-10 ${enfoque} ${className}`}
      {...props}
    >
      <Icono nombre={icono} />
    </button>
  );
}

const estiloEntrada =
  'w-full rounded-lg border border-borde-fuerte bg-panel px-2.5 py-1.5 text-texto placeholder:text-apagado focus:border-acento focus:outline-none focus:ring-1 focus:ring-acento max-md:min-h-10 max-md:text-base';

export function Campo({
  etiqueta,
  error,
  children,
}: {
  etiqueta: string;
  error?: string | undefined;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium text-tenue">
        {etiqueta}
      </label>
      {children(id)}
      {error !== undefined && <p className="text-red-700">{error}</p>}
    </div>
  );
}

export function Entrada({
  ref,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input ref={ref} className={`${estiloEntrada} ${className}`} {...props} />;
}

export function Selector({
  ref,
  className = '',
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLSelectElement> }) {
  return <select ref={ref} className={`${estiloEntrada} ${className}`} {...props} />;
}

export function AreaDeTexto({
  ref,
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return <textarea ref={ref} className={`${estiloEntrada} ${className}`} rows={3} {...props} />;
}

export function Casilla({
  etiqueta,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { etiqueta: string }) {
  return (
    <label className="flex items-center gap-2 text-tenue max-md:min-h-10">
      <input type="checkbox" {...props} />
      {etiqueta}
    </label>
  );
}

export function Aviso({ tipo = 'error', children }: { tipo?: 'error' | 'exito'; children: ReactNode }) {
  const estilo =
    tipo === 'error' ? 'border-red-500/30 bg-red-500/10 text-red-800' : 'border-green-500/30 bg-green-500/10 text-green-800';
  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-md border px-3 py-2 ${estilo}`}>
      {children}
    </div>
  );
}

export function Tabla({
  columnas,
  anchos,
  incrustada = false,
  children,
}: {
  columnas: readonly string[];
  anchos?: readonly string[];
  incrustada?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`overflow-x-auto ${incrustada ? '' : superficie}`}>
      <table className={`w-full border-collapse text-left ${anchos === undefined ? '' : 'min-w-4xl table-fixed'}`}>
        {anchos !== undefined && (
          <colgroup>
            {anchos.map((ancho, indice) => (
              <col key={indice} style={{ width: ancho }} />
            ))}
          </colgroup>
        )}
        <thead className={incrustada ? 'border-b border-borde-fuerte' : ''}>
          <tr>
            {columnas.map((columna) => (
              <th key={columna} scope="col" className="h-9 px-3 text-xs font-medium whitespace-nowrap text-apagado first:pl-3.5">
                {columna}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0 [&>tr:not(.bg-acento-fondo):hover]:bg-elevado">{children}</tbody>
      </table>
    </div>
  );
}

const estiloCelda = 'h-11 border-b border-borde px-3 whitespace-nowrap first:pl-3.5';

export function Celda({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <td className={`${estiloCelda} ${className}`}>{children}</td>;
}

export function CeldaDeAcciones({ children }: { children: ReactNode }) {
  return (
    <td className={estiloCelda}>
      <div className="flex justify-end gap-1.5 [&>a]:h-7 [&>a]:px-2.5 [&>button]:h-7 [&>button]:px-2.5">{children}</div>
    </td>
  );
}

function useCierreConElFondo(alCerrar: () => void) {
  const bajoEnElFondo = useRef(false);
  const subioEnElFondo = useRef(false);
  return {
    onMouseDown: (evento: MouseEvent) => {
      bajoEnElFondo.current = evento.target === evento.currentTarget;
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

function enfocablesDe(contenedor: HTMLElement) {
  return [...contenedor.querySelectorAll<HTMLElement>(CON_FOCO_POSIBLE)].filter(
    (elemento) => elemento.tabIndex >= 0 && !elemento.matches(':disabled'),
  );
}

function perdioElFoco(contenedor: HTMLElement) {
  const enfocado = document.activeElement;
  if (enfocado === null || enfocado === document.body) return true;
  return contenedor.contains(enfocado) && enfocado.matches(':disabled');
}

function useFocoAdentro(contenedor: RefObject<HTMLDivElement | null>) {
  const [abridor] = useState(() => document.activeElement);

  useEffect(() => {
    const dialogo = contenedor.current!;
    if (!dialogo.contains(document.activeElement)) dialogo.focus();
    const vigia = new MutationObserver(() => {
      if (perdioElFoco(dialogo)) dialogo.focus();
    });
    vigia.observe(dialogo, { subtree: true, childList: true, attributeFilter: ['disabled'] });
    return () => {
      vigia.disconnect();
      const seCerro = !dialogo.isConnected && document.activeElement === document.body;
      if (seCerro && abridor instanceof HTMLElement && abridor.isConnected) abridor.focus();
    };
  }, [contenedor, abridor]);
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
  useFocoAdentro(contenedor);

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/25 p-4"
      {...cierreConElFondo}
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) evento.preventDefault();
        cierreConElFondo.onMouseDown(evento);
      }}
    >
      <TopeDeFoco contenedor={contenedor} irA="ultimo" />
      <div
        ref={contenedor}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className="dialogo-entrando w-full max-w-lg rounded-[14px] bg-panel p-5 shadow-2xl shadow-black/20 outline-none"
        onClick={(evento) => evento.stopPropagation()}
      >
        <h2 id={idTitulo} className="mb-4 text-base font-semibold">
          {titulo}
        </h2>
        {children}
      </div>
      <TopeDeFoco contenedor={contenedor} irA="primero" />
    </div>
  );
}

const hayAlgo = (nodo: ReactNode) => nodo !== undefined && nodo !== null && nodo !== false;

export function Pagina({
  titulo,
  volverA,
  acciones,
  controles,
  barra,
  children,
}: {
  titulo: ReactNode;
  volverA?: { ruta: string; texto: string };
  acciones?: ReactNode;
  controles?: ReactNode;
  barra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="relative flex flex-none flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 pb-2 max-md:gap-x-2 md:px-6 md:pt-4.5">
        {volverA !== undefined && (
          <Link to={volverA.ruta} className={`${claseDeBoton('secundario')} max-md:w-10 max-md:justify-center max-md:px-0`}>
            <Icono nombre="anterior" />
            <span className="max-md:sr-only">{volverA.texto}</span>
          </Link>
        )}
        <h1 className="min-w-0 flex-1 basis-44 text-[22px] leading-tight font-bold tracking-[-0.018em] max-md:text-xl">{titulo}</h1>
        {hayAlgo(acciones) && <div className="ml-auto flex flex-wrap items-center gap-2">{acciones}</div>}
        {controles}
      </header>
      {hayAlgo(barra) && (
        <div className="flex min-h-8 flex-none flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-1 md:px-6">
          {barra}
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-auto px-4 pt-3 pb-6 md:px-6">{children}</div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-linear-to-b from-fondo to-transparent" />
      </div>
    </section>
  );
}

const VENTANA_DE_TELEFONO = '(width < 48rem)';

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
  const angosta = useMedia(VENTANA_DE_TELEFONO);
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
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/25 p-2 md:p-6" {...cierreConElFondo}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={etiqueta}
        className="dialogo-entrando flex max-h-full w-full max-w-5xl flex-col rounded-[14px] bg-panel shadow-2xl shadow-black/20 max-md:h-full"
      >
        <div className="flex items-start gap-x-2 gap-y-3 px-4 pt-3 pb-3 max-md:flex-wrap md:gap-4 md:px-6 md:pt-5 md:pb-4">
          <div className="min-w-0 flex-1">{encabezado}</div>
          {angosta ? botones.toReversed() : botones}
        </div>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      </div>
    </div>
  );
}

export type Pestana<T extends string> = { id: T; texto: string; icono: NombreIcono };

const PASO_CON_FLECHA: Record<string, number | undefined> = { ArrowRight: 1, ArrowLeft: -1 };

export function Pestanas<T extends string>({
  pestanas,
  activa,
  alCambiar,
  repartidas = false,
  children,
}: {
  pestanas: readonly Pestana<T>[];
  activa: T;
  alCambiar: (id: T) => void;
  repartidas?: boolean;
  children: ReactNode;
}) {
  const base = useId();
  const idDe = (id: T) => `${base}-${id}`;

  function moverConFlechas(evento: KeyboardEvent) {
    const paso = PASO_CON_FLECHA[evento.key];
    if (paso === undefined) return;
    const actual = pestanas.findIndex((pestana) => pestana.id === activa);
    const siguiente = pestanas[(actual + paso + pestanas.length) % pestanas.length]!;
    alCambiar(siguiente.id);
    document.getElementById(idDe(siguiente.id))?.focus();
  }

  return (
    <>
      <div
        role="tablist"
        className={`flex gap-1 border-b border-borde-fuerte px-4 md:px-6 ${repartidas ? 'max-md:gap-0 max-md:px-2' : ''}`}
        onKeyDown={moverConFlechas}
      >
        {pestanas.map((pestana) => {
          const elegida = pestana.id === activa;
          return (
            <button
              key={pestana.id}
              id={idDe(pestana.id)}
              type="button"
              role="tab"
              aria-selected={elegida}
              aria-controls={`${base}-panel`}
              tabIndex={elegida ? 0 : -1}
              onClick={() => alCambiar(pestana.id)}
              className={`se-aprieta -mb-px flex items-center gap-1.5 border-b px-1.5 py-2.5 font-medium not-disabled:active:text-texto max-md:min-h-10 ${enfoque} ${repartidas ? 'max-md:flex-1 max-md:justify-center' : ''} ${elegida ? 'border-texto text-texto' : 'border-transparent text-apagado hover:text-texto'}`}
            >
              <Icono nombre={pestana.icono} className={repartidas ? 'size-4 max-md:hidden' : 'size-4'} />
              {pestana.texto}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={idDe(activa)}>
        {children}
      </div>
    </>
  );
}

export function Cargando() {
  return <p className="text-apagado">Cargando…</p>;
}

export type TonoInsignia = 'gris' | 'verde' | 'rojo' | 'ambar' | 'azul' | 'violeta';

const estilosInsignia: Record<TonoInsignia, string> = {
  gris: 'bg-neutral-500/20 text-neutral-700',
  verde: 'bg-green-500/15 text-green-800',
  rojo: 'bg-red-500/15 text-red-800',
  ambar: 'bg-amber-500/15 text-amber-800',
  azul: 'bg-blue-500/15 text-blue-800',
  violeta: 'bg-violet-500/15 text-violet-800',
};

export function Insignia({ children, tono = 'gris' }: { children: ReactNode; tono?: TonoInsignia }) {
  return (
    <span className={`inline-flex h-5 items-center rounded px-1.5 text-xs font-medium whitespace-nowrap ${estilosInsignia[tono]}`}>
      {children}
    </span>
  );
}

const COLORES_AVATAR = ['#e5484d', '#f76b15', '#d9a400', '#30a46c', '#12a594', '#0090ff', '#3e63dd', '#8e4ec6', '#d6409f', '#978365'];

export function colorDeNombre(nombre: string): string {
  const indice = [...nombre].reduce((suma, letra) => suma + letra.charCodeAt(0), 0) % COLORES_AVATAR.length;
  return COLORES_AVATAR[indice]!;
}

function medidaDeAvatar(mediano: boolean, grande: boolean): string {
  if (grande) return 'size-11 text-lg';
  return mediano ? 'size-[26px] text-xs' : 'size-4 text-[9px]';
}

export function Avatar({ nombre, mediano = false, grande = false }: { nombre: string; mediano?: boolean; grande?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid flex-none place-items-center rounded-full font-semibold text-white ${medidaDeAvatar(mediano, grande)}`}
      style={{ backgroundColor: colorDeNombre(nombre) }}
    >
      {nombre.charAt(0).toUpperCase()}
    </span>
  );
}
