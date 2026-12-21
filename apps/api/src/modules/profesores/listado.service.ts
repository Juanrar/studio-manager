import type { ProfesorEnListado, ProfesorParaRecepcion, Rol } from '@studio/shared';
import type { FechaDia } from '../../lib/fechas.ts';
import { listarHorarios } from '../horarios/horarios.service.ts';
import { listarProfesores, paraRecepcion } from './profesores.service.ts';

export async function listarProfesoresConClases(
  incluirInactivos: boolean,
  hoy: FechaDia,
  rol: Rol,
): Promise<ProfesorEnListado[] | ProfesorParaRecepcion[]> {
  const profesores = await listarProfesores(incluirInactivos, hoy);
  if (rol !== 'admin') return profesores.map(paraRecepcion);

  const horarios = await listarHorarios({ incluirInactivos: false });
  const porProfesor = Map.groupBy(horarios, (horario) => horario.profesor.id);

  return profesores.map((profesor) => {
    const suyas = porProfesor.get(profesor.id) ?? [];
    return {
      ...profesor,
      clasesPorSemana: suyas.length,
      diasConClase: [...new Set(suyas.map((horario) => horario.diaSemana))].sort((a, b) => a - b),
    };
  });
}
