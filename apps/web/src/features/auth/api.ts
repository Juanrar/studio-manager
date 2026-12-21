import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoginInput, UsuarioPublico } from '@studio/shared';
import { api, esNoAutenticado } from '../../lib/api.ts';
import { CLAVE_SESION } from '../../lib/query.ts';

export function useSesion() {
  return useQuery({
    queryKey: CLAVE_SESION,
    queryFn: async (): Promise<UsuarioPublico | null> => {
      try {
        return await api.get<UsuarioPublico>('/auth/yo');
      } catch (error) {
        if (esNoAutenticado(error)) return null;
        throw error;
      }
    },
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useLogin() {
  const clienteQuery = useQueryClient();
  return useMutation({
    mutationFn: (datos: LoginInput) => api.post<UsuarioPublico>('/auth/login', datos),
    onSuccess: (usuario) => {
      clienteQuery.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== CLAVE_SESION[0] });
      clienteQuery.setQueryData(CLAVE_SESION, usuario);
    },
  });
}

export function useLogout() {
  const clienteQuery = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>('/auth/logout'),
    onSuccess: () => {
      clienteQuery.clear();
      clienteQuery.setQueryData(CLAVE_SESION, null);
    },
  });
}
