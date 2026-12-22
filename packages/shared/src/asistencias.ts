import { z } from 'zod';
import { idSchema } from './comun.ts';
import { MEDIOS_PAGO, type MedioPago } from './constantes.ts';

export const registrarAsistenciaSchema = z.object({
  alumnoId: idSchema,
  cobrar: z
    .object({
      packId: idSchema,
      medio: z.enum(MEDIOS_PAGO),
    })
    .optional(),
});

export const SIN_CLASES_DISPONIBLES = 'SIN_CLASES_DISPONIBLES';

export const YA_TIENE_CLASES_DISPONIBLES = 'YA_TIENE_CLASES_DISPONIBLES';

export type RegistrarAsistenciaInput = z.infer<typeof registrarAsistenciaSchema>;

export type Asistencia = {
  id: number;
  claseId: number;
  alumno: { id: number; nombre: string; apellido: string };
  pagoId: number;
  pack: string;
  valorClase: number;
  porcentajeBp: number;
};

export type AsistenciaParaRecepcion = Omit<Asistencia, 'porcentajeBp'>;

export type CobroEnElActo = { monto: number; medio: MedioPago };

export type AsistenciaRegistrada = Asistencia & { cobro: CobroEnElActo | null };

export type AsistenciaRegistradaParaRecepcion = Omit<AsistenciaRegistrada, 'porcentajeBp'>;
