import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ActualizarClaseInput,
  AsistenciaParaRecepcion,
  AsistenciaRegistradaParaRecepcion,
  Clase,
  ClasesDelRango,
  RegistrarAsistenciaInput,
} from '@studio/shared';
import { api, conQuery } from '../../lib/api.ts';

export function useAgenda(fecha: string | undefined, hoy: string) {
  return useQuery({
    queryKey: ['agenda', fecha ?? `hoy-${hoy}`],
    queryFn: () => api.get<ClasesDelRango>(conQuery('/clases', { desde: fecha, hasta: fecha })),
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

export function useRegistrarAsistencia(claseId: number) {
  const recargar = useRecargarClase(claseId);
  return useMutation({
    mutationFn: (datos: RegistrarAsistenciaInput) =>
      api.post<AsistenciaRegistradaParaRecepcion>(`/clases/${claseId}/asistencias`, datos),
    onSuccess: recargar,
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
