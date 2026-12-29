import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { MensajeDelChat } from './ConversacionDelAsistente.tsx';

const MARGEN_DEL_FINAL = 40;
const AIRE_SOBRE_EL_PIE = 8;

function focoEnLosMensajes(contenido: HTMLElement | null): Element | null {
  const activo = document.activeElement;
  return contenido?.querySelector('[data-mensajes]')?.contains(activo) ? activo : null;
}

function medirElPie(pie: HTMLDivElement | null) {
  if (!pie || typeof ResizeObserver === 'undefined') return;
  const observador = new ResizeObserver(() => {
    pie.parentElement?.style.setProperty('--alto-del-pie', `${pie.offsetHeight + AIRE_SOBRE_EL_PIE}px`);
  });
  observador.observe(pie);
  return () => observador.disconnect();
}

export function useSeguirElFinal(mensajes: MensajeDelChat[], esperando: boolean, error: Error | null) {
  const contenido = useRef<HTMLDivElement>(null);
  const siguiendo = useRef(true);
  const hayConversacion = useRef(false);
  const ultimo = mensajes.at(-1);
  const idDelUltimoPropio = ultimo?.autor === 'usuario' ? ultimo.id : undefined;

  function bajar() {
    const caja = contenido.current?.parentElement;
    if (!caja || !hayConversacion.current || !siguiendo.current || focoEnLosMensajes(contenido.current)) return;
    caja.scrollTop = caja.scrollHeight;
  }

  useLayoutEffect(() => {
    if (idDelUltimoPropio !== undefined) siguiendo.current = true;
  }, [idDelUltimoPropio]);

  useLayoutEffect(() => {
    hayConversacion.current = mensajes.length > 0 || esperando;
    if (!hayConversacion.current) siguiendo.current = true;
    bajar();
  }, [mensajes, esperando, error]);

  useEffect(() => {
    const caja = contenido.current?.parentElement;
    if (!caja) return;
    function alDesplazar() {
      siguiendo.current = caja!.scrollHeight - caja!.scrollTop - caja!.clientHeight <= MARGEN_DEL_FINAL;
    }
    caja.addEventListener('scroll', alDesplazar, { passive: true });
    let altoAnterior = caja.clientHeight;
    function alCambiarDeTamano() {
      const seAchico = caja!.clientHeight < altoAnterior;
      altoAnterior = caja!.clientHeight;
      const conFoco = focoEnLosMensajes(contenido.current);
      if (!conFoco) bajar();
      else if (seAchico || siguiendo.current) conFoco.scrollIntoView({ block: 'nearest' });
    }
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(alCambiarDeTamano);
    observador?.observe(caja);
    observador?.observe(contenido.current!);
    return () => {
      caja.removeEventListener('scroll', alDesplazar);
      observador?.disconnect();
    };
  }, []);

  const pie = useCallback(medirElPie, []);

  return { contenido, pie };
}
