import type { Clase } from '@studio/shared';

export type Situacion = 'cancelada' | 'terminada' | 'en curso' | 'próxima' | 'programada';

const seDicta = (clase: Clase) => clase.estado !== 'cancelada';

const estaEnHorario = (clase: Clase, hora: string) => clase.horaInicio <= hora && hora < clase.horaFin;

export const terminoA = (clase: Clase, hora: string) => clase.horaFin <= hora;

export function claseDestacada(clases: Clase[], hora: string): Clase | null {
  const porDictar = clases.filter(seDicta);
  return porDictar.find((clase) => estaEnHorario(clase, hora)) ?? porDictar.find((clase) => clase.horaInicio > hora) ?? null;
}

export function situacionDe(clase: Clase, clases: Clase[], hora: string): Situacion {
  if (!seDicta(clase)) return 'cancelada';
  if (terminoA(clase, hora)) return 'terminada';
  if (estaEnHorario(clase, hora)) return 'en curso';
  const siguiente = clases.find((otra) => seDicta(otra) && otra.horaInicio > hora);
  return siguiente?.horaInicio === clase.horaInicio ? 'próxima' : 'programada';
}

function aMinutos(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number) as [number, number];
  return horas * 60 + minutos;
}

function duracionEntre(desde: string, hasta: string): string {
  const total = aMinutos(hasta) - aMinutos(desde);
  const horas = Math.floor(total / 60);
  const minutos = total % 60;
  if (horas === 0) return `${minutos} min`;
  return minutos === 0 ? `${horas} h` : `${horas} h ${minutos} min`;
}

const esSingular = (duracion: string) => duracion === '1 h' || duracion === '1 min';

export function cuandoEs(clase: Clase, hora: string): string {
  if (!estaEnHorario(clase, hora)) return `Empieza en ${duracionEntre(hora, clase.horaInicio)}`;
  const restante = duracionEntre(hora, clase.horaFin);
  return `En curso, ${esSingular(restante) ? 'queda' : 'quedan'} ${restante}`;
}

export const nombreDeClase = (clase: Clase) =>
  clase.nivel === null ? clase.estilo : `${clase.estilo} ${clase.nivel.toLowerCase()}`;
