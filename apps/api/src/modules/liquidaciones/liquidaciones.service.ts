import type { CerrarLiquidacionInput, DetalleDeClase, Liquidacion, ResumenDelPeriodo } from '@studio/shared';
import { db, type Ejecutor } from '../../db/client.ts';
import { aplicarPorcentaje, formatearPesos } from '../../lib/dinero.ts';
import { NoEncontradoError, ReglaDeNegocioError } from '../../lib/errores.ts';
import { periodoDe, rangoDelPeriodo, type FechaDia, type Periodo } from '../../lib/fechas.ts';
import {
  bloquearProfesor,
  bloquearProfesorCompartido,
  idsDadosDeAltaAntesDe,
  listarProfesores,
} from '../profesores/profesores.service.ts';
import * as repo from './liquidaciones.repository.ts';

function montoDe(asistencias: repo.AsistenciaLiquidable[]): number {
  return asistencias.reduce((total, a) => total + aplicarPorcentaje(a.valorClase, a.porcentajeBp), 0);
}

export async function resumenDelPeriodo(periodo: Periodo, hoy: FechaDia): Promise<ResumenDelPeriodo> {
  const { desde, hasta } = rangoDelPeriodo(periodo);
  const [profesores, dadosDeAlta, asistencias, liquidaciones] = await Promise.all([
    listarProfesores(true, hoy),
    idsDadosDeAltaAntesDe(db, hasta),
    repo.listarAsistenciasDelPeriodo(db, desde, hasta),
    repo.listarDelPeriodo(db, desde),
  ]);

  const porProfesor = Map.groupBy(asistencias, (a) => a.profesorId);
  const liquidacionPorProfesor = new Map(liquidaciones.map((l) => [l.profesorId, l]));

  return {
    periodo,
    items: profesores
      .filter((p) => (p.activo && dadosDeAlta.has(p.id)) || porProfesor.has(p.id))
      .map((p) => {
        const suyas = porProfesor.get(p.id) ?? [];
        return {
          profesor: { id: p.id, nombre: p.nombre, apellido: p.apellido },
          asistencias: suyas.length,
          montoCalculado: montoDe(suyas),
          liquidacion: liquidacionPorProfesor.get(p.id) ?? null,
        };
      }),
  };
}

export async function detalleDelPeriodo(profesorId: number, periodo: Periodo): Promise<DetalleDeClase[]> {
  const { desde, hasta } = rangoDelPeriodo(periodo);
  const asistencias = await repo.listarAsistenciasDelPeriodo(db, desde, hasta, profesorId);
  const porClase = Map.groupBy(asistencias, (a) => a.claseId);
  return [...porClase.values()].map((deLaClase) => {
    const primera = deLaClase[0]!;
    return {
      claseId: primera.claseId,
      fecha: primera.fecha,
      estilo: primera.estilo,
      asistentes: deLaClase.length,
      monto: montoDe(deLaClase),
    };
  });
}

export async function cerrarLiquidacion(
  { profesorId, periodo, monto: montoConfirmado }: CerrarLiquidacionInput,
  usuarioId: number,
  hoy: FechaDia,
): Promise<Liquidacion> {
  const { desde, hasta } = rangoDelPeriodo(periodo);
  if (hoy < hasta) throw new ReglaDeNegocioError(`El período ${periodo} todavía no terminó`);

  return db.transaction(async (tx) => {
    await bloquearProfesor(tx, profesorId);
    await verificarMesAbierto(tx, profesorId, desde);
    if (!(await idsDadosDeAltaAntesDe(tx, hasta)).has(profesorId)) {
      throw new ReglaDeNegocioError(`El profesor todavía no estaba dado de alta en ${periodo}`);
    }
    const monto = montoDe(await repo.listarAsistenciasDelPeriodo(tx, desde, hasta, profesorId));
    if (monto !== montoConfirmado) {
      throw new ReglaDeNegocioError(`El sueldo cambió: ahora es ${formatearPesos(monto)}. Revisalo antes de cerrar`);
    }
    return repo.insertar(tx, { profesorId, periodo: desde, monto, registradoPor: usuarioId });
  });
}

export async function marcarPagada(id: number, ahora: Date): Promise<Liquidacion> {
  const liquidacion = await repo.marcarPagada(db, id, ahora);
  if (liquidacion === null) throw new NoEncontradoError(`No existe la liquidación ${id}`);
  return liquidacion;
}

export async function verificarMesAbierto(ej: Ejecutor, profesorId: number, fecha: FechaDia): Promise<void> {
  await bloquearProfesorCompartido(ej, profesorId);
  const periodo = periodoDe(fecha);
  const cerrada = await repo.buscarCerrada(ej, profesorId, `${periodo}-01`);
  if (cerrada !== null) {
    throw new ReglaDeNegocioError(
      `La liquidación de ${periodo} de ${cerrada.nombre} ${cerrada.apellido} ya está cerrada`,
    );
  }
}
