import { describe, expect, it } from 'vitest';
import { ErrorDeApi } from '../api.ts';
import { crearClienteQuery } from '../query.ts';

describe('crearClienteQuery', () => {
  it.each([
    { status: 401, pedidos: 1 },
    { status: 500, pedidos: 2 },
  ])('una lectura que falla con $status se pide $pedidos veces', async ({ status, pedidos }) => {
    const error = new ErrorDeApi(status, 'No se pudo');
    let hechos = 0;

    const lectura = crearClienteQuery().fetchQuery({
      queryKey: ['packs'],
      retryDelay: 0,
      queryFn: () => {
        hechos += 1;
        return Promise.reject(error);
      },
    });

    await expect(lectura).rejects.toBe(error);
    expect(hechos).toBe(pedidos);
  });
});
