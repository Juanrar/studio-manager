import { useCallback, useSyncExternalStore } from 'react';

export function useMedia(consulta: string): boolean {
  const suscribir = useCallback(
    (alCambiar: () => void) => {
      const media = window.matchMedia(consulta);
      media.addEventListener('change', alCambiar);
      return () => media.removeEventListener('change', alCambiar);
    },
    [consulta],
  );
  return useSyncExternalStore(suscribir, () => window.matchMedia(consulta).matches);
}

const TELEFONO = '(width < 48rem)';

export function useTelefono(): boolean {
  return useMedia(TELEFONO);
}
