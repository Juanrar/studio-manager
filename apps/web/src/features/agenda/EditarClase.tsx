import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { Clase, PersonaResumen } from '@studio/shared';
import { Aviso, Boton, BotonIcono, Dialogo, Icono, Insignia, enfoque, type NombreIcono } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearFechaLarga } from '../../lib/formato.ts';
import { useActualizarClase } from './api.ts';

const nombreDe = (persona: PersonaResumen) => `${persona.nombre} ${persona.apellido}`;

function titularDe(clase: Clase) {
  return clase.profesorTitular ?? clase.profesor;
}

function esSuplencia(clase: Clase) {
  return clase.profesor.id !== titularDe(clase).id;
}

export function ProfesorDeLaClase({ clase }: { clase: Clase }) {
  return (
    <span className="flex items-center gap-2 text-tenue">
      <Icono nombre="profesores" className="size-4 text-apagado" />
      {nombreDe(clase.profesor)}
      {esSuplencia(clase) && <Insignia tono="ambar">suplente de {nombreDe(titularDe(clase))}</Insignia>}
    </span>
  );
}

function useCerrarAlSalir(
  abierto: boolean,
  contenedor: RefObject<HTMLElement | null>,
  { alEscapar, alTocarAfuera }: { alEscapar: () => void; alTocarAfuera: () => void },
) {
  useEffect(() => {
    if (!abierto) return;
    function alTeclear(evento: KeyboardEvent) {
      if (evento.key === 'Escape') alEscapar();
    }
    function alTocar(evento: PointerEvent) {
      if (!contenedor.current?.contains(evento.target as Node)) alTocarAfuera();
    }
    document.addEventListener('keydown', alTeclear);
    document.addEventListener('pointerdown', alTocar);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      document.removeEventListener('pointerdown', alTocar);
    };
  }, [abierto, contenedor, alEscapar, alTocarAfuera]);
}

const DESTINO_CON_TECLA: Record<string, ((actual: number, cantidad: number) => number) | undefined> = {
  ArrowDown: (actual, cantidad) => (actual + 1) % cantidad,
  ArrowUp: (actual, cantidad) => (actual - 1 + cantidad) % cantidad,
  Home: () => 0,
  End: (_actual, cantidad) => cantidad - 1,
};

function itemsHabilitados(menu: HTMLElement) {
  return [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')];
}

function moverEntreItems(evento: ReactKeyboardEvent<HTMLElement>) {
  const destino = DESTINO_CON_TECLA[evento.key];
  if (destino === undefined) return;
  evento.preventDefault();
  const items = itemsHabilitados(evento.currentTarget);
  const actual = items.indexOf(document.activeElement as HTMLButtonElement);
  items[destino(actual, items.length)]?.focus();
}

function ResumenDeLaClase({ clase }: { clase: Clase }) {
  return (
    <p className="text-tenue">
      {clase.estilo} · {formatearFechaLarga(clase.fecha)}, {clase.horaInicio} a {clase.horaFin}
    </p>
  );
}

type Paso = 'ninguno' | 'cancelar';

export function EditarClase({ clase }: { clase: Clase }) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [paso, setPaso] = useState<Paso>('ninguno');
  const contenedor = useRef<HTMLDivElement>(null);
  const lapiz = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const cerrarMenu = useCallback(() => setMenuAbierto(false), []);
  const cerrarMenuYVolverAlLapiz = useCallback(() => {
    setMenuAbierto(false);
    lapiz.current?.focus();
  }, []);
  useCerrarAlSalir(menuAbierto, contenedor, { alEscapar: cerrarMenuYVolverAlLapiz, alTocarAfuera: cerrarMenu });

  useEffect(() => {
    if (menuAbierto && menu.current) itemsHabilitados(menu.current)[0]?.focus();
  }, [menuAbierto]);

  function abrir(siguiente: Paso) {
    setMenuAbierto(false);
    setPaso(siguiente);
  }

  function cerrarDialogo() {
    setPaso('ninguno');
    lapiz.current?.focus();
  }

  return (
    <div ref={contenedor} className="relative">
      <BotonIcono
        ref={lapiz}
        icono="lapiz"
        etiqueta="Editar clase"
        aria-haspopup="menu"
        aria-expanded={menuAbierto}
        onClick={() => setMenuAbierto(!menuAbierto)}
      />
      {menuAbierto && (
        <div
          ref={menu}
          role="menu"
          aria-label="Editar clase"
          onKeyDown={moverEntreItems}
          className="absolute top-full right-0 z-10 mt-1 w-60 rounded-md border border-borde-fuerte bg-panel p-1 shadow-2xl shadow-black/60"
        >
          <ItemDeMenu icono="profesores" alElegir={cerrarMenuYVolverAlLapiz}>
            Registrar suplencia…
          </ItemDeMenu>
          {esSuplencia(clase) && (
            <ItemDeMenu icono="historial" alElegir={cerrarMenuYVolverAlLapiz}>
              Volver a {nombreDe(titularDe(clase))}
            </ItemDeMenu>
          )}
          <div role="separator" className="my-1 border-t border-borde" />
          <ItemDeMenu icono="cerrar" peligro alElegir={() => abrir('cancelar')}>
            Cancelar clase…
          </ItemDeMenu>
        </div>
      )}
      {paso === 'cancelar' && <ConfirmarCancelacion clase={clase} alCerrar={cerrarDialogo} />}
    </div>
  );
}

function ConfirmarCancelacion({ clase, alCerrar }: { clase: Clase; alCerrar: () => void }) {
  const actualizar = useActualizarClase(clase.id);
  return (
    <Dialogo titulo="¿Cancelar la clase?" abierto alCerrar={alCerrar}>
      <div className="flex flex-col gap-4">
        <ResumenDeLaClase clase={clase} />
        {actualizar.isError && <Aviso>{mensajeDeError(actualizar.error)}</Aviso>}
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar}>
            No
          </Boton>
          <Boton
            variante="peligro"
            disabled={actualizar.isPending}
            onClick={() => actualizar.mutate({ estado: 'cancelada' }, { onSuccess: alCerrar })}
          >
            Sí, cancelar la clase
          </Boton>
        </div>
      </div>
    </Dialogo>
  );
}

function ItemDeMenu({
  icono,
  peligro = false,
  alElegir,
  children,
}: {
  icono: NombreIcono;
  peligro?: boolean;
  alElegir: () => void;
  children: ReactNode;
}) {
  const colores = peligro ? 'text-red-300 hover:bg-red-500/15' : 'text-tenue hover:bg-resalte hover:text-texto';
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      onClick={alElegir}
      className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left ${enfoque} ${colores}`}
    >
      <Icono nombre={icono} />
      {children}
    </button>
  );
}
