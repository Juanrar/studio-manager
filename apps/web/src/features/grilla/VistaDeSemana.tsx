import { useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react';
import { Link } from 'react-router';
import { diaSemanaIso, horaEnEstudio, type Clase } from '@studio/shared';
import { colorDeNombre, superficie } from '../../components/ui/index.tsx';
import { abreviaturaDelDia, nombreDelDia } from '../../lib/formato.ts';
import { acomodarEnCascada, type Lugar } from './cascada.ts';
import { FIN_GRILLA, INICIO_GRILLA, PX_POR_MINUTO, aHora, aMinutos } from './minutos.ts';
import type { Fantasma } from './useArrastre.ts';

const SANGRIA = 10;
const MINUTOS_ANTES_DE_LA_PRIMERA = 30;
const MINUTOS_ANTES_DE_AHORA = 90;
const COLUMNAS_CON_HORAS = 'grid grid-cols-[64px_minmax(0,1fr)] max-md:grid-cols-[40px_minmax(0,1fr)]';

const colorDeTexto = (color: string) => `color-mix(in oklab, ${color} 55%, black)`;
const colorDeFondo = (color: string) => `color-mix(in oklab, ${color} 17%, var(--color-panel))`;

export function nombreDeLaClase(clase: Clase): string {
  const estilo = clase.nivel === null ? clase.estilo : `${clase.estilo} ${clase.nivel}`;
  const partes = [estilo, `${clase.horaInicio} a ${clase.horaFin}`, `${clase.profesor.nombre} ${clase.profesor.apellido}`];
  if (clase.estado === 'cancelada') partes.push('cancelada');
  return partes.join(', ');
}

export type InteraccionesDeLaGrilla = {
  columnas: RefObject<HTMLDivElement | null>;
  fantasma: Fantasma | null;
  idElegido: number | null;
  alApretarClase: (evento: PointerEvent, clase: Clase) => void;
  alEstirarClase: (evento: PointerEvent, clase: Clase) => void;
  alApretarHueco: (evento: PointerEvent, fecha: string) => void;
};

type PropsDeVistaDeSemana = {
  fechas: string[];
  clases: Clase[];
  hoy: string;
  interacciones?: InteraccionesDeLaGrilla | undefined;
  incrustada?: { inicio: number; fin: number } | undefined;
  enlaceDeClase?: ((clase: Clase) => string) | undefined;
};

export function VistaDeSemana({ fechas, clases, hoy, interacciones, incrustada, enlaceDeClase }: PropsDeVistaDeSemana) {
  const inicioDelRango = incrustada?.inicio ?? INICIO_GRILLA;
  const finDelRango = incrustada?.fin ?? FIN_GRILLA;
  const alto = (finDelRango - inicioDelRango) * PX_POR_MINUTO;
  const horas = Array.from({ length: (finDelRango - inicioDelRango) / 60 + 1 }, (_, i) => inicioDelRango + i * 60);
  const ancha = fechas.length === 1;
  const lugares = acomodarEnCascada(
    clases.map((clase) => ({ id: clase.id, fecha: clase.fecha, inicio: aMinutos(clase.horaInicio), fin: aMinutos(clase.horaFin) })),
  );
  const columnas = { gridTemplateColumns: `repeat(${fechas.length}, minmax(0, 1fr))` };
  const fantasma = interacciones?.fantasma ?? null;
  const ahora = !incrustada && fechas.includes(hoy) ? aMinutos(horaEnEstudio()) : null;
  const horasConEtiqueta = horas.filter((minutos) => ahora === null || Math.abs(minutos - ahora) >= 15);

  const desplazable = useRef<HTMLDivElement>(null);
  const alAbrir = useRef<{ conClases: boolean; top: number } | null>(null);
  useLayoutEffect(() => {
    if (incrustada) return;
    const contenedor = desplazable.current!;
    const conClases = clases.length > 0;
    const anterior = alAbrir.current;
    if (anterior && (anterior.conClases || !conClases || contenedor.scrollTop !== anterior.top)) return;
    const referencias = [
      ...(conClases ? [Math.min(...clases.map((clase) => aMinutos(clase.horaInicio))) - MINUTOS_ANTES_DE_LA_PRIMERA] : []),
      ...(fechas.includes(hoy) ? [aMinutos(horaEnEstudio()) - MINUTOS_ANTES_DE_AHORA] : []),
    ];
    if (referencias.length === 0) return;
    contenedor.scrollTop = Math.max(0, (Math.max(...referencias) - inicioDelRango) * PX_POR_MINUTO);
    alAbrir.current = { conClases, top: contenedor.scrollTop };
  });

  return (
    <div className={`isolate flex flex-col ${incrustada ? '' : `${superficie} h-full overflow-hidden`}`}>
      <div className={`${COLUMNAS_CON_HORAS} flex-none border-b border-borde`}>
        <div />
        <div className="grid" style={columnas}>
          {fechas.map((fecha) => (
            <div
              key={fecha}
              aria-hidden="true"
              className={`py-2.5 text-center ${fecha === hoy ? 'font-semibold text-texto' : 'text-apagado'}`}
            >
              {ancha ? nombreDelDia(diaSemanaIso(fecha)) : abreviaturaDelDia(diaSemanaIso(fecha))}
              <span className={ancha ? 'ml-1.5' : 'block sm:ml-1.5 sm:inline'}>{Number(fecha.slice(8))}</span>
            </div>
          ))}
        </div>
      </div>

      <div ref={desplazable} className={incrustada ? undefined : 'min-h-0 flex-1 overflow-auto'}>
        <div className={`${COLUMNAS_CON_HORAS} pt-2 ${incrustada ? 'pb-2' : 'pb-16'}`}>
          <div className="relative" style={{ height: alto }}>
            {horasConEtiqueta.map((minutos) => (
              <span
                key={minutos}
                className="absolute right-2 -translate-y-1/2 text-xs font-medium text-tenue tabular-nums max-md:right-1 max-md:text-[11px]"
                style={{ top: (minutos - inicioDelRango) * PX_POR_MINUTO }}
              >
                {aHora(minutos)}
              </span>
            ))}
            {!incrustada && fechas.includes(hoy) && <EtiquetaDeAhora />}
          </div>
          <div ref={interacciones?.columnas} className="relative grid select-none" style={{ ...columnas, height: alto }}>
            {horas.map((minutos) => (
              <div
                key={minutos}
                className="pointer-events-none absolute inset-x-0 border-t border-borde"
                style={{ top: (minutos - inicioDelRango) * PX_POR_MINUTO }}
              />
            ))}
            {fechas.map((fecha, indice) => (
              <div
                key={fecha}
                role="group"
                aria-label={`${nombreDelDia(diaSemanaIso(fecha))} ${Number(fecha.slice(8))}`}
                className="relative border-l border-borde"
                onPointerDown={
                  interacciones
                    ? (evento) => {
                        if (evento.pointerType === 'mouse' && fecha >= hoy) interacciones.alApretarHueco(evento, fecha);
                      }
                    : undefined
                }
              >
                {clases
                  .filter((clase) => clase.fecha === fecha)
                  .map((clase) => (
                    <ClaseEnLaGrilla
                      key={clase.id}
                      clase={clase}
                      lugar={lugares.get(clase.id)!}
                      ancha={ancha}
                      inicioDelRango={inicioDelRango}
                      editable={fecha >= hoy}
                      atenuada={fantasma?.id === clase.id}
                      {...(interacciones
                        ? {
                            elegida: interacciones.idElegido === clase.id,
                            alApretar: (evento: PointerEvent) => interacciones.alApretarClase(evento, clase),
                            alEstirar: (evento: PointerEvent) => interacciones.alEstirarClase(evento, clase),
                          }
                        : { soloLectura: true, enlace: enlaceDeClase?.(clase) })}
                    />
                  ))}
                {fantasma && fantasma.dia === indice + 1 && (
                  <div
                    className="@container pointer-events-none absolute inset-x-1 z-30 overflow-hidden rounded border border-dashed border-acento/70 bg-acento/15 font-medium"
                    style={{
                      top: (fantasma.inicio - inicioDelRango) * PX_POR_MINUTO,
                      height: (fantasma.fin - fantasma.inicio) * PX_POR_MINUTO - 2,
                    }}
                  >
                    <p className="px-px py-1 text-[11px] whitespace-nowrap tabular-nums @min-[96px]:px-2 @min-[96px]:text-xs">
                      {aHora(fantasma.inicio)}
                      <span className="hidden @min-[96px]:inline"> - {aHora(fantasma.fin)}</span>
                    </p>
                  </div>
                )}
                {!incrustada && fecha === hoy && <LineaDeAhora />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ClaseEnLaGrilla({
  clase,
  lugar,
  ancha,
  inicioDelRango,
  editable,
  atenuada,
  ...resto
}: {
  clase: Clase;
  lugar: Lugar;
  ancha: boolean;
  inicioDelRango: number;
  editable: boolean;
  atenuada: boolean;
} & (
  | {
      soloLectura?: undefined;
      enlace?: undefined;
      elegida: boolean;
      alApretar: (evento: PointerEvent) => void;
      alEstirar: (evento: PointerEvent) => void;
    }
  | { soloLectura: true; enlace: string | undefined; elegida?: undefined; alApretar?: undefined; alEstirar?: undefined }
)) {
  const color = colorDeNombre(clase.estilo);
  const inicio = aMinutos(clase.horaInicio);
  const alto = (aMinutos(clase.horaFin) - inicio) * PX_POR_MINUTO - 2;
  const corrimiento = lugar.sangria * SANGRIA;
  const cancelada = clase.estado === 'cancelada';
  const profesor = `${clase.profesor.nombre} ${clase.profesor.apellido}`;
  const { soloLectura, enlace, elegida, alApretar, alEstirar } = resto;
  const arrastrable = !soloLectura && editable && !cancelada;
  const resaltaAlPasar = !soloLectura || enlace !== undefined;
  const clasesDeEstilo = `@container absolute overflow-hidden rounded text-xs leading-snug ${
    cancelada ? 'border border-dashed border-borde-fuerte line-through' : ''
  } ${resaltaAlPasar ? 'hover:brightness-95' : ''} ${arrastrable ? 'cursor-grab touch-none active:cursor-grabbing' : !soloLectura && editable ? 'cursor-pointer' : ''} ${
    enlace === undefined ? '' : 'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-acento'
  } ${atenuada ? 'opacity-30' : ''} ${elegida ? 'outline-2 outline-acento' : ''}`;
  const sombras = [
    ...(cancelada ? [] : [`inset 3px 0 0 ${color}`]),
    ...(lugar.sangria > 0 ? ['0 0 0 1px var(--color-panel)'] : []),
  ];
  const atenuado = cancelada ? '' : 'opacity-80';
  const estilo = {
    top: (inicio - inicioDelRango) * PX_POR_MINUTO + 1,
    height: alto,
    left: `calc(${corrimiento}px + (100% - ${corrimiento}px) * ${lugar.carril / lugar.carriles} + 2px)`,
    width: `calc((100% - ${corrimiento}px) / ${lugar.carriles} - 4px)`,
    zIndex: lugar.sangria + 1,
    backgroundColor: cancelada ? 'var(--color-panel)' : colorDeFondo(color),
    color: cancelada ? 'var(--color-tenue)' : colorDeTexto(color),
    boxShadow: sombras.join(', '),
  };
  const entraElHorario = alto >= 34;
  const detalle = [clase.nivel, profesor].filter(Boolean).join(' · ');
  const contenido = (
    <>
      {clase.tieneCambios && !cancelada && (
        <span
          title="Cambio solo de esta semana"
          className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-amber-600 @max-[64px]:top-auto @max-[64px]:right-0.5 @max-[64px]:bottom-0.5"
        />
      )}
      <div className={`${alto >= 22 ? 'py-1' : ''} pl-[3px] @min-[40px]:pl-[5px] @min-[64px]:pr-1.5 @min-[64px]:pl-2.5`}>
        <p className="hidden truncate font-medium @min-[64px]:block">{clase.estilo}</p>
        <p
          className={`overflow-hidden text-[10px] whitespace-nowrap tabular-nums @max-[15px]:hidden @min-[34px]:text-[11px] @min-[64px]:text-xs ${
            entraElHorario ? '' : '@min-[64px]:hidden'
          } ${atenuado}`}
        >
          {clase.horaInicio.slice(0, 2)}
          <span className="hidden @min-[34px]:inline">{clase.horaInicio.slice(2)}</span>
          <span className="hidden @min-[96px]:inline"> - {clase.horaFin}</span>
          {ancha && (
            <span className={`max-md:truncate ${alto >= 52 ? 'max-md:block' : 'max-md:hidden'}`}>
              <span className="max-md:hidden"> · </span>
              {detalle}
            </span>
          )}
        </p>
        {!ancha && alto >= 64 && <p className={`hidden truncate @min-[96px]:block ${atenuado}`}>{profesor}</p>}
      </div>
      {arrastrable && alEstirar && <div onPointerDown={alEstirar} className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" />}
    </>
  );

  if (enlace !== undefined) {
    return (
      <Link to={enlace} aria-label={nombreDeLaClase(clase)} data-clase={clase.id} className={clasesDeEstilo} style={estilo}>
        {contenido}
      </Link>
    );
  }

  return (
    <div
      {...(soloLectura ? {} : { role: 'button', tabIndex: 0 })}
      aria-label={nombreDeLaClase(clase)}
      data-clase={clase.id}
      onPointerDown={soloLectura ? undefined : alApretar}
      className={clasesDeEstilo}
      style={estilo}
    >
      {contenido}
    </div>
  );
}

function LineaDeAhora() {
  const minutos = aMinutos(horaEnEstudio());
  if (minutos < INICIO_GRILLA || minutos > FIN_GRILLA) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-40" style={{ top: (minutos - INICIO_GRILLA) * PX_POR_MINUTO }}>
      <span className="absolute -top-[3.5px] -left-1 size-2 rounded-full bg-green-700" />
      <div className="h-px bg-green-700" />
    </div>
  );
}

function EtiquetaDeAhora() {
  const minutos = aMinutos(horaEnEstudio());
  if (minutos < INICIO_GRILLA || minutos > FIN_GRILLA) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute right-1 z-10 -translate-y-1/2 rounded bg-green-700 max-md:right-px px-1 text-[11px] font-semibold text-white tabular-nums"
      style={{ top: (minutos - INICIO_GRILLA) * PX_POR_MINUTO }}
    >
      {aHora(minutos)}
    </span>
  );
}
