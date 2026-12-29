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
import {
  Aviso,
  Boton,
  BotonIcono,
  Cargando,
  Dialogo,
  Entrada,
  Icono,
  Insignia,
  enfoque,
  PieDeDialogo,
  salvoMientrasGuarda,
  type NombreIcono,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearFechaLarga } from '../../lib/formato.ts';
import { useProfesores } from '../profesores/api.ts';
import { useActualizarClase } from './api.ts';

const nombreDe = (persona: PersonaResumen) => `${persona.nombre} ${persona.apellido}`;

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function coincide(persona: PersonaResumen, busqueda: string) {
  const nombre = sinTildes(nombreDe(persona));
  return sinTildes(busqueda)
    .split(/\s+/)
    .filter(Boolean)
    .every((palabra) => nombre.includes(palabra));
}

function titularDe(clase: Clase) {
  return clase.profesorTitular ?? clase.profesor;
}

function esSuplencia(clase: Clase) {
  return clase.profesor.id !== titularDe(clase).id;
}

function admiteSuplencia(clase: Clase) {
  return clase.horarioId !== null;
}

export function ProfesorDeLaClase({ clase }: { clase: Clase }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-tenue">
      <span className="flex min-w-0 items-center gap-2 wrap-anywhere">
        <Icono nombre="profesores" className="size-4 text-apagado" />
        {nombreDe(clase.profesor)}
      </span>
      {esSuplencia(clase) && (
        <span className="min-w-0 wrap-anywhere [&>span]:h-auto [&>span]:py-0.5 [&>span]:whitespace-normal">
          <Insignia tono="ambar">suplente de {nombreDe(titularDe(clase))}</Insignia>
        </span>
      )}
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

type Paso =
  | { tipo: 'ninguno' }
  | { tipo: 'cancelar' }
  | { tipo: 'elegir' }
  | { tipo: 'confirmar'; elegido: PersonaResumen; desdeLaLista: boolean };

export function EditarClase({ clase }: { clase: Clase }) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [paso, setPaso] = useState<Paso>({ tipo: 'ninguno' });
  const [busqueda, setBusqueda] = useState('');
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

  function abrirLaEleccion() {
    setBusqueda('');
    abrir({ tipo: 'elegir' });
  }

  function cerrarDialogo() {
    setPaso({ tipo: 'ninguno' });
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
          className="flotante-entrando absolute top-full right-0 z-20 mt-1 w-64 origin-top-right rounded-xl border border-borde-fuerte bg-panel p-1 shadow-2xl shadow-black/20"
        >
          {admiteSuplencia(clase) && (
            <>
              <ItemDeMenu icono="profesores" alElegir={abrirLaEleccion}>
                Registrar suplencia…
              </ItemDeMenu>
              {esSuplencia(clase) && (
                <ItemDeMenu
                  icono="historial"
                  alElegir={() => abrir({ tipo: 'confirmar', elegido: titularDe(clase), desdeLaLista: false })}
                >
                  Volver a {nombreDe(titularDe(clase))}
                </ItemDeMenu>
              )}
              <div role="separator" className="my-1 border-t border-borde" />
            </>
          )}
          <ItemDeMenu icono="cerrar" peligro alElegir={() => abrir({ tipo: 'cancelar' })}>
            Cancelar clase…
          </ItemDeMenu>
        </div>
      )}
      {paso.tipo === 'elegir' && (
        <ElegirProfesor
          clase={clase}
          busqueda={busqueda}
          alBuscar={setBusqueda}
          alElegir={(elegido) => setPaso({ tipo: 'confirmar', elegido, desdeLaLista: true })}
          alCerrar={cerrarDialogo}
        />
      )}
      {paso.tipo === 'confirmar' && (
        <ConfirmarCambioDeProfesor
          clase={clase}
          elegido={paso.elegido}
          alVolver={paso.desdeLaLista ? () => setPaso({ tipo: 'elegir' }) : cerrarDialogo}
          alCerrar={cerrarDialogo}
        />
      )}
      {paso.tipo === 'cancelar' && <ConfirmarCancelacion clase={clase} alCerrar={cerrarDialogo} />}
    </div>
  );
}

const PROFESORES_A_LA_VISTA = 8;

function candidatosPara(clase: Clase, activos: readonly PersonaResumen[]) {
  const titular = titularDe(clase);
  const otros = activos.filter((persona) => persona.id !== titular.id);
  return [titular, ...otros].filter((persona) => persona.id !== clase.profesor.id);
}

function ElegirProfesor({
  clase,
  busqueda,
  alBuscar,
  alElegir,
  alCerrar,
}: {
  clase: Clase;
  busqueda: string;
  alBuscar: (busqueda: string) => void;
  alElegir: (elegido: PersonaResumen) => void;
  alCerrar: () => void;
}) {
  const profesores = useProfesores();
  const titular = titularDe(clase);
  const candidatos =
    profesores.data === undefined
      ? []
      : candidatosPara(clase, profesores.data).filter((persona) => coincide(persona, busqueda));
  const aLaVista = candidatos.slice(0, PROFESORES_A_LA_VISTA);
  const ocultos = candidatos.length - aLaVista.length;

  return (
    <Dialogo titulo="¿Quién da la clase?" abierto alCerrar={alCerrar}>
      <div className="flex flex-col gap-3">
        <ResumenDeLaClase clase={clase} />
        <div className="relative">
          <Icono nombre="lupa" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-apagado" />
          <Entrada
            type="search"
            aria-label="Buscar profesor"
            placeholder="Buscar profesor"
            autoFocus
            className="pl-8"
            value={busqueda}
            onChange={(evento) => alBuscar(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === 'Enter' && candidatos.length === 1) alElegir(candidatos[0]!);
            }}
          />
        </div>
        {profesores.isPending && <Cargando />}
        {profesores.isError && <Aviso>{mensajeDeError(profesores.error)}</Aviso>}
        {profesores.isSuccess && candidatos.length === 0 && (
          <p className="text-apagado">
            {busqueda.trim() === '' ? 'No hay otros profesores activos.' : `Ningún profesor coincide con "${busqueda}".`}
          </p>
        )}
        {candidatos.length > 0 && (
          <ul className="flex flex-col rounded-lg bg-elevado [&>li:first-child>button]:rounded-t-lg [&>li:last-child>button]:rounded-b-lg">
            {aLaVista.map((persona) => (
              <li key={persona.id} className="border-b border-borde-fuerte last:border-b-0">
                <button
                  type="button"
                  onClick={() => alElegir(persona)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left wrap-anywhere hover:bg-resalte active:bg-resalte max-md:min-h-11 ${enfoque} focus-visible:-outline-offset-2!`}
                >
                  {nombreDe(persona)}
                  {persona.id === titular.id && <Insignia>titular</Insignia>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {ocultos > 0 && <p className="text-apagado">Y {ocultos} más: buscalos por nombre.</p>}
        <PieDeDialogo>
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
        </PieDeDialogo>
      </div>
    </Dialogo>
  );
}

function ConfirmarCambioDeProfesor({
  clase,
  elegido,
  alVolver,
  alCerrar,
}: {
  clase: Clase;
  elegido: PersonaResumen;
  alVolver: () => void;
  alCerrar: () => void;
}) {
  const actualizar = useActualizarClase(clase.id);
  const titular = titularDe(clase);
  const vuelveAlTitular = elegido.id === titular.id;

  return (
    <Dialogo titulo="Confirmar cambio de profesor" abierto alCerrar={salvoMientrasGuarda(actualizar.isPending, alCerrar)}>
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg bg-elevado px-4 py-3 wrap-anywhere tabular-nums">
          <dt className="text-apagado">Clase</dt>
          <dd>
            {clase.estilo}, {formatearFechaLarga(clase.fecha)}, {clase.horaInicio}
          </dd>
          <dt className="text-apagado">Hoy figura</dt>
          <dd className="line-through decoration-red-700/70">{nombreDe(clase.profesor)}</dd>
          <dt className="text-apagado">Pasa a dar</dt>
          <dd className="font-semibold">{nombreDe(elegido)}</dd>
        </dl>
        <p className="text-tenue">
          {vuelveAlTitular
            ? `La clase vuelve a ${nombreDe(titular)}, y las asistencias de este día se le liquidan a ${nombreDe(titular)}.`
            : `Las asistencias de este día se le liquidan a ${nombreDe(elegido)}. Las otras semanas siguen con ${nombreDe(titular)}.`}
        </p>
        {actualizar.isError && <Aviso>{mensajeDeError(actualizar.error)}</Aviso>}
        <PieDeDialogo>
          <Boton variante="secundario" disabled={actualizar.isPending} onClick={alVolver}>
            Volver
          </Boton>
          <Boton
            disabled={actualizar.isPending}
            onClick={() => actualizar.mutate({ profesorId: elegido.id }, { onSuccess: alCerrar })}
          >
            {vuelveAlTitular ? 'Volver al titular' : 'Confirmar suplencia'}
          </Boton>
        </PieDeDialogo>
      </div>
    </Dialogo>
  );
}

function ConfirmarCancelacion({ clase, alCerrar }: { clase: Clase; alCerrar: () => void }) {
  const actualizar = useActualizarClase(clase.id);
  return (
    <Dialogo titulo="¿Cancelar la clase?" abierto alCerrar={salvoMientrasGuarda(actualizar.isPending, alCerrar)}>
      <div className="flex flex-col gap-4">
        <ResumenDeLaClase clase={clase} />
        {actualizar.isError && <Aviso>{mensajeDeError(actualizar.error)}</Aviso>}
        <PieDeDialogo>
          <Boton variante="secundario" disabled={actualizar.isPending} onClick={alCerrar}>
            No
          </Boton>
          <Boton
            variante="peligro"
            disabled={actualizar.isPending}
            onClick={() => actualizar.mutate({ estado: 'cancelada' }, { onSuccess: alCerrar })}
          >
            Sí, cancelar la clase
          </Boton>
        </PieDeDialogo>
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
  const colores = peligro
    ? 'text-red-700 hover:bg-red-500/15 active:bg-red-500/25'
    : 'text-tenue hover:bg-resalte hover:text-texto active:bg-resalte';
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      onClick={alElegir}
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left wrap-anywhere max-md:min-h-11 ${enfoque} ${colores}`}
    >
      <Icono nombre={icono} />
      {children}
    </button>
  );
}
