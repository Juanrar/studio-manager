import { z } from 'zod';
import {
  MENSAJE_DE_ANIO_FUERA_DE_RANGO,
  idEnTextoSchema,
  idSchema,
  tieneFormatoConAnioFueraDeRango,
  type PersonaResumen,
} from './comun.ts';
import type { MedioPago } from './constantes.ts';

const FORMATO_DE_PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/;

export const periodoSchema = z
  .string()
  .regex(FORMATO_DE_PERIODO, 'El período tiene que tener el formato AAAA-MM')
  .refine((valor) => !tieneFormatoConAnioFueraDeRango(valor, FORMATO_DE_PERIODO), MENSAJE_DE_ANIO_FUERA_DE_RANGO);

export const periodoQuerySchema = z.object({ periodo: periodoSchema });

export const detalleLiquidacionQuerySchema = z.object({
  periodo: periodoSchema,
  profesorId: idEnTextoSchema,
});

export const cerrarLiquidacionSchema = z.object({
  profesorId: idSchema,
  periodo: periodoSchema,
  monto: z.number().int().nonnegative(),
});

export type CerrarLiquidacionInput = z.infer<typeof cerrarLiquidacionSchema>;

export type Liquidacion = {
  id: number;
  profesorId: number;
  periodo: string;
  monto: number;
  pagadoEn: string | null;
};

export type ResumenProfesor = {
  profesor: PersonaResumen;
  asistencias: number;
  montoCalculado: number;
  liquidacion: Liquidacion | null;
};

export type ResumenDelPeriodo = { periodo: string; items: ResumenProfesor[] };

export type DetalleDeClase = {
  claseId: number;
  fecha: string;
  estilo: string;
  asistentes: number;
  monto: number;
};

export type IngresosDelPeriodo = {
  periodo: string;
  total: number;
  porMedio: { medio: MedioPago; cantidad: number; total: number }[];
};
