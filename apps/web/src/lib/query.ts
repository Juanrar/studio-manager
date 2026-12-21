import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { esNoAutenticado } from './api.ts';

export const CLAVE_SESION = ['sesion'] as const;

export function crearClienteQuery({ reintentos = true }: { reintentos?: boolean } = {}): QueryClient {
  function salirSiVencioLaSesion(error: Error) {
    if (esNoAutenticado(error)) clienteQuery.setQueryData(CLAVE_SESION, null);
  }

  const clienteQuery = new QueryClient({
    queryCache: new QueryCache({ onError: salirSiVencioLaSesion }),
    mutationCache: new MutationCache({ onError: salirSiVencioLaSesion }),
    defaultOptions: {
      queries: {
        retry: (fallas, error) => reintentos && fallas < 1 && !esNoAutenticado(error),
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
  return clienteQuery;
}
