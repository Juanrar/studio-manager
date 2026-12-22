import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ActualizarProfesorInput,
  CrearProfesorInput,
  NuevoPorcentajeInput,
  PorcentajeProfesor,
  Profesor,
  ProfesorEnListado,
  ProfesorParaRecepcion,
} from '@studio/shared';
import { api, conQuery } from '../../lib/api.ts';

function consultaDeProfesores<T extends ProfesorParaRecepcion>(incluirInactivos: boolean) {
  return {
    queryKey: ['profesores', { incluirInactivos }],
    queryFn: async () =>
      (await api.get<{ items: T[] }>(conQuery('/profesores', { incluirInactivos: incluirInactivos || undefined }))).items,
  };
}

export function useProfesores() {
  return useQuery(consultaDeProfesores<ProfesorParaRecepcion>(false));
}

export function useProfesoresConClases({ incluirInactivos }: { incluirInactivos: boolean }) {
  return useQuery(consultaDeProfesores<ProfesorEnListado>(incluirInactivos));
}

export function useProfesor(id: number) {
  return useQuery({
    queryKey: ['profesores', id],
    queryFn: () => api.get<Profesor>(`/profesores/${id}`),
  });
}

export function useCrearProfesor() {
  const clienteQuery = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearProfesorInput) => api.post<Profesor>('/profesores', datos),
    onSuccess: () => clienteQuery.invalidateQueries({ queryKey: ['profesores'] }),
  });
}

export function useActualizarProfesor() {
  const clienteQuery = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: ActualizarProfesorInput }) =>
      api.patch<Profesor>(`/profesores/${id}`, datos),
    onSuccess: () => clienteQuery.invalidateQueries({ queryKey: ['profesores'] }),
  });
}

export function usePorcentajes(profesorId: number) {
  return useQuery({
    queryKey: ['profesores', profesorId, 'porcentajes'],
    queryFn: async () =>
      (await api.get<{ items: PorcentajeProfesor[] }>(`/profesores/${profesorId}/porcentajes`)).items,
  });
}

export function useAgregarPorcentaje(profesorId: number) {
  const clienteQuery = useQueryClient();
  return useMutation({
    mutationFn: (datos: NuevoPorcentajeInput) =>
      api.post<PorcentajeProfesor>(`/profesores/${profesorId}/porcentajes`, datos),
    onSuccess: () => clienteQuery.invalidateQueries({ queryKey: ['profesores'] }),
  });
}
