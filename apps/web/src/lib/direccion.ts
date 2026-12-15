import { fechaDiaSchema, periodoSchema } from '@studio/shared';

export function fechaValida(valor: string | null): string | undefined {
  const resultado = fechaDiaSchema.safeParse(valor);
  return resultado.success ? resultado.data : undefined;
}

export function periodoValido(valor: string | null): string | undefined {
  const resultado = periodoSchema.safeParse(valor);
  return resultado.success ? resultado.data : undefined;
}
