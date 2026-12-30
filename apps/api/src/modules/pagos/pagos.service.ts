import type {
  ComprasDeHoy,
  IngresosDelPeriodo,
  Pago,
  RegistrarPagoInput,
  ResumenDelPack,
  Rol,
} from '@studio/shared';
import { config } from '../../config.ts';
import { db, type Ejecutor } from '../../db/client.ts';
import { dividirEnPartes } from '../../lib/dinero.ts';
import { NoEncontradoError, ReglaDeNegocioError } from '../../lib/errores.ts';
import { hoyEnEstudio, rangoDelPeriodo, sumarUnMes, type FechaDia, type Periodo } from '../../lib/fechas.ts';
import { bloquearAlumno, desactivarAlumnoBloqueado, obtenerAlumno, reactivarPorCompra } from '../alumnos/alumnos.service.ts';
import { obtenerPack } from '../packs/packs.service.ts';
import { estadoDelPack } from './estado-del-pack.ts';
import * as repo from './pagos.repository.ts';

export async function registrarPago(
  datos: RegistrarPagoInput,
  usuarioId: number,
  ahora: Date,
  hoy: FechaDia,
): Promise<Pago> {
  const { id } = await db.transaction((tx) => registrarPagoEn(tx, datos, usuarioId, ahora, hoy));
  return obtenerPago(id, hoy);
}

export async function registrarPagoEn(
  ej: Ejecutor,
  datos: RegistrarPagoInput,
  usuarioId: number,
  ahora: Date,
  hoy: FechaDia,
): Promise<repo.PagoUsable> {
  const alumno = await obtenerAlumno(datos.alumnoId);
  const pack = await obtenerPack(datos.packId);
  if (!pack.activo) throw new ReglaDeNegocioError(`El pack ${pack.nombre} ya no se vende`);

  const reactivoAlAlumno = await reactivarPorCompra(ej, alumno.id, usuarioId, ahora);
  const id = await repo.insertar(ej, {
    alumnoId: alumno.id,
    packId: pack.id,
    cantidadClases: pack.cantidadClases,
    monto: pack.precio,
    medio: datos.medio,
    fecha: ahora,
    venceEl: vencimientoDeUnaCompra(hoy),
    registradoPor: usuarioId,
    reactivoAlAlumno,
  });
  return { id, monto: pack.precio, cantidadClases: pack.cantidadClases };
}

export function vencimientoDeUnaCompra(hoy: FechaDia): FechaDia {
  return sumarUnMes(hoy);
}

export async function anularPago(
  id: number,
  motivo: string,
  usuarioId: number,
  ahora: Date,
  hoy: FechaDia,
): Promise<Pago> {
  await db.transaction(async (tx) => {
    const pago = await repo.bloquear(tx, id);
    if (pago === null) throw new NoEncontradoError(`No existe el pago ${id}`);
    if (pago.anuladoEn !== null) throw new ReglaDeNegocioError('El pago ya está anulado');
    if ((await repo.contarAsistencias(tx, id)) > 0) {
      throw new ReglaDeNegocioError('El pago tiene asistencias registradas. Borralas antes de anularlo');
    }
    await repo.actualizar(tx, id, { anuladoEn: ahora, motivoAnulacion: motivo });
    if (pago.reactivoAlAlumno) await deshacerLaReactivacion(tx, pago, usuarioId, ahora);
  });
  return obtenerPago(id, hoy);
}

async function deshacerLaReactivacion(
  tx: Ejecutor,
  pago: repo.PagoBloqueado,
  usuarioId: number,
  ahora: Date,
): Promise<void> {
  const alumno = await bloquearAlumno(tx, pago.alumnoId);
  if (!alumno.activo) return;
  if (await repo.hayOtroSinAnularDesde(tx, pago)) return;
  await desactivarAlumnoBloqueado(tx, pago.alumnoId, usuarioId, ahora);
}

export async function extenderVencimiento(id: number, venceEl: FechaDia, hoy: FechaDia): Promise<Pago> {
  await db.transaction(async (tx) => {
    const pago = await repo.bloquear(tx, id);
    if (pago === null) throw new NoEncontradoError(`No existe el pago ${id}`);
    const diaDeCompra = hoyEnEstudio(pago.fecha, config.tzEstudio);
    if (venceEl <= diaDeCompra) {
      throw new ReglaDeNegocioError(`El vencimiento tiene que ser posterior a la compra (${diaDeCompra})`);
    }
    const ultimaClase = await repo.ultimaClaseAnotada(tx, id);
    if (ultimaClase !== null && venceEl < ultimaClase) {
      throw new ReglaDeNegocioError(
        `El pago tiene una clase anotada el ${ultimaClase}: el vencimiento no puede ser anterior`,
      );
    }
    await repo.actualizar(tx, id, { venceEl });
  });
  return obtenerPago(id, hoy);
}

export async function obtenerPago(id: number, hoy: FechaDia): Promise<Pago> {
  const fila = await repo.buscarPorId(db, id);
  if (fila === null) throw new NoEncontradoError(`No existe el pago ${id}`);
  return aPago(fila, hoy);
}

export async function listarPagosDeAlumno(alumnoId: number, hoy: FechaDia): Promise<Pago[]> {
  const filas = await repo.listarDeAlumno(db, alumnoId);
  return filas.map((fila) => aPago(fila, hoy));
}

function aPago(fila: repo.FilaPago, hoy: FechaDia): Pago {
  const { anuladoEn, fecha, ...resto } = fila;
  return {
    ...resto,
    fecha: fecha.toISOString(),
    clasesRestantes: fila.cantidadClases - fila.clasesUsadas,
    vencido: fila.venceEl < hoy,
    anulado: anuladoEn !== null,
  };
}

export async function resumenDePacks(alumnoIds: number[], hoy: FechaDia): Promise<Map<number, ResumenDelPack>> {
  const filas = await repo.listarParaEstadoDelPack(db, alumnoIds, hoy);
  const porAlumno = Map.groupBy(filas, (fila) => fila.alumnoId);
  return new Map(alumnoIds.map((id) => [id, estadoDelPack(porAlumno.get(id) ?? [], hoy)]));
}

export type ComprasDelAlumno = { ultimaCompra: FechaDia; tienePackSinVencer: boolean };

export async function comprasDeAlumnos(
  ej: Ejecutor,
  alumnoIds: number[],
  hoy: FechaDia,
): Promise<Map<number, ComprasDelAlumno>> {
  const filas = await repo.listarComprasDeAlumnos(ej, alumnoIds, hoy);
  return new Map(
    filas.map((fila) => [
      fila.alumnoId,
      { ultimaCompra: hoyEnEstudio(fila.ultimaCompra!, config.tzEstudio), tienePackSinVencer: fila.sinVencer },
    ]),
  );
}

export async function elegirPagoParaAsistencia(
  tx: Ejecutor,
  alumnoId: number,
  fecha: FechaDia,
): Promise<repo.PagoUsable | null> {
  const candidatos = await repo.bloquearValidos(tx, alumnoId, fecha);
  for (const { id, monto, cantidadClases } of candidatos.sort(primeroElQueVenceAntes)) {
    const usadas = await repo.contarAsistencias(tx, id);
    if (usadas < cantidadClases) return { id, monto, cantidadClases };
  }
  return null;
}

export async function tienePagoConClasesPara(ej: Ejecutor, alumnoId: number, fecha: FechaDia): Promise<boolean> {
  return repo.hayValidoConClasesLibres(ej, alumnoId, fecha);
}

function primeroElQueVenceAntes(a: repo.PagoValido, b: repo.PagoValido): number {
  if (a.venceEl !== b.venceEl) return a.venceEl < b.venceEl ? -1 : 1;
  return a.fecha.getTime() - b.fecha.getTime() || a.id - b.id;
}

export async function comprasDeHoy(hoy: FechaDia, rol: Rol): Promise<ComprasDeHoy> {
  const filas = await repo.listarComprasDelDia(db, hoy, config.tzEstudio);
  return {
    total: rol === 'admin' ? filas.reduce((suma, fila) => suma + fila.monto, 0) : null,
    items: filas.map(({ fecha, ...compra }) => ({ ...compra, fecha: fecha.toISOString() })),
  };
}

export async function ingresosDelPeriodo(periodo: Periodo): Promise<IngresosDelPeriodo> {
  const { desde, hasta } = rangoDelPeriodo(periodo);
  const porMedio = await repo.ingresosPorMedio(db, desde, hasta, config.tzEstudio);
  return { periodo, total: porMedio.reduce((suma, fila) => suma + fila.total, 0), porMedio };
}

export async function cobradoPorDia(periodo: Periodo): Promise<Map<FechaDia, number>> {
  const { desde, hasta } = rangoDelPeriodo(periodo);
  const filas = await repo.cobradoPorDia(db, desde, hasta, config.tzEstudio);
  return new Map(filas.map((fila) => [fila.fecha, fila.total]));
}

export async function alumnosNuevos(periodo: Periodo): Promise<number> {
  const { desde, hasta } = rangoDelPeriodo(periodo);
  return repo.contarAlumnosNuevos(db, desde, hasta, config.tzEstudio);
}

export async function clasesPerdidas(
  periodo: Periodo,
  hoy: FechaDia,
): Promise<{ clases: number; valor: number }> {
  const { desde, hasta } = rangoDelPeriodo(periodo);
  const vencidos = await repo.listarVencidosEnElPeriodo(db, desde, hasta, hoy);
  return vencidos.reduce(
    (total, pago) => {
      const sinUsar = pago.cantidadClases - pago.clasesUsadas;
      return {
        clases: total.clases + sinUsar,
        valor: total.valor + sinUsar * dividirEnPartes(pago.monto, pago.cantidadClases),
      };
    },
    { clases: 0, valor: 0 },
  );
}
