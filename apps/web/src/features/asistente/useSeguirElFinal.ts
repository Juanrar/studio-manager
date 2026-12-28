import { useEffect, useLayoutEffect, useRef } from 'react';
import type { MensajeDelChat } from './ConversacionDelAsistente.tsx';

const MARGEN_DEL_FINAL = 40;

export function useSeguirElFinal(mensajes: MensajeDelChat[], esperando: boolean, error: Error | null) {
  const contenido = useRef<HTMLDivElement>(null);
  const siguiendo = useRef(true);
  const hayConversacion = useRef(false);
  const ultimo = mensajes.at(-1);
  const idDelUltimoPropio = ultimo?.autor === 'usuario' ? ultimo.id : undefined;

  function bajar() {
    const caja = contenido.current?.parentElement;
    if (caja && hayConversacion.current && siguiendo.current) caja.scrollTop = caja.scrollHeight;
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
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(bajar);
    observador?.observe(caja);
    observador?.observe(contenido.current!);
    return () => {
      caja.removeEventListener('scroll', alDesplazar);
      observador?.disconnect();
    };
  }, []);

  return contenido;
}
