import { z } from 'zod';
import { fechaDiaSchema, idEnTextoSchema, idSchema, type PersonaResumen } from './comun.ts';
import { MEDIOS_PAGO, type MedioPago } from './constantes.ts';

export const registrarPagoSchema = z.object({
  alumnoId: idSchema,
  packId: idSchema,
  medio: z.enum(MEDIOS_PAGO),
});

export type RegistrarPagoInput = z.infer<typeof registrarPagoSchema>;

export const anularPagoSchema = z.object({
  motivo: z.string().trim().min(1, 'Contá por qué se anula el pago'),
});

export const extenderVencimientoSchema = z.object({
  venceEl: fechaDiaSchema,
});

export const pagosQuerySchema = z.object({
  alumnoId: idEnTextoSchema,
});

export type EstadoPack = 'vigente' | 'por_vencer' | 'sin_clases' | 'vencido' | 'sin_pack';

export type PagoActual = {
  pack: string;
  cantidadClases: number;
  clasesRestantes: number;
  venceEl: string;
};

export type ResumenDelPack = { estadoPack: EstadoPack; pagoActual: PagoActual | null };

export type Pago = {
  id: number;
  alumnoId: number;
  pack: { id: number; nombre: string };
  cantidadClases: number;
  clasesUsadas: number;
  clasesRestantes: number;
  monto: number;
  medio: MedioPago;
  fecha: string;
  venceEl: string;
  vencido: boolean;
  anulado: boolean;
  motivoAnulacion: string | null;
  registradoPor: { id: number; nombre: string };
};

export type CompraDeHoy = {
  id: number;
  alumno: PersonaResumen;
  pack: string;
  monto: number;
  medio: MedioPago;
  fecha: string;
};

export type ComprasDeHoy = { total: number | null; items: CompraDeHoy[] };
