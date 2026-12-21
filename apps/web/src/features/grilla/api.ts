import {
  keepPreviousData,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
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
  const cambios = Object.fromEntries(Object.entries(datos).filter(([, valor]) => valor !== undefined));
  return { ...clase, ...cambios, profesor: (datos.profesorId !== undefined && profesor) || clase.profesor };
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

const rangosGuardados = (clienteQuery: QueryClient) =>
  clienteQuery
    .getQueryCache()
    .findAll({ queryKey: ['grilla'] })
    .map(({ queryKey, state }) => ({ queryKey, rango: state.data as ClasesDelRango | undefined, guardadoEn: state.dataUpdatedAt }));

function claseGuardada(clienteQuery: QueryClient, clase: Clase): Clase {
  const copias = rangosGuardados(clienteQuery)
    .sort((uno, otro) => otro.guardadoEn - uno.guardadoEn)
    .flatMap(({ rango }) => rango?.items ?? []);
  return copias.find(({ id }) => id === clase.id) ?? clase;
}

function guardarEnLaGrilla(clienteQuery: QueryClient, guardada: Clase) {
  for (const { queryKey, rango, guardadoEn } of rangosGuardados(clienteQuery)) {
    if (!rango) continue;
    const items = rango.items.map((clase) => (clase.id === guardada.id ? guardada : clase));
    clienteQuery.setQueryData<ClasesDelRango>(queryKey, { ...rango, items }, { updatedAt: guardadoEn });
  }
}

const ultimoPedidoPorClase = new WeakMap<QueryClient, Map<number, Promise<unknown>>>();

function enTurno<T>(clienteQuery: QueryClient, claseId: number, pedir: () => Promise<T>): Promise<T> {
  const ultimos = ultimoPedidoPorClase.get(clienteQuery) ?? new Map<number, Promise<unknown>>();
  ultimoPedidoPorClase.set(clienteQuery, ultimos);
  const pedido = (ultimos.get(claseId) ?? Promise.resolve()).then(pedir, pedir);
  ultimos.set(claseId, pedido);
  return pedido;
}

export function useCambiarClase() {
  const clienteQuery = useQueryClient();
  const recargar = useRecargar();
  return useMutation({
    mutationKey: CAMBIAR_CLASE,
    mutationFn: ({ clase, datos }: CambioDeClase) =>
      enTurno(clienteQuery, clase.id, async () => {
        const antes = claseGuardada(clienteQuery, clase);
        guardarEnLaGrilla(clienteQuery, await api.patch<Clase>(`/clases/${clase.id}`, datos));
        return antes;
      }),
    onSettled: () => {
      void recargar();
    },
  }).mutateAsync;
}

export function useBorrarClase() {
  const clienteQuery = useQueryClient();
  const recargar = useRecargar();
  return useMutation({
    mutationKey: BORRAR_CLASE,
    mutationFn: ({ clase }: { clase: Clase }) =>
      enTurno(clienteQuery, clase.id, async () => {
        const antes = claseGuardada(clienteQuery, clase);
        await api.delete(`/clases/${clase.id}`);
        return antes;
      }),
    onSettled: recargar,
  }).mutateAsync;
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
