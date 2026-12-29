import { useState } from 'react';
import { Link } from 'react-router';
import { crearProfesorSchema, hoyEnEstudio, type AltaDeProfesorInput } from '@studio/shared';
import { Avatar, Aviso, Boton, Campo, Entrada, Insignia, claseDeBoton, enfoque, superficie } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearPorcentaje, nombreDelDia } from '../../lib/formato.ts';
import { VistaDeSemana } from '../grilla/VistaDeSemana.tsx';
import { useDarDeAltaProfesor } from './api.ts';
import { clasesDeLaPropuesta, fechasDeLaSemana, rangoDeHoras } from './grillaDeLaPropuesta.ts';

const CAMPOS_PERSONALES = [
  { campo: 'dni', etiqueta: 'DNI', teclado: 'numeric' },
  { campo: 'telefono', etiqueta: 'Teléfono', teclado: 'tel' },
  { campo: 'email', etiqueta: 'Email', teclado: 'email' },
  { campo: 'aliasCbu', etiqueta: 'Alias o CBU', teclado: 'text' },
] as const;

const personalesSchema = crearProfesorSchema.pick({ dni: true, email: true, telefono: true, aliasCbu: true });

type Personales = Record<(typeof CAMPOS_PERSONALES)[number]['campo'], string>;

export function TarjetaDeAltaDeProfesor({
  propuesta,
  creada,
  alCrearse,
}: {
  propuesta: { tipo: 'altaDeProfesor'; datos: AltaDeProfesorInput };
  creada: { enlace: string } | undefined;
  alCrearse: (enlace: string) => void;
}) {
  const { datos } = propuesta;
  const { nombre, apellido, porcentajeBp } = datos.profesor;
  const darDeAlta = useDarDeAltaProfesor();
  const [personales, setPersonales] = useState<Personales>({ dni: '', telefono: '', email: '', aliasCbu: '' });
  const [errores, setErrores] = useState<Partial<Personales>>({});
  const hoy = hoyEnEstudio();
  const clases = clasesDeLaPropuesta(datos, hoy);

  async function crear() {
    const validacion = personalesSchema.safeParse(personales);
    if (!validacion.success) {
      const campos = validacion.error.flatten().fieldErrors;
      setErrores({
        ...(campos.dni?.[0] === undefined ? {} : { dni: campos.dni[0] }),
        ...(campos.telefono?.[0] === undefined ? {} : { telefono: campos.telefono[0] }),
        ...(campos.email?.[0] === undefined ? {} : { email: campos.email[0] }),
        ...(campos.aliasCbu?.[0] === undefined ? {} : { aliasCbu: campos.aliasCbu[0] }),
      });
      return;
    }
    setErrores({});
    try {
      const profesor = await darDeAlta.mutateAsync({ ...datos, profesor: { ...datos.profesor, ...personales } });
      alCrearse(`/profesores/${profesor.id}`);
    } catch {
    }
  }

  return (
    <div
      role="group"
      aria-label="Propuesta del asistente"
      className={`${superficie} flex w-full flex-col gap-3 p-4`}
    >
      <div className="flex items-center gap-2.5">
        <Avatar nombre={nombre} mediano />
        <h3 className="min-w-0 text-base leading-snug font-semibold wrap-anywhere">{`${nombre} ${apellido}`}</h3>
        <p className="text-tenue tabular-nums">{formatearPorcentaje(porcentajeBp)}</p>
      </div>
      <ul aria-label="Clases" className="divide-y divide-borde border-y border-borde">
        {datos.horarios.map((horario, indice) => (
          <li key={indice} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
            <span className="min-w-0 font-medium wrap-anywhere">
              {horario.nivel === undefined || horario.nivel === null ? horario.estilo : `${horario.estilo} ${horario.nivel}`}
            </span>
            <span className="text-tenue tabular-nums">{`${nombreDelDia(horario.diaSemana)}, ${horario.horaInicio} a ${horario.horaFin}`}</span>
          </li>
        ))}
      </ul>
      <div role="group" aria-label="Semana con las clases" tabIndex={0} className={`overflow-x-auto ${enfoque}`}>
        <div className="min-w-[34rem]">
          <VistaDeSemana fechas={fechasDeLaSemana(hoy)} clases={clases} hoy={hoy} incrustada={rangoDeHoras(clases)} />
        </div>
      </div>
      {creada === undefined && (
        <>
          <div className="grid gap-2 md:grid-cols-2">
            {CAMPOS_PERSONALES.map(({ campo, etiqueta, teclado }) => (
              <Campo key={campo} etiqueta={etiqueta} error={errores[campo]}>
                {(id) => (
                  <Entrada
                    id={id}
                    inputMode={teclado}
                    value={personales[campo]}
                    onChange={(evento) => setPersonales({ ...personales, [campo]: evento.target.value })}
                  />
                )}
              </Campo>
            ))}
          </div>
          <p className="text-tenue">Estos datos no pasan por el asistente.</p>
        </>
      )}
      {darDeAlta.isError && <Aviso>{mensajeDeError(darDeAlta.error)}</Aviso>}
      {creada !== undefined ? (
        <div className="flex items-center gap-3">
          <Insignia tono="verde">Creado</Insignia>
          <Link to={creada.enlace} className={claseDeBoton('secundario')}>
            Ver ficha
          </Link>
        </div>
      ) : (
        <div>
          <Boton onClick={() => void crear()} disabled={darDeAlta.isPending}>
            Crear profesor
          </Boton>
        </div>
      )}
    </div>
  );
}
