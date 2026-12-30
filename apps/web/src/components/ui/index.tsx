import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  KeyboardEvent,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { useId } from 'react';
import { Link } from 'react-router';
import { Icono, type NombreIcono } from './Icono.tsx';

export { Icono, type NombreIcono } from './Icono.tsx';
export { AvisoDeCambio, type ContenidoDelAviso } from './AvisoDeCambio.tsx';
export { Dialogo, PieDeDialogo, Ventana, salvoMientrasGuarda } from './Dialogos.tsx';
export { Cargando, Vacio } from './Estados.tsx';
export { Flotante, type Ancla } from './Flotante.tsx';
export { Segmentado } from './Segmentado.tsx';
export { Celda, CeldaDeAcciones, Fila, Tabla } from './Tabla.tsx';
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

export const hayAlgo = (nodo: ReactNode) => nodo !== undefined && nodo !== null && nodo !== false;

export function Pagina({
  titulo,
  imagen,
  volverA,
  acciones,
  controles,
  barra,
  children,
}: {
  titulo: ReactNode;
  imagen?: ReactNode;
  volverA?: { ruta: string; texto: string };
  acciones?: ReactNode;
  controles?: ReactNode;
  barra?: ReactNode;
  children: ReactNode;
}) {
  const encabezado = (
    <h1 className="min-w-0 flex-1 basis-44 text-[22px] leading-tight font-bold tracking-[-0.018em] max-md:text-xl">{titulo}</h1>
  );
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="relative flex flex-none flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 pb-2 max-md:gap-x-2 md:px-6 md:pt-4.5">
        {volverA !== undefined && (
          <Link to={volverA.ruta} className={`${claseDeBoton('secundario')} max-md:w-10 max-md:justify-center max-md:px-0`}>
            <Icono nombre="anterior" />
            <span className="max-md:sr-only">{volverA.texto}</span>
          </Link>
        )}
        {hayAlgo(imagen) ? (
          <div className="flex min-w-0 flex-1 basis-58 items-center gap-3">
            {imagen}
            {encabezado}
          </div>
        ) : (
          encabezado
        )}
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
    if (paso === undefined || evento.altKey || evento.metaKey || evento.ctrlKey) return;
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

export function FilaDeContacto({
  icono,
  etiqueta,
  valor,
  accion,
}: {
  icono: NombreIcono;
  etiqueta: string;
  valor: string | null;
  accion?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 p-3">
      <Icono nombre={icono} className="size-4 flex-none text-apagado" />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-apagado">{etiqueta}</div>
        <div className="wrap-anywhere">{valor ?? <span className="text-apagado">Vacío</span>}</div>
      </div>
      {valor !== null && accion}
    </li>
  );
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
    <span className={`inline-flex min-h-5 max-w-full items-center rounded px-1.5 py-0.5 text-xs font-medium wrap-anywhere ${estilosInsignia[tono]}`}>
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
