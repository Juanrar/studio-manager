import { z } from 'zod';
import { esFechaDia } from './fechas.ts';

export type PersonaResumen = { id: number; nombre: string; apellido: string };

export type Listado<T> = {
  items: T[];
  total: number;
  pagina: number;
  porPagina: number;
};

const ID_MAXIMO = Number.MAX_SAFE_INTEGER;
const MENSAJE_DE_ID_FUERA_DE_RANGO = `El id va de 1 a ${ID_MAXIMO}`;

const conTopeDeId = (numero: z.ZodNumber) =>
  numero.int().min(1, MENSAJE_DE_ID_FUERA_DE_RANGO).max(ID_MAXIMO, MENSAJE_DE_ID_FUERA_DE_RANGO);

export const idSchema = conTopeDeId(z.number());

export const idEnTextoSchema = conTopeDeId(z.coerce.number());

const PAGINA_MAXIMA = 100_000;
const MENSAJE_DE_PAGINA_FUERA_DE_RANGO = `La página va de 1 a ${PAGINA_MAXIMA}`;

export const listadoQuerySchema = z.object({
  q: z.string().trim().optional(),
  pagina: z.coerce
    .number()
    .int()
    .min(1, MENSAJE_DE_PAGINA_FUERA_DE_RANGO)
    .max(PAGINA_MAXIMA, MENSAJE_DE_PAGINA_FUERA_DE_RANGO)
    .default(1),
  porPagina: z.coerce.number().int().min(1).max(100).default(20),
  incluirInactivos: z
    .enum(['true', 'false'])
    .optional()
    .transform((valor) => valor === 'true'),
});

export type ListadoQuery = z.infer<typeof listadoQuerySchema>;

const PRIMER_ANIO = 1900;
const ULTIMO_ANIO = 2200;

export const MENSAJE_DE_ANIO_FUERA_DE_RANGO = `El año tiene que estar entre ${PRIMER_ANIO} y ${ULTIMO_ANIO}`;

export function tieneFormatoConAnioFueraDeRango(valor: string, formato: RegExp): boolean {
  const anio = Number(valor.slice(0, 4));
  return formato.test(valor) && (anio < PRIMER_ANIO || anio > ULTIMO_ANIO);
}

const FORMATO_DE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const fechaFueraDeRango = (valor: string): boolean => tieneFormatoConAnioFueraDeRango(valor, FORMATO_DE_FECHA);

export const fechaDiaSchema = z
  .string()
  .regex(FORMATO_DE_FECHA, 'La fecha tiene que tener el formato AAAA-MM-DD')
  .refine((valor) => fechaFueraDeRango(valor) || esFechaDia(valor), 'La fecha no existe')
  .refine((valor) => !fechaFueraDeRango(valor), MENSAJE_DE_ANIO_FUERA_DE_RANGO);

const vacioANull = <T>(valor: T | '' | null | undefined): T | null | undefined =>
  valor === '' ? null : valor;

export const textoOpcional = z.string().trim().nullable().optional().transform(vacioANull);

export const emailOpcional = z
  .union([z.literal(''), z.string().trim().toLowerCase().email('Email inválido')])
  .nullable()
  .optional()
  .transform(vacioANull);

export const fechaOpcional = z
  .union([z.literal(''), fechaDiaSchema])
  .nullable()
  .optional()
  .transform(vacioANull);

export const dniOpcional = z
  .union([z.literal(''), z.string().trim().regex(/^\d{6,9}$/, 'El DNI tiene que tener entre 6 y 9 números')])
  .nullable()
  .optional()
  .transform(vacioANull);

export const nombreSchema = z.string().trim().min(1, 'Es obligatorio');

export const PRECIO_MAXIMO = 1_000_000_000;

export const precioSchema = z
  .number({ invalid_type_error: 'El precio tiene que ser un número' })
  .int('El precio es en pesos enteros, sin centavos')
  .min(0, 'El precio no puede ser negativo')
  .max(PRECIO_MAXIMO, 'El precio puede ser de hasta $1.000.000.000');
