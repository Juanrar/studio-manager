import type {
  ActualizarProfesorInput,
  CrearProfesorInput,
  NuevoPorcentajeInput,
  PersonaResumen,
  PorcentajeProfesor,
  Profesor,
  ProfesorParaRecepcion,
  Rol,
} from '@studio/shared';
import { db, type Ejecutor } from '../../db/client.ts';
import { NoEncontradoError, ReglaDeNegocioError } from '../../lib/errores.ts';
import type { FechaDia } from '../../lib/fechas.ts';
import { sinIndefinidos } from '../../lib/objetos.ts';
import { esViolacionUnica } from '../../lib/postgres.ts';
import { normalizarNombre } from '../../lib/texto.ts';
import * as repo from './profesores.repository.ts';

export async function crearProfesor(datos: CrearProfesorInput, hoy: FechaDia): Promise<Profesor> {
  const id = await db.transaction((tx) => crearProfesorEn(tx, datos, hoy));
  return obtenerProfesor(id, hoy);
}

export async function crearProfesorEn(ej: Ejecutor, datos: CrearProfesorInput, hoy: FechaDia): Promise<number> {
  const { porcentajeBp, ...personales } = datos;
  let id: number;
  try {
    id = await repo.insertar(ej, {
      nombre: personales.nombre,
      apellido: personales.apellido,
      dni: personales.dni ?? null,
      email: personales.email ?? null,
      telefono: personales.telefono ?? null,
      aliasCbu: personales.aliasCbu ?? null,
    });
  } catch (error) {
    throw traducirDniRepetido(error);
  }
  await repo.insertarPorcentaje(ej, { profesorId: id, porcentajeBp, vigenteDesde: hoy });
  return id;
}

export async function buscarHomonimo(
  ej: Ejecutor,
  nombre: string,
  apellido: string,
  hoy: FechaDia,
): Promise<Profesor | null> {
  const buscado = normalizarNombre(`${nombre} ${apellido}`);
  const profesores = await repo.listar(ej, true, hoy);
  return profesores.find((p) => normalizarNombre(`${p.nombre} ${p.apellido}`) === buscado) ?? null;
}

export async function actualizarProfesor(
  id: number,
  datos: ActualizarProfesorInput,
  hoy: FechaDia,
): Promise<Profesor> {
  let existe: boolean;
  try {
    existe = await repo.actualizar(db, id, sinIndefinidos(datos));
  } catch (error) {
    throw traducirDniRepetido(error);
  }
  if (!existe) throw new NoEncontradoError(`No existe el profesor ${id}`);
  return obtenerProfesor(id, hoy);
}

function traducirDniRepetido(error: unknown): unknown {
  return esViolacionUnica(error, 'profesor_dni_unique')
    ? new ReglaDeNegocioError('Ya existe un profesor con ese DNI')
    : error;
}

export async function obtenerProfesor(id: number, hoy: FechaDia): Promise<Profesor> {
  const encontrado = await repo.buscarPorId(db, id, hoy);
  if (encontrado === null) throw new NoEncontradoError(`No existe el profesor ${id}`);
  return encontrado;
}

export async function verProfesor(id: number, hoy: FechaDia, rol: Rol): Promise<Profesor | ProfesorParaRecepcion> {
  const profesor = await obtenerProfesor(id, hoy);
  return rol === 'admin' ? profesor : paraRecepcion(profesor);
}

export function paraRecepcion({ id, nombre, apellido, activo }: Profesor): ProfesorParaRecepcion {
  return { id, nombre, apellido, activo };
}

export async function listarProfesores(incluirInactivos: boolean, hoy: FechaDia): Promise<Profesor[]> {
  return repo.listar(db, incluirInactivos, hoy);
}

export async function idsDadosDeAltaAntesDe(ej: Ejecutor, dia: FechaDia): Promise<Set<number>> {
  return new Set(await repo.idsConPorcentajeAntesDe(ej, dia));
}

export async function agregarPorcentaje(
  profesorId: number,
  datos: NuevoPorcentajeInput,
  hoy: FechaDia,
): Promise<PorcentajeProfesor> {
  return db.transaction(async (tx) => {
    await bloquearProfesor(tx, profesorId);
    if (datos.vigenteDesde < hoy) {
      throw new ReglaDeNegocioError(
        `Un porcentaje nuevo rige desde hoy o desde un día posterior: el ${datos.vigenteDesde} ya pasó`,
      );
    }
    const nuevo = await insertarPorcentajeNuevo(tx, profesorId, datos);
    const hasta = await repo.buscarVigenciaSiguiente(tx, profesorId, datos.vigenteDesde);
    await repo.pasarAsistenciasAlPorcentaje(tx, {
      profesorId,
      porcentajeBp: datos.porcentajeBp,
      desde: datos.vigenteDesde,
      hasta,
    });
    return nuevo;
  });
}

async function insertarPorcentajeNuevo(
  ej: Ejecutor,
  profesorId: number,
  datos: NuevoPorcentajeInput,
): Promise<PorcentajeProfesor> {
  try {
    return await repo.insertarPorcentaje(ej, { profesorId, ...datos });
  } catch (error) {
    if (esViolacionUnica(error, 'porcentaje_profesor_vigencia_uq')) {
      throw new ReglaDeNegocioError(`El profesor ya tiene un porcentaje desde el ${datos.vigenteDesde}`);
    }
    throw error;
  }
}

export async function listarPorcentajes(profesorId: number): Promise<PorcentajeProfesor[]> {
  return repo.listarPorcentajes(db, profesorId);
}

export async function bloquearProfesor(ej: Ejecutor, id: number): Promise<void> {
  if (!(await repo.bloquear(ej, id))) throw new NoEncontradoError(`No existe el profesor ${id}`);
}

export async function bloquearProfesorCompartido(ej: Ejecutor, id: number): Promise<void> {
  await repo.bloquearCompartido(ej, id);
}

export async function porcentajeVigente(ej: Ejecutor, profesorId: number, fecha: FechaDia): Promise<number> {
  await bloquearProfesorCompartido(ej, profesorId);
  const porcentaje = await repo.buscarPorcentajeVigente(ej, profesorId, fecha);
  if (porcentaje === null) {
    throw new ReglaDeNegocioError(`El profesor no tiene un porcentaje vigente el ${fecha}`);
  }
  return porcentaje;
}

export async function verificarProfesorActivo(ej: Ejecutor, id: number): Promise<PersonaResumen> {
  const encontrado = await repo.buscarResumen(ej, id);
  if (encontrado === null) throw new ReglaDeNegocioError(`No existe el profesor ${id}`);
  const { activo, ...resumen } = encontrado;
  if (!activo) {
    throw new ReglaDeNegocioError(`El profesor ${resumen.nombre} ${resumen.apellido} está dado de baja`);
  }
  return resumen;
}
