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
