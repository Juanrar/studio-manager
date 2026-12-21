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
import { Aviso, Boton, BotonIcono, Flotante, Icono, Pagina, type Ancla } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { fechaValida } from '../../lib/direccion.ts';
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
import { VistaDelMes } from './VistaDelMes.tsx';
import { VistaDeSemana } from './VistaDeSemana.tsx';

type Vista = 'dia' | 'semana' | 'mes';
const VISTAS: { id: Vista; texto: string }[] = [
  { id: 'dia', texto: 'Día' },
  { id: 'semana', texto: 'Semana' },
  { id: 'mes', texto: 'Mes' },
];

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
  const pedida = parametros.get('vista');
  const vista: Vista = pedida === 'dia' || pedida === 'mes' ? pedida : 'semana';
  const fecha = fechaValida(parametros.get('fecha')) ?? hoy;
  const periodo = periodoDe(vista, fecha);
  const { fechas } = periodo;
  const clases = useClasesDelRango(periodo.desde, periodo.hasta);
  const items = clases.data?.items ?? [];
  const ir = (destino: { vista?: Vista; fecha?: string | undefined }) => {
    const nuevaVista = destino.vista ?? vista;
    setParametros({
      ...(nuevaVista === 'semana' ? {} : { vista: nuevaVista }),
      ...(destino.fecha === undefined ? {} : { fecha: destino.fecha }),
    });
  };
  const ultimoPeriodo = clases.data !== undefined && periodo.siguiente > clases.data.finDelHorizonte;
  const enElPresente = periodoDe(vista, hoy).desde === periodo.desde;
  const volver = `Volver a ${periodo.actual.toLowerCase()}`;

  const columnas = useRef<HTMLDivElement>(null);
  const anclaApretada = useRef<Ancla>({ left: 0, right: 0, top: 0 });
  const [editor, setEditor] = useState<Editor | null>(null);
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

  function cambiarSoloEsta(clase: Clase, datos: ActualizarClaseInput, paraTodas = datos, profesor?: Clase['profesor']) {
    setEditor(null);
    cambiarClase({ clase, datos, profesor }).then(
      ({ antes }) =>
        mostrarCambio(clase.id, {
          tipo: 'cambio',
          texto: `${textoDelCambio(datos.estilo ?? clase.estilo, paraTodas)}, solo esta semana.`,
          todas:
            clase.horarioId === null || Object.keys(paraTodas).length === 0
              ? undefined
              : {
                  etiqueta: 'Aplicar a todas las semanas',
                  hacer: () => aplicarAlHorario(clase.horarioId!, { ...comoHorario(paraTodas), desde: lunesDe(clase.fecha) }),
                },
          deshacer: () => cambiarSinAviso(clase, anterioresDe(antes, datos)),
        }),
      mostrarError,
    );
  }

  function cambiarSinAviso(clase: Clase, datos: ActualizarClaseInput) {
    cambiarClase({ clase, datos }).then(() => retirarCambiosDe(clase.id), mostrarError);
  }

  function aplicarAlHorario(id: number, datos: ActualizarHorarioInput) {
    cambiarHorario.mutateAsync({ id, datos }).catch(mostrarError);
  }

  function quitar(clase: Clase) {
    setEditor(null);
    if (clase.horarioId === null) {
      borrar(clase).then(({ fecha, horaInicio, horaFin, estilo, nivel, profesor }) => {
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
      () =>
        mostrarCambio(clase.id, {
          tipo: 'cambio',
          texto: `${clase.estilo} no se dicta esta semana.`,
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
            borrar(creada).catch(mostrarError);
          },
        }),
      mostrarError,
    );
  }

  function guardar(clase: Clase, borrador: Borrador, profesor: Clase['profesor'] | undefined) {
    const datos: ActualizarClaseInput = { ...borrador, nivel: borrador.nivel === '' ? null : borrador.nivel };
    cambiarSoloEsta(clase, datos, soloLoCambiado(clase, datos), profesor);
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
      if (!clase) return;
      setEditor({ modo: clase.estado === 'cancelada' ? 'cancelada' : 'editar', clase, ancla: anclaApretada.current });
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
    const caja = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    anclaApretada.current = { left: caja.left, right: caja.right, top: caja.top };
    empezar(evento, (apretado) => ({ modo: 'mover', clase: enLaGrilla(clase), minutosAlEmpezar: apretado.minutos }), clase.id);
  }

  return (
    <Pagina
      titulo={<span className="text-lg font-bold">{formatearMes(periodo.mes)}</span>}
      acciones={
        <>
          <div className="absolute left-1/2 flex -translate-x-1/2 rounded-lg bg-elevado p-0.5">
            {VISTAS.map((opcion) => (
              <button
                key={opcion.id}
                type="button"
                aria-pressed={vista === opcion.id}
                onClick={() => {
                  setEditor(null);
                  ir({ vista: opcion.id, fecha: fechaValida(parametros.get('fecha')) });
                }}
                className={`h-7 rounded-md px-3.5 font-medium ${
                  vista === opcion.id ? 'bg-resalte text-texto shadow-sm shadow-black/40' : 'text-apagado hover:text-texto'
                }`}
              >
                {opcion.texto}
              </button>
            ))}
          </div>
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
              className="flex h-8 items-center gap-1.5 rounded-md bg-acento-fondo px-2.5 font-medium text-acento hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento"
            >
              <Icono nombre="historial" />
              <span className="hidden xl:inline">{volver}</span>
            </button>
          )}
          <div className="flex items-center rounded-lg border border-borde-fuerte">
            <BotonIcono icono="anterior" etiqueta={`${periodo.etiqueta} anterior`} onClick={() => ir({ fecha: periodo.anterior })} />
            <span className="w-32 text-center font-medium tabular-nums">{periodo.rango}</span>
            <BotonIcono
              icono="siguiente"
              etiqueta={`${periodo.etiqueta} siguiente`}
              disabled={ultimoPeriodo}
              onClick={() => ir({ fecha: periodo.siguiente })}
              className="disabled:pointer-events-none disabled:opacity-40"
            />
          </div>
        </>
      }
    >
      {clases.isError && <Aviso>{mensajeDeError(clases.error)}</Aviso>}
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

      {editor !== null && editor.modo !== 'cancelada' && (
        <Flotante
          ancla={editor.ancla}
          ancho={340}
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
        <Flotante ancla={editor.ancla} ancho={260} etiqueta={`${tituloDe(editor.clase)}, cancelada`} alCerrar={() => setEditor(null)}>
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
        <div className="pointer-events-none fixed bottom-6 left-1/2 z-20 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-2">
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
