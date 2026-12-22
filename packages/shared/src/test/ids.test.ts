import { describe, expect, it } from 'vitest';
import type { ZodTypeAny } from 'zod';
import { registrarAsistenciaSchema } from '../asistencias.ts';
import { actualizarClaseSchema, crearClaseUnicaSchema } from '../clases.ts';
import { actualizarHorarioSchema, crearHorarioSchema, horariosQuerySchema } from '../horarios.ts';
import { cerrarLiquidacionSchema, detalleLiquidacionQuerySchema } from '../liquidaciones.ts';

const ID_FUERA_DE_TOPE = Number.MAX_SAFE_INTEGER + 1;
const ID_FUERA_DE_TOPE_EN_TEXTO = '9007199254740992';
const MENSAJE = 'El id va de 1 a 9007199254740991';

type Caso = {
  nombre: string;
  esquema: ZodTypeAny;
  entrada: (id: number | string) => unknown;
  camino: (string | number)[];
};

const horario = { estilo: 'Salsa', diaSemana: 1, horaInicio: '18:00', horaFin: '19:00', profesorId: 1 };
const claseUnica = { fecha: '2026-03-10', horaInicio: '18:00', horaFin: '19:00', estilo: 'Salsa' };

const casosEnNumero: Caso[] = [
  { nombre: 'crearHorarioSchema.profesorId', esquema: crearHorarioSchema, entrada: (id) => ({ ...horario, profesorId: id }), camino: ['profesorId'] },
  { nombre: 'crearHorarioSchema.claseId', esquema: crearHorarioSchema, entrada: (id) => ({ ...horario, claseId: id }), camino: ['claseId'] },
  { nombre: 'actualizarHorarioSchema.profesorId', esquema: actualizarHorarioSchema, entrada: (id) => ({ profesorId: id }), camino: ['profesorId'] },
  { nombre: 'horariosQuerySchema.profesorId', esquema: horariosQuerySchema, entrada: (id) => ({ profesorId: id }), camino: ['profesorId'] },
  { nombre: 'registrarAsistenciaSchema.alumnoId', esquema: registrarAsistenciaSchema, entrada: (id) => ({ alumnoId: id }), camino: ['alumnoId'] },
  {
    nombre: 'registrarAsistenciaSchema.cobrar.packId',
    esquema: registrarAsistenciaSchema,
    entrada: (id) => ({ alumnoId: 1, cobrar: { packId: id, medio: 'efectivo' } }),
    camino: ['cobrar', 'packId'],
  },
  { nombre: 'actualizarClaseSchema.profesorId', esquema: actualizarClaseSchema, entrada: (id) => ({ profesorId: id }), camino: ['profesorId'] },
  { nombre: 'crearClaseUnicaSchema.profesorId', esquema: crearClaseUnicaSchema, entrada: (id) => ({ ...claseUnica, profesorId: id }), camino: ['profesorId'] },
  {
    nombre: 'detalleLiquidacionQuerySchema.profesorId',
    esquema: detalleLiquidacionQuerySchema,
    entrada: (id) => ({ periodo: '2026-03', profesorId: id }),
    camino: ['profesorId'],
  },
  {
    nombre: 'cerrarLiquidacionSchema.profesorId',
    esquema: cerrarLiquidacionSchema,
    entrada: (id) => ({ profesorId: id, periodo: '2026-03', monto: 0 }),
    camino: ['profesorId'],
  },
];

const ESQUEMAS_CON_COERCE = ['horariosQuerySchema.profesorId', 'detalleLiquidacionQuerySchema.profesorId'];

const casosEnTexto = casosEnNumero.filter((caso) => ESQUEMAS_CON_COERCE.includes(caso.nombre));

function erroresDe(esquema: ZodTypeAny, entrada: unknown) {
  const resultado = esquema.safeParse(entrada);
  return resultado.success ? [] : resultado.error.issues.map((error) => ({ camino: error.path, mensaje: error.message }));
}

describe('tope de id en horarios, asistencias, clases y liquidaciones', () => {
  it.each(casosEnNumero)('$nombre acepta el id máximo', ({ esquema, entrada }) => {
    expect(erroresDe(esquema, entrada(Number.MAX_SAFE_INTEGER))).toEqual([]);
  });

  it.each(casosEnNumero)('$nombre rechaza un id mayor a Number.MAX_SAFE_INTEGER', ({ esquema, entrada, camino }) => {
    expect(erroresDe(esquema, entrada(ID_FUERA_DE_TOPE))).toEqual([{ camino, mensaje: MENSAJE }]);
  });

  it.each(casosEnTexto)('$nombre rechaza en texto un id mayor a Number.MAX_SAFE_INTEGER', ({ esquema, entrada, camino }) => {
    expect(erroresDe(esquema, entrada(ID_FUERA_DE_TOPE_EN_TEXTO))).toEqual([{ camino, mensaje: MENSAJE }]);
  });
});
