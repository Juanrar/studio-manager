import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  YA_TIENE_CLASES_DISPONIBLES,
  type ActualizarClaseInput,
  type AsistenciaParaRecepcion,
  type AsistenciaRegistradaParaRecepcion,
  type Clase,
  type ClasesDelRango,
  type RegistrarAsistenciaInput,
} from '@studio/shared';
import { ErrorDeApi, api, conQuery } from '../../lib/api.ts';

export function useAgenda(dia: string) {
  return useQuery({
    queryKey: ['agenda', dia],
    queryFn: () => api.get<ClasesDelRango>(conQuery('/clases', { desde: dia, hasta: dia })),
  });
}

export function useDetalleDeClase(id: number) {
  return useQuery({ queryKey: ['clases', id], queryFn: () => api.get<Clase>(`/clases/${id}`) });
}

export function useAsistencias(claseId: number) {
  return useQuery({
    queryKey: ['asistencias', claseId],
    queryFn: async () => (await api.get<{ items: AsistenciaParaRecepcion[] }>(`/clases/${claseId}/asistencias`)).items,
  });
}

function useRecargarClase(claseId: number) {
  const clienteQuery = useQueryClient();
  return () =>
    Promise.all([
      clienteQuery.invalidateQueries({ queryKey: ['asistencias', claseId] }),
      clienteQuery.invalidateQueries({ queryKey: ['clases', claseId] }),
      clienteQuery.invalidateQueries({ queryKey: ['agenda'] }),
      clienteQuery.invalidateQueries({ queryKey: ['pagos'] }),
      clienteQuery.invalidateQueries({ queryKey: ['alumnos'] }),
    ]);
}

export function yaTieneClasesDisponibles(error: unknown): boolean {
  return error instanceof ErrorDeApi && error.codigo === YA_TIENE_CLASES_DISPONIBLES;
}

export function useRegistrarAsistencia(claseId: number) {
  const clienteQuery = useQueryClient();
  const recargar = useRecargarClase(claseId);
  return useMutation({
    mutationFn: (datos: RegistrarAsistenciaInput) =>
      api.post<AsistenciaRegistradaParaRecepcion>(`/clases/${claseId}/asistencias`, datos),
    onSuccess: recargar,
    onError: async (error) => {
      if (yaTieneClasesDisponibles(error)) await clienteQuery.invalidateQueries({ queryKey: ['alumnos'] });
    },
  });
}

export function useQuitarAsistencia(claseId: number) {
  const recargar = useRecargarClase(claseId);
  return useMutation({
    mutationFn: (asistenciaId: number) => api.delete(`/asistencias/${asistenciaId}`),
    onSuccess: recargar,
  });
}

export function useActualizarClase(claseId: number) {
  const recargar = useRecargarClase(claseId);
  return useMutation({
    mutationFn: (datos: ActualizarClaseInput) => api.patch<Clase>(`/clases/${claseId}`, datos),
    onSuccess: recargar,
  });
}
