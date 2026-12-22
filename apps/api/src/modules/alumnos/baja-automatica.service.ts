import { config } from '../../config.ts';
import { db, type Ejecutor } from '../../db/client.ts';
import { hoyEnEstudio, type FechaDia } from '../../lib/fechas.ts';
import { comprasDeAlumnos } from '../pagos/pagos.service.ts';
import * as repo from './alumnos.repository.ts';
import { correspondeBajaAutomatica } from './baja-automatica.ts';

export async function darDeBajaPorNoComprar(ahora: Date, hoy: FechaDia): Promise<number[]> {
  const candidatos = await elegirParaBaja(db, await repo.listarActivosParaBaja(db), hoy);
  if (candidatos.length === 0) return [];

  return db.transaction(async (tx) => {
    await repo.bloquearVarios(tx, candidatos);
    const aDarDeBaja = await elegirParaBaja(tx, await repo.listarActivosParaBaja(tx, candidatos), hoy);
    if (aDarDeBaja.length === 0) return [];
    const dados = await repo.darDeBaja(tx, aDarDeBaja);
    await repo.registrarCambiosDeEstado(
      tx,
      dados.map((alumnoId) => ({ alumnoId, activo: false, registradoPor: null, registradoEn: ahora })),
    );
    return dados;
  });
}

async function elegirParaBaja(
  ej: Ejecutor,
  activos: { id: number; creadoEn: Date; reactivadoEn: Date | null }[],
  hoy: FechaDia,
): Promise<number[]> {
  const compras = await comprasDeAlumnos(ej, activos.map((alumno) => alumno.id), hoy);
  return activos
    .filter((alumno) => {
      const delAlumno = compras.get(alumno.id);
      return correspondeBajaAutomatica(
        {
          activoDesde: hoyEnEstudio(alumno.reactivadoEn ?? alumno.creadoEn, config.tzEstudio),
          ultimaCompra: delAlumno?.ultimaCompra ?? null,
          tienePackSinVencer: delAlumno?.tienePackSinVencer ?? false,
        },
        hoy,
      );
    })
    .map((alumno) => alumno.id);
}
