import { useLayoutEffect, useRef, type RefObject } from 'react';
import { horaEnEstudio, type Clase } from '@studio/shared';
import { INICIO_GRILLA, PX_POR_MINUTO, aMinutos } from './minutos.ts';

const MINUTOS_ANTES_DE_LA_PRIMERA = 30;
const MINUTOS_ANTES_DE_AHORA = 90;

export function useDesplazamientoAlAbrir({
  envoltura,
  clases,
  fechas,
  hoy,
  llegaronLosDatos,
}: {
  envoltura: RefObject<HTMLDivElement | null>;
  clases: Clase[];
  fechas: string[];
  hoy: string;
  llegaronLosDatos: boolean;
}) {
  const yaAbierta = useRef<Element | null>(null);

  useLayoutEffect(() => {
    const grilla = envoltura.current?.querySelector('[data-desplazable]');
    if (!grilla || grilla === yaAbierta.current || !llegaronLosDatos) return;
    yaAbierta.current = grilla;
    if (grilla.scrollTop !== 0) return;
    const aLaVista = clases.filter((clase) => fechas.includes(clase.fecha));
    const referencias = [
      ...(aLaVista.length > 0 ? [Math.min(...aLaVista.map((clase) => aMinutos(clase.horaInicio))) - MINUTOS_ANTES_DE_LA_PRIMERA] : []),
      ...(fechas.includes(hoy) ? [aMinutos(horaEnEstudio()) - MINUTOS_ANTES_DE_AHORA] : []),
    ];
    if (referencias.length > 0) grilla.scrollTop = Math.max(0, (Math.max(...referencias) - INICIO_GRILLA) * PX_POR_MINUTO);
  });
}
