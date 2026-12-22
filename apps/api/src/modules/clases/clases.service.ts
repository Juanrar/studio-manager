import type { ActualizarClaseInput, Clase, ClasesDelRango, CrearClaseUnicaInput, Rol } from '@studio/shared';
import { db, type Ejecutor } from '../../db/client.ts';
import { NoEncontradoError, ReglaDeNegocioError, SinPermisoError } from '../../lib/errores.ts';
import { finDelHorizonte, lunesDe, sumarDias, yaEmpezo, type FechaDia, type MomentoDelEstudio } from '../../lib/fechas.ts';
import { sinIndefinidos } from '../../lib/objetos.ts';
import { esViolacionCheck } from '../../lib/postgres.ts';
import { verificarMesAbierto } from '../liquidaciones/liquidaciones.service.ts';
import { bloquearProfesorCompartido, porcentajeVigente, verificarProfesorActivo } from '../profesores/profesores.service.ts';
import * as repo from './clases.repository.ts';

export async function listarClases(desde: FechaDia, hasta: FechaDia, hoy: FechaDia): Promise<ClasesDelRango> {
  const items = await repo.listarRango(db, desde, hasta, lunesDe(hoy));
  return { desde, hasta, finDelHorizonte: finDelHorizonte(hoy), items };
}

export async function obtenerClase(id: number, hoy: FechaDia): Promise<Clase> {
  const encontrada = await repo.buscarPorId(db, id, lunesDe(hoy));
  if (encontrada === null) throw new NoEncontradoError(`No existe la clase ${id}`);
  return encontrada;
}

export async function actualizarClase(id: number, datos: ActualizarClaseInput, hoy: FechaDia, rol: Rol): Promise<void> {
  await db.transaction(async (tx) => {
    const actual = await bloquearClase(tx, id);
    const profesorId = datos.profesorId ?? actual.profesorId;
    const cambiaElProfesor = profesorId !== actual.profesorId;
    if (cambiaElProfesor && actual.horarioId === null && rol !== 'admin') {
      throw new SinPermisoError('Una clase única no tiene suplencia: solo un administrador le cambia el profesor');
    }
    const fecha = datos.fecha ?? actual.fecha;
    const seMueve = [datos.fecha, datos.horaInicio, datos.horaFin, datos.estilo, datos.nivel].some((v) => v !== undefined);

    if (seMueve) {
      if (actual.fecha < hoy) {
        throw new ReglaDeNegocioError(`La clase del ${actual.fecha} ya pasó: se corrige desde la clase, no se mueve`);
      }
      const domingo = sumarDias(actual.semana, 6);
      if (fecha < actual.semana || fecha > domingo) {
        throw new ReglaDeNegocioError(`Una clase se mueve dentro de su semana: del ${actual.semana} al ${domingo}`);
      }
      if (fecha < hoy) throw new ReglaDeNegocioError('No se puede mover una clase a un día que ya pasó');
    }

    if (datos.estado === 'cancelada' && (await repo.contarAsistencias(tx, id)) > 0) {
      throw new ReglaDeNegocioError('La clase tiene asistencias registradas. Borralas antes de cancelarla');
    }

    if (cambiaElProfesor) {
      await verificarMesAbierto(tx, actual.profesorId, actual.fecha);
      await verificarMesAbierto(tx, profesorId, actual.fecha);
      if (profesorId !== actual.profesorTitularId) await verificarProfesorActivo(tx, profesorId);
    }
    if (cambiaElProfesor || fecha !== actual.fecha) {
      const porcentajeBp = await porcentajeVigente(tx, profesorId, fecha);
      await verificarPacksDeLosAnotados(tx, [{ clase: actual, fecha }]);
      await repo.actualizarPorcentajeDeAsistencias(tx, id, porcentajeBp);
    }

    try {
      await repo.actualizar(tx, id, sinIndefinidos(datos));
    } catch (error) {
      if (esViolacionCheck(error, 'clase_horas_validas')) {
        throw new ReglaDeNegocioError('La hora de fin tiene que ser posterior a la de inicio');
      }
      throw error;
    }
  });
}

type ClaseQueSeMueve = { clase: { id: number; fecha: FechaDia }; fecha: FechaDia };

async function verificarPacksDeLosAnotados(ej: Ejecutor, movidas: ClaseQueSeMueve[]): Promise<void> {
  const haciaAdelante = movidas.filter(({ clase, fecha }) => fecha > clase.fecha);
  if (haciaAdelante.length === 0) return;
  const vencimientos = await repo.bloquearVencimientosDeAnotados(
    ej,
    haciaAdelante.map(({ clase }) => clase.id),
  );
  for (const { clase, fecha } of haciaAdelante) {
    if (vencimientos.some((anotado) => anotado.claseId === clase.id && anotado.venceEl < fecha)) {
      throw new ReglaDeNegocioError(
        `La clase del ${clase.fecha} tiene alumnos anotados con un pack que vence antes del ${fecha}`,
      );
    }
  }
}

export async function crearClaseUnica(datos: CrearClaseUnicaInput, hoy: FechaDia): Promise<Clase> {
  if (datos.fecha < hoy) throw new ReglaDeNegocioError('No se puede crear una clase en un día que ya pasó');
  await verificarProfesorActivo(db, datos.profesorId);
  const id = await repo.insertar(db, { ...datos, nivel: datos.nivel ?? null, horarioId: null, semana: lunesDe(datos.fecha) });
  return obtenerClase(id, hoy);
}

export async function borrarClaseUnica(id: number, hoy: FechaDia): Promise<void> {
  await db.transaction(async (tx) => {
    const actual = await bloquearClase(tx, id);
    if (actual.horarioId !== null) throw new ReglaDeNegocioError('Una clase de un horario no se borra: se cancela');
    if (actual.fecha < hoy) throw new ReglaDeNegocioError(`La clase del ${actual.fecha} ya pasó: no se borra`);
    if ((await repo.contarAsistencias(tx, id)) > 0) {
      throw new ReglaDeNegocioError('La clase tiene asistencias registradas. Borralas antes de quitarla');
    }
    await repo.borrar(tx, id);
  });
}

export async function bloquearClase(ej: Ejecutor, id: number): Promise<repo.ClaseBloqueada> {
  const encontrada = await repo.bloquear(ej, id);
  if (encontrada === null) throw new NoEncontradoError(`No existe la clase ${id}`);
  return encontrada;
}

export async function crearClasesQueFaltan(
  ej: Ejecutor,
  horarios: repo.HorarioDeLaClase[],
  semanas: FechaDia[],
): Promise<number> {
  const filas = horarios.flatMap((horario) =>
    semanas.map((lunes) => ({
      horarioId: horario.id,
      semana: lunes,
      fecha: sumarDias(lunes, horario.diaSemana - 1),
      ...repo.copiadasDe(horario),
    })),
  );
  return repo.insertarLasQueFaltan(ej, filas);
}

export async function seguirAlHorario(
  ej: Ejecutor,
  horario: { id: number; profesorId: number },
  inicio: FechaDia,
  ahora: MomentoDelEstudio,
  cambiarElHorario: () => Promise<{ diaSemana: number; horaInicio: string; profesorId: number }>,
): Promise<void> {
  const noEmpezaron = (await repo.delHorarioDesde(ej, horario.id, inicio))
    .filter((clase) => !yaEmpezo(clase, ahora))
    .map((clase) => clase.id);
  const clases = (await repo.bloquearSinCambiosPropiosDesde(ej, horario.id, inicio)).filter((clase) => !yaEmpezo(clase, ahora));
  const nuevo = await cambiarElHorario();
  if (nuevo.profesorId !== horario.profesorId) await repo.cambiarTitular(ej, noEmpezaron, nuevo.profesorId);

  const movidas: (ClaseQueSeMueve & { porcentajeBp: number })[] = [];
  for (const clase of clases) {
    const fecha = sumarDias(clase.semana, nuevo.diaSemana - 1);
    if (yaEmpezo({ fecha, horaInicio: nuevo.horaInicio }, ahora)) continue;
    await repo.copiarDelHorario(ej, clase.id, fecha);
    if (nuevo.profesorId !== clase.profesorId || fecha !== clase.fecha) {
      await bloquearProfesorCompartido(ej, clase.profesorId);
      movidas.push({ clase, fecha, porcentajeBp: await porcentajeVigente(ej, nuevo.profesorId, fecha) });
    }
  }
  await verificarPacksDeLosAnotados(ej, movidas);
  for (const { clase, porcentajeBp } of movidas) {
    await repo.actualizarPorcentajeDeAsistencias(ej, clase.id, porcentajeBp);
  }
}

export async function quitarClasesDesde(
  ej: Ejecutor,
  horario: { id: number; estilo: string },
  desde: FechaDia,
  ahora: MomentoDelEstudio,
): Promise<void> {
  const ids = (await repo.bloquearDelHorarioDesde(ej, horario.id, desde))
    .filter((clase) => !yaEmpezo(clase, ahora))
    .map((clase) => clase.id);
  const conAnotados = await repo.primeraConAsistencias(ej, ids);
  if (conAnotados !== null) {
    throw new ReglaDeNegocioError(
      `El horario de ${horario.estilo} tiene alumnos anotados el ${conAnotados}. Quitalos antes de darlo de baja`,
    );
  }
  await repo.borrarVarias(ej, ids);
}

export async function adoptarClaseUnica(ej: Ejecutor, claseId: number, horarioId: number, semana: FechaDia): Promise<void> {
  const unica = await repo.bloquear(ej, claseId);
  if (unica === null) throw new NoEncontradoError(`No existe la clase ${claseId}`);
  if (unica.horarioId !== null) throw new ReglaDeNegocioError('La clase ya es de un horario');
  if (unica.semana !== semana) {
    throw new ReglaDeNegocioError('La clase única tiene que estar en la semana desde la que rige el horario');
  }
  await repo.asignarHorario(ej, unica.id, horarioId);
}
