import type { ActualizarHorarioInput, CrearHorarioInput, Horario } from '@studio/shared';
import { config } from '../../config.ts';
import { db, type Ejecutor } from '../../db/client.ts';
import { NoEncontradoError, ReglaDeNegocioError } from '../../lib/errores.ts';
import { lunesDe, momentoEnEstudio, semanasDelHorizonte, sumarDias, type FechaDia } from '../../lib/fechas.ts';
import { sinIndefinidos } from '../../lib/objetos.ts';
import { esViolacionCheck } from '../../lib/postgres.ts';
import { adoptarClaseUnica, crearClasesQueFaltan, quitarClasesDesde, seguirAlHorario } from '../clases/clases.service.ts';
import { verificarProfesorActivo } from '../profesores/profesores.service.ts';
import * as repo from './horarios.repository.ts';

export async function crearHorario(datos: CrearHorarioInput, hoy: FechaDia): Promise<Horario> {
  return db.transaction((tx) => crearHorarioEn(tx, datos, hoy));
}

export async function crearHorarioEn(ej: Ejecutor, datos: CrearHorarioInput, hoy: FechaDia): Promise<Horario> {
  const creado = await insertarFila(ej, datos, hoy);
  if (datos.claseId !== undefined) {
    await adoptarClaseUnica(ej, datos.claseId, creado.id, datos.desde ?? lunesDe(hoy));
  }
  await generarClases(ej, hoy, creado.id);
  return creado;
}

export async function actualizarHorario(id: number, datos: ActualizarHorarioInput, instante: Date): Promise<Horario> {
  const ahora = momentoEnEstudio(instante, config.tzEstudio);
  const hoy = ahora.dia;
  return db.transaction(async (tx) => {
    if (!(await repo.bloquear(tx, id))) throw new NoEncontradoError(`No existe el horario ${id}`);
    const viejo = await obtenerHorario(id, tx);
    const { activo, desde, ...cambios } = datos;
    const inicio = desde !== undefined && desde > hoy ? desde : hoy;

    if (Object.values(cambios).some((valor) => valor !== undefined)) {
      await seguirAlHorario(tx, { id, profesorId: viejo.profesor.id }, inicio, ahora, async () => {
        const nuevo = await actualizarFila(tx, viejo, cambios);
        return { diaSemana: nuevo.diaSemana, horaInicio: nuevo.horaInicio, profesorId: nuevo.profesor.id };
      });
    }
    if (activo === false) {
      await quitarClasesDesde(tx, viejo, inicio, ahora);
      if (viejo.activo) await actualizarFila(tx, viejo, { activo: false });
    }
    if (activo === true && !viejo.activo) {
      await reactivar(tx, id, lunesDe(hoy));
      await generarClases(tx, hoy, id);
    }

    return obtenerHorario(id, tx);
  });
}

export async function generarClases(ej: Ejecutor, hoy: FechaDia, horarioId?: number): Promise<number> {
  const semanas = semanasDelHorizonte(hoy);
  let creadas = 0;
  for (const id of await repo.idsParaGenerar(ej, horarioId)) {
    creadas += await ej.transaction(async (tx) => {
      const horario = await repo.bloquearParaGenerar(tx, id);
      if (horario === null) return 0;
      const suyas = semanas.filter(
        (lunes) => lunes >= horario.vigenteDesde && sumarDias(lunes, horario.diaSemana - 1) >= hoy,
      );
      return crearClasesQueFaltan(tx, [horario], suyas);
    });
  }
  return creadas;
}

export async function obtenerHorario(id: number, ej: Ejecutor = db): Promise<Horario> {
  const encontrado = await repo.buscarPorId(ej, id);
  if (encontrado === null) throw new NoEncontradoError(`No existe el horario ${id}`);
  return encontrado;
}

export async function listarHorarios(filtros: repo.FiltrosDeHorarios): Promise<Horario[]> {
  return repo.listar(db, filtros);
}

async function insertarFila(ej: Ejecutor, datos: CrearHorarioInput, hoy: FechaDia): Promise<Horario> {
  const { desde, claseId: _claseId, ...horario } = datos;
  const vigenteDesde = desde ?? lunesDe(hoy);
  if (vigenteDesde < lunesDe(hoy)) throw new ReglaDeNegocioError('Un horario nuevo rige desde esta semana o una posterior');
  await verificarProfesorActivo(ej, horario.profesorId);
  const id = await repo.insertar(ej, { ...horario, nivel: horario.nivel ?? null, vigenteDesde });
  return obtenerHorario(id, ej);
}

async function actualizarFila(
  ej: Ejecutor,
  viejo: Pick<Horario, 'id' | 'profesor'>,
  cambios: Omit<ActualizarHorarioInput, 'desde'>,
): Promise<Horario> {
  const { id } = viejo;
  if (cambios.profesorId !== undefined && cambios.profesorId !== viejo.profesor.id) {
    await verificarProfesorActivo(ej, cambios.profesorId);
  }
  let existe: boolean;
  try {
    existe = await repo.actualizar(ej, id, sinIndefinidos(cambios));
  } catch (error) {
    if (esViolacionCheck(error, 'horario_horas_validas')) {
      throw new ReglaDeNegocioError('La hora de fin tiene que ser posterior a la de inicio');
    }
    throw error;
  }
  if (!existe) throw new NoEncontradoError(`No existe el horario ${id}`);
  return obtenerHorario(id, ej);
}

async function reactivar(ej: Ejecutor, id: number, desde: FechaDia): Promise<void> {
  await repo.actualizar(ej, id, { activo: true, vigenteDesde: desde });
}
