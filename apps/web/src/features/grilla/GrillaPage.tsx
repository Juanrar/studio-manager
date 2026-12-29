import { useCallback, useRef, useState, type PointerEvent } from 'react';
import { useSearchParams } from 'react-router';
import {
  diaSemanaIso,
  hoyEnEstudio,
  lunesDe,
  primerDiaDelMes,
  sumarDias,
  sumarMeses,
  type ActualizarClaseInput,
  type ActualizarHorarioInput,
  type Clase,
} from '@studio/shared';
import { Aviso, Boton, BotonIcono, Cargando, Flotante, Icono, Pagina, Segmentado, type Ancla } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { fechaValida } from '../../lib/direccion.ts';
import { useTelefono } from '../../lib/useMedia.ts';
import { useSesion } from '../auth/api.ts';
import { formatearDiaYMes, formatearMes, nombreDelDia, nombreDelMes } from '../../lib/formato.ts';
import {
  useBorrarClase,
  useCambiarClase,
  useCambiarHorario,
  useClasesConPedidosPendientes,
  useClasesDelRango,
  useCrearClaseUnica,
  useCrearHorario,
} from './api.ts';
import type { Arrastre, Destino } from './arrastre.ts';
import { AvisoDeCambio, type ContenidoDelAviso } from './AvisoDeCambio.tsx';
import { EditorDeClase, type Borrador } from './EditorDeClase.tsx';
import { FIN_GRILLA, INICIO_GRILLA, PASO, PX_POR_MINUTO, aHora, aMinutos } from './minutos.ts';
import { useArrastre } from './useArrastre.ts';
import { useDesplazamientoAlAbrir } from './useDesplazamientoAlAbrir.ts';
import { VistaDelMes } from './VistaDelMes.tsx';
import { VistaDeSemana } from './VistaDeSemana.tsx';

type Vista = 'dia' | 'semana' | 'mes';
const VISTAS: { id: Vista; texto: string }[] = [
  { id: 'dia', texto: 'Día' },
  { id: 'semana', texto: 'Semana' },
  { id: 'mes', texto: 'Mes' },
];

const vistaValida = (valor: string | null): Vista | undefined => VISTAS.find((vista) => vista.id === valor)?.id;

const MARGEN_DEL_EDITOR = 12;

const estaArriba = (ancla: Ancla) => ancla.top < window.innerHeight / 2;

function anclaEnElTelefono(ancla: Ancla, ancho: number): Ancla {
  const izquierda = (window.innerWidth - ancho) / 2;
  return { left: izquierda, right: izquierda - 8, top: estaArriba(ancla) ? window.innerHeight : 0 };
}

function rangoDeLaSemana(lunes: string): string {
  const domingo = sumarDias(lunes, 6);
  const desde = lunes.slice(5, 7) === domingo.slice(5, 7) ? String(Number(lunes.slice(8))) : formatearDiaYMes(lunes);
  return `${desde} – ${formatearDiaYMes(domingo)}`;
}

type Periodo = {
  etiqueta: string;
  actual: string;
  rango: string;
  desde: string;
  hasta: string;
  fechas: string[];
  semanas: string[];
  mes: string;
  anterior: string;
  siguiente: string;
};

function periodoDe(vista: Vista, fecha: string): Periodo {
  if (vista === 'dia') {
    return {
      etiqueta: 'Día',
      actual: 'Hoy',
      rango: `${nombreDelDia(diaSemanaIso(fecha))} ${Number(fecha.slice(8))}`,
      desde: fecha,
      hasta: fecha,
      fechas: [fecha],
      semanas: [],
      mes: fecha.slice(0, 7),
      anterior: sumarDias(fecha, -1),
      siguiente: sumarDias(fecha, 1),
    };
  }
  if (vista === 'mes') {
    const primero = primerDiaDelMes(fecha);
    const ultimo = sumarDias(sumarMeses(primero, 1), -1);
    const semanas: string[] = [];
    for (let lunes = lunesDe(primero); lunes <= ultimo; lunes = sumarDias(lunes, 7)) semanas.push(lunes);
    return {
      etiqueta: 'Mes',
      actual: 'Este mes',
      rango: nombreDelMes(primero),
      desde: semanas[0]!,
      hasta: sumarDias(semanas.at(-1)!, 6),
      fechas: [],
      semanas,
      mes: primero.slice(0, 7),
      anterior: sumarMeses(primero, -1),
      siguiente: sumarMeses(primero, 1),
    };
  }
  const lunes = lunesDe(fecha);
  return {
    etiqueta: 'Semana',
    actual: 'Esta semana',
    rango: rangoDeLaSemana(lunes),
    desde: lunes,
    hasta: sumarDias(lunes, 6),
    fechas: Array.from({ length: 7 }, (_, indice) => sumarDias(lunes, indice)),
    semanas: [],
    mes: sumarDias(lunes, 3).slice(0, 7),
    anterior: sumarDias(lunes, -7),
    siguiente: sumarDias(lunes, 7),
  };
}

type Editor =
  | { modo: 'editar'; clase: Clase; ancla: Ancla }
  | { modo: 'crear'; borrador: Borrador; ancla: Ancla }
  | { modo: 'cancelada'; clase: Clase; ancla: Ancla };

type AvisoEnPantalla = { id: number; claseId: number | null; contenido: ContenidoDelAviso };

const diaEnTexto = (fecha: string) => nombreDelDia(diaSemanaIso(fecha)).toLowerCase();
const tituloDe = (clase: { estilo: string; nivel: string | null }) =>
  clase.nivel === null ? clase.estilo : `${clase.estilo} ${clase.nivel}`;

function comoHorario(datos: ActualizarClaseInput): ActualizarHorarioInput {
  const { fecha, estado: _estado, ...resto } = datos;
  return fecha === undefined ? resto : { ...resto, diaSemana: diaSemanaIso(fecha) };
}

function anterioresDe(clase: Clase, datos: ActualizarClaseInput): ActualizarClaseInput {
  const actuales: ActualizarClaseInput = {
    fecha: clase.fecha,
    horaInicio: clase.horaInicio,
    horaFin: clase.horaFin,
    estilo: clase.estilo,
    nivel: clase.nivel,
    profesorId: clase.profesor.id,
    estado: clase.estado === 'cancelada' ? 'cancelada' : 'programada',
  };
  return Object.fromEntries(Object.keys(datos).map((clave) => [clave, actuales[clave as keyof ActualizarClaseInput]]));
}

function soloLoCambiado(clase: Clase, datos: ActualizarClaseInput): ActualizarClaseInput {
  const anteriores = anterioresDe(clase, datos);
  return Object.fromEntries(Object.entries(datos).filter(([clave, valor]) => valor !== anteriores[clave as keyof ActualizarClaseInput]));
}

function textoDelCambio(estilo: string, { fecha, horaInicio, horaFin }: ActualizarClaseInput): string {
  if (fecha !== undefined) return `${estilo} pasa al ${[diaEnTexto(fecha), horaInicio].filter(Boolean).join(' ')}`;
  if (horaInicio !== undefined) return `${estilo} pasa a las ${horaInicio}`;
  if (horaFin !== undefined) return `${estilo} ahora termina ${horaFin}`;
  return `${estilo} cambia`;
}

export function GrillaPage() {
  const [parametros, setParametros] = useSearchParams();
  const hoy = hoyEnEstudio();
  const puedeEditar = useSesion().data?.rol === 'admin';
  const telefono = useTelefono();
  const pedida = vistaValida(parametros.get('vista'));
  const vista: Vista = pedida ?? (telefono ? 'dia' : 'semana');
  const ubicarEditor = (ancla: Ancla, ancho: number) => (telefono ? anclaEnElTelefono(ancla, ancho) : ancla);
  const anchoDelEditor = (ancho: number) => (telefono ? window.innerWidth - 2 * MARGEN_DEL_EDITOR : ancho);
  const fecha = fechaValida(parametros.get('fecha')) ?? hoy;
  const periodo = periodoDe(vista, fecha);
  const { fechas } = periodo;
  const clases = useClasesDelRango(periodo.desde, periodo.hasta);
  const items = clases.data?.items ?? [];
  const ir = (destino: { vista?: Vista; fecha?: string | undefined }) => {
    const nuevaVista = destino.vista ?? pedida;
    setParametros({
      ...(nuevaVista === undefined ? {} : { vista: nuevaVista }),
      ...(destino.fecha === undefined ? {} : { fecha: destino.fecha }),
    });
  };
  const ultimoPeriodo = clases.data !== undefined && periodo.siguiente > clases.data.finDelHorizonte;
  const enElPresente = periodoDe(vista, hoy).desde === periodo.desde;
  const volver = `Volver a ${periodo.actual.toLowerCase()}`;

  const columnas = useRef<HTMLDivElement>(null);
  const envoltura = useRef<HTMLDivElement>(null);
  useDesplazamientoAlAbrir({ envoltura, clases: items, fechas, hoy, llegaronLosDatos: clases.isSuccess && !clases.isPlaceholderData });
  const [editor, setEditor] = useState<Editor | null>(null);
  const editorAbajo = telefono && editor !== null && estaArriba(editor.ancla);
  const [avisos, setAvisos] = useState<AvisoEnPantalla[]>([]);
  const ultimoAviso = useRef(0);
  const cerrarAviso = useCallback((id: number) => setAvisos((anteriores) => anteriores.filter((aviso) => aviso.id !== id)), []);
  const mostrar = (contenido: ContenidoDelAviso, claseId: number | null) => {
    ultimoAviso.current += 1;
    const id = ultimoAviso.current;
    setAvisos((anteriores) => [...anteriores, { id, claseId, contenido }]);
  };
  const retirarCambiosDe = (claseId: number) =>
    setAvisos((anteriores) => anteriores.filter((aviso) => aviso.claseId !== claseId));
  const mostrarCambio = (claseId: number, contenido: ContenidoDelAviso) => {
    retirarCambiosDe(claseId);
    mostrar(contenido, claseId);
  };
  const mostrarError = (error: unknown) => mostrar({ tipo: 'error', texto: mensajeDeError(error) }, null);
  const conPedidosPendientes = useClasesConPedidosPendientes();

  const cambiarClase = useCambiarClase();
  const crearUnica = useCrearClaseUnica();
  const borrar = useBorrarClase();
  const cambiarHorario = useCambiarHorario();
  const crearHorario = useCrearHorario();

  function cambiarSoloEsta(clase: Clase, datos: ActualizarClaseInput, profesor?: Clase['profesor']) {
    setEditor(null);
    cambiarClase({ clase, datos, profesor }).then(
      (antes) =>
        mostrarCambio(clase.id, {
          tipo: 'cambio',
          texto: `${textoDelCambio(datos.estilo ?? antes.estilo, datos)}, solo esta semana.`,
          todas:
            clase.horarioId === null
              ? undefined
              : {
                  etiqueta: 'Aplicar a todas las semanas',
                  hacer: () => aplicarAlHorario(clase.horarioId!, { ...comoHorario(datos), desde: lunesDe(clase.fecha) }),
                },
          deshacer: () => cambiarSinAviso(clase, anterioresDe(antes, datos), antes.profesor),
        }),
      mostrarError,
    );
  }

  function cambiarSinAviso(clase: Clase, datos: ActualizarClaseInput, profesor?: Clase['profesor']) {
    cambiarClase({ clase, datos, profesor }).then(() => retirarCambiosDe(clase.id), mostrarError);
  }

  function aplicarAlHorario(id: number, datos: ActualizarHorarioInput) {
    cambiarHorario.mutateAsync({ id, datos }).catch(mostrarError);
  }

  function quitar(clase: Clase) {
    setEditor(null);
    if (clase.horarioId === null) {
      borrar({ clase }).then(({ fecha, horaInicio, horaFin, estilo, nivel, profesor }) => {
        mostrarCambio(clase.id, {
          tipo: 'cambio',
          texto: `${estilo} se quitó.`,
          deshacer: () => {
            crearUnica.mutateAsync({ fecha, horaInicio, horaFin, estilo, nivel, profesorId: profesor.id }).catch(mostrarError);
          },
        });
      }, mostrarError);
      return;
    }
    cambiarClase({ clase, datos: { estado: 'cancelada' } }).then(
      (antes) =>
        mostrarCambio(clase.id, {
          tipo: 'cambio',
          texto: `${antes.estilo} no se dicta esta semana.`,
          todas: {
            etiqueta: 'Quitar de todas las semanas',
            hacer: () => aplicarAlHorario(clase.horarioId!, { activo: false, desde: lunesDe(clase.fecha) }),
          },
          deshacer: () => cambiarSinAviso(clase, { estado: 'programada' }),
        }),
      mostrarError,
    );
  }

  function agregar(borrador: Borrador) {
    setEditor(null);
    const datos = { ...borrador, nivel: borrador.nivel === '' ? null : borrador.nivel };
    crearUnica.mutateAsync(datos).then(
      (creada) =>
        mostrarCambio(creada.id, {
          tipo: 'cambio',
          texto: `${datos.estilo} agregada el ${diaEnTexto(datos.fecha)} ${datos.horaInicio}, solo esta semana.`,
          todas: {
            etiqueta: 'Agregar a todas las semanas',
            hacer: () => {
              crearHorario
                .mutateAsync({
                  estilo: datos.estilo,
                  nivel: datos.nivel,
                  diaSemana: diaSemanaIso(datos.fecha),
                  horaInicio: datos.horaInicio,
                  horaFin: datos.horaFin,
                  profesorId: datos.profesorId,
                  desde: lunesDe(datos.fecha),
                  claseId: creada.id,
                })
                .catch(mostrarError);
            },
          },
          deshacer: () => {
            borrar({ clase: creada }).catch(mostrarError);
          },
        }),
      mostrarError,
    );
  }

  function guardar(clase: Clase, borrador: Borrador, profesor: Clase['profesor'] | undefined) {
    const datos = soloLoCambiado(clase, { ...borrador, nivel: borrador.nivel === '' ? null : borrador.nivel });
    if (Object.keys(datos).length === 0) return setEditor(null);
    cambiarSoloEsta(clase, datos, profesor);
  }

  function anclaDe(destino: Destino): Ancla {
    const caja = columnas.current!.getBoundingClientRect();
    const ancho = caja.width / fechas.length;
    return {
      left: caja.left + (destino.dia - 1) * ancho,
      right: caja.left + destino.dia * ancho,
      top: caja.top + (destino.inicio - INICIO_GRILLA) * PX_POR_MINUTO,
    };
  }

  function abrirNueva(destino: Destino) {
    const fecha = fechas[destino.dia - 1]!;
    if (fecha < hoy) return;
    setEditor({
      modo: 'crear',
      ancla: anclaDe(destino),
      borrador: { fecha, horaInicio: aHora(destino.inicio), horaFin: aHora(destino.fin), estilo: '', nivel: '', profesorId: 0 },
    });
  }

  const { fantasma, empezar } = useArrastre({
    columnas,
    cantidadDeDias: fechas.length,
    alTocar: (arrastre: Arrastre, _destino: Destino, id: number | null) => {
      if (arrastre.modo === 'crear') {
        const inicio = Math.min(Math.floor(arrastre.minutosAlEmpezar / PASO) * PASO, FIN_GRILLA - 60);
        abrirNueva({ dia: arrastre.dia, inicio: Math.max(inicio, INICIO_GRILLA), fin: Math.max(inicio, INICIO_GRILLA) + 60 });
        return;
      }
      const clase = items.find((item) => item.id === id);
      const elemento = columnas.current?.querySelector(`[data-clase="${id}"]`);
      if (!clase || !elemento) return;
      const { left, right, top } = elemento.getBoundingClientRect();
      setEditor({ modo: clase.estado === 'cancelada' ? 'cancelada' : 'editar', clase, ancla: { left, right, top } });
    },
    alSoltar: (arrastre: Arrastre, destino: Destino, id: number | null) => {
      if (arrastre.modo === 'crear') return abrirNueva(destino);
      const clase = items.find((item) => item.id === id);
      if (!clase || clase.estado === 'cancelada') return;
      const horaFin = aHora(destino.fin);
      if (arrastre.modo === 'estirar') {
        if (horaFin !== clase.horaFin) cambiarSoloEsta(clase, { horaFin });
        return;
      }
      const datos = { fecha: fechas[destino.dia - 1]!, horaInicio: aHora(destino.inicio), horaFin };
      if (datos.fecha === clase.fecha && datos.horaInicio === clase.horaInicio && datos.horaFin === clase.horaFin) return;
      cambiarSoloEsta(clase, datos);
    },
  });

  const enLaGrilla = (clase: Clase) => ({
    dia: fechas.indexOf(clase.fecha) + 1,
    inicio: aMinutos(clase.horaInicio),
    fin: aMinutos(clase.horaFin),
  });

  function alApretarClase(evento: PointerEvent, clase: Clase) {
    if (clase.fecha < hoy) return;
    empezar(evento, (apretado) => ({ modo: 'mover', clase: enLaGrilla(clase), minutosAlEmpezar: apretado.minutos }), clase.id);
  }

  return (
    <Pagina
      titulo={formatearMes(periodo.mes)}
      controles={
        <div className="ml-auto flex flex-wrap items-center gap-2 max-md:ml-0 max-md:w-full">
          <Segmentado
            etiqueta="Vista"
            className="max-md:w-full max-md:[&>button]:flex-1 xl:absolute xl:left-1/2 xl:-translate-x-1/2"
            opciones={VISTAS}
            elegida={vista}
            alElegir={(elegida) => {
              setEditor(null);
              ir({ vista: elegida, fecha: fechaValida(parametros.get('fecha')) });
            }}
          />
          {enElPresente ? (
            <span className="hidden h-8 items-center gap-1.5 px-2 text-apagado xl:flex">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-acento" />
              {periodo.actual}
            </span>
          ) : (
            <button
              type="button"
              aria-label={volver}
              title={volver}
              onClick={() => ir({})}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-panel px-2 font-medium max-md:min-h-10 max-md:min-w-10 text-acento shadow-superficie hover:bg-elevado xl:px-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento"
            >
              <Icono nombre="historial" />
              <span className="hidden xl:inline">{volver}</span>
            </button>
          )}
          <div className="flex items-center rounded-lg bg-panel shadow-superficie max-md:flex-1">
            <BotonIcono icono="anterior" etiqueta={`${periodo.etiqueta} anterior`} onClick={() => ir({ fecha: periodo.anterior })} />
            <span className="w-24 text-center font-medium whitespace-nowrap tabular-nums max-md:flex-1 sm:w-32">{periodo.rango}</span>
            <BotonIcono
              icono="siguiente"
              etiqueta={`${periodo.etiqueta} siguiente`}
              disabled={ultimoPeriodo}
              onClick={() => ir({ fecha: periodo.siguiente })}
              className="disabled:pointer-events-none disabled:opacity-40"
            />
          </div>
        </div>
      }
    >
      <div className="relative flex h-full flex-col gap-3">
      {clases.isError && <Aviso>{mensajeDeError(clases.error)}</Aviso>}
      {clases.isPending && (
        <div className="pointer-events-none absolute inset-x-0 top-1/3 z-10 flex justify-center">
          <Cargando />
        </div>
      )}
      <div ref={envoltura} className="min-h-0 flex-1">
      {vista === 'mes' && (
        <VistaDelMes
          semanas={periodo.semanas}
          mes={periodo.mes}
          clases={items}
          hoy={hoy}
          alElegirDia={(dia) => ir({ vista: 'dia', fecha: dia })}
        />
      )}
      {vista !== 'mes' && (
        <VistaDeSemana
          fechas={fechas}
          clases={items}
          hoy={hoy}
          interacciones={
            puedeEditar
              ? {
                  columnas,
                  fantasma,
                  idElegido: editor !== null && editor.modo !== 'crear' ? editor.clase.id : null,
                  alApretarClase,
                  alEstirarClase: (evento, clase) => empezar(evento, () => ({ modo: 'estirar', clase: enLaGrilla(clase) }), clase.id),
                  alApretarHueco: (evento) =>
                    empezar(evento, (apretado) => ({ modo: 'crear', dia: apretado.dia, minutosAlEmpezar: apretado.minutos }), null),
                }
              : undefined
          }
          enlaceDeClase={puedeEditar ? undefined : (clase) => `/clases/${clase.id}`}
        />
      )}
      </div>
      </div>

      {editor !== null && editor.modo !== 'cancelada' && (
        <Flotante
          ancla={ubicarEditor(editor.ancla, anchoDelEditor(340))}
          ancho={anchoDelEditor(340)}
          etiqueta={editor.modo === 'crear' ? 'Nueva clase' : tituloDe(editor.clase)}
          alCerrar={() => setEditor(null)}
        >
          <EditorDeClase
            key={editor.modo === 'crear' ? `nueva-${editor.borrador.fecha}-${editor.borrador.horaInicio}` : editor.clase.id}
            titulo={editor.modo === 'crear' ? 'Nueva clase' : tituloDe(editor.clase)}
            nueva={editor.modo === 'crear'}
            fechas={fechas.filter((fecha) => fecha >= hoy)}
            inicial={
              editor.modo === 'crear'
                ? editor.borrador
                : {
                    fecha: editor.clase.fecha,
                    horaInicio: editor.clase.horaInicio,
                    horaFin: editor.clase.horaFin,
                    estilo: editor.clase.estilo,
                    nivel: editor.clase.nivel ?? '',
                    profesorId: editor.clase.profesor.id,
                  }
            }
            alGuardar={(borrador, profesor) =>
              editor.modo === 'crear' ? agregar(borrador) : guardar(editor.clase, borrador, profesor)
            }
            alQuitar={() => editor.modo === 'editar' && quitar(editor.clase)}
            alCerrar={() => setEditor(null)}
          />
        </Flotante>
      )}

      {editor?.modo === 'cancelada' && (
        <Flotante
          ancla={ubicarEditor(editor.ancla, anchoDelEditor(260))}
          ancho={anchoDelEditor(260)} etiqueta={`${tituloDe(editor.clase)}, cancelada`} alCerrar={() => setEditor(null)}>
          <p className="mb-3 text-tenue">
            {editor.clase.estilo} no se dicta el {diaEnTexto(editor.clase.fecha)} {Number(editor.clase.fecha.slice(8))}.
          </p>
          <Boton
            className="w-full justify-center"
            onClick={() => {
              const clase = editor.clase;
              setEditor(null);
              cambiarSinAviso(clase, { estado: 'programada' });
            }}
          >
            Volver a dictarla
          </Boton>
        </Flotante>
      )}

      {avisos.length > 0 && (
        <div className={`pointer-events-none fixed inset-x-4 z-20 flex flex-col items-center gap-2 ${editorAbajo ? 'top-4' : 'bottom-6'}`}>
          {avisos.map(({ id, claseId, contenido }) => (
            <AvisoDeCambio
              key={id}
              id={id}
              aviso={contenido}
              ocupado={claseId !== null && conPedidosPendientes.includes(claseId)}
              alCerrar={cerrarAviso}
            />
          ))}
        </div>
      )}
    </Pagina>
  );
}
