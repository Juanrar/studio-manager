import {
  SIN_CLASES_DISPONIBLES,
  YA_TIENE_CLASES_DISPONIBLES,
  type Asistencia,
  type AsistenciaParaRecepcion,
  type AsistenciaRegistrada,
  type AsistenciaRegistradaParaRecepcion,
  type CobroEnElActo,
  type RegistrarAsistenciaInput,
  type Rol,
} from '@studio/shared';
import { db } from '../../db/client.ts';
import { dividirEnPartes } from '../../lib/dinero.ts';
import { NoEncontradoError, ReglaDeNegocioError } from '../../lib/errores.ts';
import type { FechaDia } from '../../lib/fechas.ts';
import { esViolacionUnica } from '../../lib/postgres.ts';
import { bloquearAlumno, obtenerAlumno } from '../alumnos/alumnos.service.ts';
import { bloquearClase } from '../clases/clases.service.ts';
import { verificarMesAbierto } from '../liquidaciones/liquidaciones.service.ts';
import {
  elegirPagoParaAsistencia,
  registrarPagoEn,
  tienePagoConClasesPara,
  vencimientoDeUnaCompra,
} from '../pagos/pagos.service.ts';
import { porcentajeVigente } from '../profesores/profesores.service.ts';
import * as repo from './asistencias.repository.ts';

export async function registrarAsistenciaComo(
  usuario: { id: number; rol: Rol },
  claseId: number,
  datos: RegistrarAsistenciaInput,
  ahora: Date,
  hoy: FechaDia,
): Promise<AsistenciaRegistrada | AsistenciaRegistradaParaRecepcion> {
  const registrada = await registrarAsistencia(claseId, datos, usuario.id, ahora, hoy);
  return usuario.rol === 'admin' ? registrada : sinPorcentaje(registrada);
}

function sinPorcentaje<T extends Asistencia>({ porcentajeBp: _porcentajeBp, ...resto }: T): Omit<T, 'porcentajeBp'> {
  return resto;
}

export async function registrarAsistencia(
  claseId: number,
  datos: RegistrarAsistenciaInput,
  usuarioId: number,
  ahora: Date,
  hoy: FechaDia,
): Promise<AsistenciaRegistrada> {
  const alumno = await obtenerAlumno(datos.alumnoId);
  const nombreCompleto = `${alumno.nombre} ${alumno.apellido}`;

  const { id, cobro } = await db.transaction(async (tx) => {
    const clase = await bloquearClase(tx, claseId);
    if (clase.estado === 'cancelada') throw new ReglaDeNegocioError('La clase está cancelada');
    await verificarMesAbierto(tx, clase.profesorId, clase.fecha);
    if (await repo.estaAnotado(tx, clase.id, alumno.id)) throw yaAnotado(nombreCompleto);

    let pago = await elegirPagoParaAsistencia(tx, alumno.id, clase.fecha);
    let cobro: CobroEnElActo | null = null;
    if (pago === null) {
      if (datos.cobrar === undefined) {
        throw new ReglaDeNegocioError(
          `${nombreCompleto} no tiene clases disponibles para el ${clase.fecha}`,
          SIN_CLASES_DISPONIBLES,
        );
      }
      const venceEl = vencimientoDeUnaCompra(hoy);
      if (clase.fecha > venceEl) {
        throw new ReglaDeNegocioError(`La clase es el ${clase.fecha} y el pack vencería el ${venceEl}`);
      }
      await bloquearAlumno(tx, alumno.id);
      if (await tienePagoConClasesPara(tx, alumno.id, clase.fecha)) {
        throw new ReglaDeNegocioError(
          `${nombreCompleto} ya tiene clases disponibles para el ${clase.fecha}. Anotá la asistencia sin cobrar`,
          YA_TIENE_CLASES_DISPONIBLES,
        );
      }
      pago = await registrarPagoEn(tx, { alumnoId: alumno.id, ...datos.cobrar }, usuarioId, ahora, hoy);
      cobro = { monto: pago.monto, medio: datos.cobrar.medio };
    }

    const porcentajeBp = await porcentajeVigente(tx, clase.profesorId, clase.fecha);
    try {
      const id = await repo.insertar(tx, {
        claseId: clase.id,
        alumnoId: alumno.id,
        pagoId: pago.id,
        valorClase: dividirEnPartes(pago.monto, pago.cantidadClases),
        porcentajeBp,
        registradoPor: usuarioId,
        registradoEn: ahora,
      });
      return { id, cobro };
    } catch (error) {
      if (esViolacionUnica(error, 'asistencia_clase_alumno_uq')) {
        throw yaAnotado(nombreCompleto);
      }
      throw error;
    }
  });

  return { ...(await obtenerAsistencia(id)), cobro };
}

function yaAnotado(nombreCompleto: string): ReglaDeNegocioError {
  return new ReglaDeNegocioError(`${nombreCompleto} ya tiene la asistencia registrada en esta clase`);
}

export async function obtenerAsistencia(id: number): Promise<Asistencia> {
  const encontrada = await repo.buscarPorId(db, id);
  if (encontrada === null) throw new NoEncontradoError(`No existe la asistencia ${id}`);
  return encontrada;
}

export async function listarAsistenciasDeClase(
  claseId: number,
  rol: Rol,
): Promise<Asistencia[] | AsistenciaParaRecepcion[]> {
  const asistencias = await repo.listarDeClase(db, claseId);
  return rol === 'admin' ? asistencias : asistencias.map(sinPorcentaje);
}

export async function ultimasClases(alumnoIds: number[], hoy: FechaDia): Promise<Map<number, FechaDia>> {
  const ultimas = new Map<number, FechaDia>();
  for (const { alumnoId, fecha } of await repo.ultimasFechas(db, alumnoIds, hoy)) {
    if (fecha !== null) ultimas.set(alumnoId, fecha);
  }
  return ultimas;
}

export async function asistenciasDeAlumno(alumnoId: number): Promise<repo.ClaseDeAlumno[]> {
  return repo.listarDeAlumno(db, alumnoId);
}

export async function borrarAsistencia(id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const claseId = await repo.buscarClaseIdDe(tx, id);
    if (claseId === null) throw new NoEncontradoError(`No existe la asistencia ${id}`);
    const clase = await bloquearClase(tx, claseId);
    await verificarMesAbierto(tx, clase.profesorId, clase.fecha);
    await repo.borrar(tx, id);
  });
}
