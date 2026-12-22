import { z } from 'zod';
import { TZ_ESTUDIO_POR_DEFECTO } from './lib/fechas.ts';

const SECRETO_DE_EJEMPLO = 'cambiar-por-un-valor-aleatorio-largo';

const variables = z.object({
  DATABASE_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32),
  TZ_ESTUDIO: z.string().default(TZ_ESTUDIO_POR_DEFECTO),
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  WEB_DIST: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODELO: z.string().min(1).default('gemini-3.1-flash-lite'),
  GEMINI_MODELO_RESPALDO: z.string().min(1).default('gemini-3.5-flash'),
});

const esquema = variables.refine(
  ({ NODE_ENV, SESSION_SECRET }) => NODE_ENV !== 'production' || SESSION_SECRET !== SECRETO_DE_EJEMPLO,
  {
    path: ['SESSION_SECRET'],
    message: 'es el valor de .env.example, que es público. En producción hace falta uno propio',
  },
);

const parseado = esquema.safeParse(process.env);

if (!parseado.success) {
  const detalle = parseado.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Variables de entorno inválidas:\n${detalle}`);
}

export const config = {
  databaseUrl: parseado.data.DATABASE_URL,
  sessionSecret: parseado.data.SESSION_SECRET,
  tzEstudio: parseado.data.TZ_ESTUDIO,
  port: parseado.data.PORT,
  nodeEnv: parseado.data.NODE_ENV,
  directorioWeb: parseado.data.WEB_DIST,
  gemini: {
    clave: parseado.data.GEMINI_API_KEY,
    modelo: parseado.data.GEMINI_MODELO,
    respaldo: parseado.data.GEMINI_MODELO_RESPALDO,
  },
};
