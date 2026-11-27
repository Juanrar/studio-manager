import { and, count, eq } from 'drizzle-orm';
import { sql as cliente, db } from '../db/client.ts';
import { horario, profesor } from '../db/schema.ts';
import { hoyEnEstudio, type FechaDia } from '../lib/fechas.ts';
import { crearAlumno } from '../modules/alumnos/alumnos.service.ts';
import { crearHorario } from '../modules/horarios/horarios.service.ts';
import { crearProfesor } from '../modules/profesores/profesores.service.ts';

const PROFESORES = [
  { nombre: 'Lucía', apellido: 'Fernández', porcentajeBp: 5000, aliasCbu: 'lucia.fernandez.mp' },
  { nombre: 'Martín', apellido: 'Sosa', porcentajeBp: 6000, aliasCbu: 'martin.sosa.mp' },
  { nombre: 'Carla', apellido: 'Méndez', porcentajeBp: 5000 },
  { nombre: 'Diego', apellido: 'Romero', porcentajeBp: 5500 },
];

const HORARIOS = [
  { profesor: 0, estilo: 'Hip-Hop', nivel: 'Inicial', diaSemana: 1, horaInicio: '18:00', horaFin: '19:30' },
  { profesor: 0, estilo: 'Hip-Hop', nivel: 'Intermedio', diaSemana: 3, horaInicio: '19:30', horaFin: '21:00' },
  { profesor: 1, estilo: 'Salsa', nivel: 'Inicial', diaSemana: 2, horaInicio: '20:00', horaFin: '21:30' },
  { profesor: 1, estilo: 'Bachata', diaSemana: 4, horaInicio: '20:00', horaFin: '21:30' },
  { profesor: 2, estilo: 'Contemporáneo', diaSemana: 1, horaInicio: '19:30', horaFin: '21:00' },
  { profesor: 2, estilo: 'Clásico', nivel: 'Inicial', diaSemana: 3, horaInicio: '17:00', horaFin: '18:30' },
  { profesor: 2, estilo: 'Clásico', nivel: 'Avanzado', diaSemana: 5, horaInicio: '18:00', horaFin: '19:30' },
  { profesor: 3, estilo: 'Reggaetón', diaSemana: 2, horaInicio: '18:30', horaFin: '19:30' },
  { profesor: 3, estilo: 'Jazz', diaSemana: 4, horaInicio: '18:00', horaFin: '19:30' },
  { profesor: 3, estilo: 'Heels', diaSemana: 6, horaInicio: '11:00', horaFin: '12:30' },
];

const NOMBRES = ['Martina', 'Sofía', 'Valentina', 'Camila', 'Julieta', 'Agustina', 'Lucas', 'Joaquín', 'Tomás', 'Mateo', 'Florencia', 'Micaela', 'Paula', 'Nicolás', 'Abril', 'Catalina', 'Bianca', 'Lautaro', 'Renata', 'Emilia'];
const APELLIDOS = ['García', 'López', 'Pérez', 'Díaz', 'Gómez', 'Rodríguez', 'Martínez', 'Álvarez', 'Torres', 'Ruiz', 'Benítez', 'Acosta', 'Medina', 'Herrera', 'Suárez'];
const CANTIDAD_DE_ALUMNOS = 40;

const ESTILOS_DE_RELLENO = ['Hip-Hop', 'Salsa', 'Bachata', 'Contemporáneo', 'Clásico', 'Reggaetón', 'Jazz', 'Heels', 'Tango', 'Folklore', 'Stretching', 'Dancehall'];
const NIVELES_DE_RELLENO = ['Inicial', 'Intermedio', 'Avanzado', undefined];
const PRIMERA_HORA = 8;
const ULTIMA_HORA = 23;

const aHora = (hora: number) => `${String(hora).padStart(2, '0')}:00`;

async function cargarProfesoresYAlumnos(hoy: FechaDia) {
  const primero = PROFESORES[0]!;
  const [existentes] = await db
    .select({ total: count() })
    .from(profesor)
    .where(and(eq(profesor.nombre, primero.nombre), eq(profesor.apellido, primero.apellido)));

  if ((existentes?.total ?? 0) > 0) {
    console.log(`Ya está ${primero.nombre} ${primero.apellido}: profesores y alumnos de ejemplo ya cargados.`);
    return;
  }

  const profesorIds: number[] = [];
  for (const datos of PROFESORES) profesorIds.push((await crearProfesor(datos, hoy)).id);

  for (const { profesor: indice, ...datos } of HORARIOS) {
    await crearHorario({ ...datos, profesorId: profesorIds[indice]! }, hoy);
  }

  const ahora = new Date();
  for (let i = 0; i < CANTIDAD_DE_ALUMNOS; i++) {
    const nombre = NOMBRES[i % NOMBRES.length]!;
    const apellido = APELLIDOS[(i * 7) % APELLIDOS.length]!;
    await crearAlumno({ nombre, apellido, telefono: `11 5555-${String(1000 + i)}` }, ahora);
  }

  console.log(`Cargados: ${profesorIds.length} profesores, ${HORARIOS.length} horarios y ${CANTIDAD_DE_ALUMNOS} alumnos.`);
}

async function llenarLaGrilla(hoy: FechaDia) {
  const profesores = await db.select({ id: profesor.id }).from(profesor).where(eq(profesor.activo, true));
  const activos = await db
    .select({ diaSemana: horario.diaSemana, horaInicio: horario.horaInicio, horaFin: horario.horaFin })
    .from(horario)
    .where(eq(horario.activo, true));

  const ocupada = (dia: number, inicio: string, fin: string) =>
    activos.some((h) => h.diaSemana === dia && h.horaInicio.slice(0, 5) < fin && h.horaFin.slice(0, 5) > inicio);

  let creados = 0;
  for (let dia = 1; dia <= 7; dia++) {
    for (let hora = PRIMERA_HORA; hora < ULTIMA_HORA; hora++) {
      const horaInicio = aHora(hora);
      const horaFin = aHora(hora + 1);
      if (ocupada(dia, horaInicio, horaFin)) continue;
      const n = dia * 31 + hora;
      const nivel = NIVELES_DE_RELLENO[n % NIVELES_DE_RELLENO.length];
      await crearHorario(
        {
          estilo: ESTILOS_DE_RELLENO[n % ESTILOS_DE_RELLENO.length]!,
          ...(nivel === undefined ? {} : { nivel }),
          diaSemana: dia,
          horaInicio,
          horaFin,
          profesorId: profesores[n % profesores.length]!.id,
        },
        hoy,
      );
      creados++;
    }
  }

  console.log(`Grilla: ${creados} horarios nuevos de una hora en las franjas libres de ${aHora(PRIMERA_HORA)} a ${aHora(ULTIMA_HORA)}.`);
}

const hoy = hoyEnEstudio();
await cargarProfesoresYAlumnos(hoy);
await llenarLaGrilla(hoy);
await cliente.end();
