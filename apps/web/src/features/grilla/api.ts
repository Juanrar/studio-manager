import {
  keepPreviousData,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type MutationOptions,
  type QueryClient,
} from '@tanstack/react-query';
import type {
  ActualizarClaseInput,
  ActualizarHorarioInput,
  Clase,
  ClasesDelRango,
  CrearClaseUnicaInput,
  CrearHorarioInput,
  Horario,
} from '@studio/shared';
import { api, conQuery } from '../../lib/api.ts';

const PEDIDO_DE_CLASE = ['clase'];
const CAMBIAR_CLASE = [...PEDIDO_DE_CLASE, 'cambiar'];
const BORRAR_CLASE = [...PEDIDO_DE_CLASE, 'borrar'];

export type CambioDeClase = { clase: Clase; datos: ActualizarClaseInput; profesor?: Clase['profesor'] | undefined };

function conElCambio(clase: Clase, { datos, profesor }: CambioDeClase): Clase {
  const cambios = Object.fromEntries(Object.entries({ ...datos, profesor }).filter(([, valor]) => valor !== undefined));
  return { ...clase, ...cambios };
}

function conLosCambios(rango: ClasesDelRango, cambios: CambioDeClase[]): ClasesDelRango {
  return {
    ...rango,
    items: rango.items.map((clase) => cambios.filter((cambio) => cambio.clase.id === clase.id).reduce(conElCambio, clase)),
  };
}

export function useClasesDelRango(desde: string, hasta: string) {
  const pendientes = useMutationState({
    filters: { mutationKey: CAMBIAR_CLASE, status: 'pending' },
    select: (pedido) => pedido.state.variables as CambioDeClase,
  });
  return useQuery({
    queryKey: ['grilla', desde, hasta],
    queryFn: () => api.get<ClasesDelRango>(conQuery('/clases', { desde, hasta })),
    placeholderData: keepPreviousData,
    select: (rango) => conLosCambios(rango, pendientes),
  });
}

function useRecargar() {
  const clienteQuery = useQueryClient();
  return () =>
    Promise.all(
      ['grilla', 'agenda', 'clases', 'horarios', 'profesores'].map((clave) =>
        clienteQuery.invalidateQueries({ queryKey: [clave] }),
      ),
    );
}

function claseGuardada(clienteQuery: QueryClient, clase: Clase): Clase {
  const buscar = (type: 'active' | 'all') =>
    clienteQuery
      .getQueriesData<ClasesDelRango>({ queryKey: ['grilla'], type })
      .flatMap(([, rango]) => rango?.items ?? [])
      .find((item) => item.id === clase.id);
  return buscar('active') ?? buscar('all') ?? clase;
}

function guardarEnLaGrilla(clienteQuery: QueryClient, guardada: Clase) {
  clienteQuery.setQueriesData<ClasesDelRango>(
    { queryKey: ['grilla'] },
    (rango) => rango && { ...rango, items: rango.items.map((clase) => (clase.id === guardada.id ? guardada : clase)) },
  );
}

function enviarEnTurno<TDatos, TVariables extends { clase: Clase }>(
  clienteQuery: QueryClient,
  variables: TVariables,
  opciones: MutationOptions<TDatos, Error, TVariables>,
): Promise<TDatos> {
  return clienteQuery
    .getMutationCache()
    .build(clienteQuery, { ...opciones, scope: { id: `clase-${variables.clase.id}` } })
    .execute(variables);
}

export function useCambiarClase() {
  const clienteQuery = useQueryClient();
  const recargar = useRecargar();
  return (cambio: CambioDeClase) =>
    enviarEnTurno(clienteQuery, cambio, {
      mutationKey: CAMBIAR_CLASE,
      mutationFn: async ({ clase, datos }: CambioDeClase) => {
        const antes = claseGuardada(clienteQuery, clase);
        return { antes, guardada: await api.patch<Clase>(`/clases/${clase.id}`, datos) };
      },
      onSuccess: ({ guardada }) => guardarEnLaGrilla(clienteQuery, guardada),
      onSettled: () => {
        void recargar();
      },
    });
}

export function useBorrarClase() {
  const clienteQuery = useQueryClient();
  const recargar = useRecargar();
  return (clase: Clase) =>
    enviarEnTurno(clienteQuery, { clase }, {
      mutationKey: BORRAR_CLASE,
      mutationFn: async () => {
        const antes = claseGuardada(clienteQuery, clase);
        await api.delete(`/clases/${clase.id}`);
        return antes;
      },
      onSettled: recargar,
    });
}

export function useClasesConPedidosPendientes(): number[] {
  return useMutationState({
    filters: { mutationKey: PEDIDO_DE_CLASE, status: 'pending' },
    select: (pedido) => (pedido.state.variables as { clase: Clase }).clase.id,
  });
}

export function useCrearClaseUnica() {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: (datos: CrearClaseUnicaInput) => api.post<Clase>('/clases', datos),
    onSettled: recargar,
  });
}

export function useCambiarHorario() {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: ActualizarHorarioInput }) => api.patch<Horario>(`/horarios/${id}`, datos),
    onSettled: recargar,
  });
}

export function useCrearHorario() {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: (datos: CrearHorarioInput) => api.post<Horario>('/horarios', datos),
    onSettled: recargar,
  });
}
