import type { PropuestaDelAsistente } from '@studio/shared';
import { Link } from 'react-router';
import { Aviso, Boton, claseDeBoton, Icono, Insignia, superficie, type NombreIcono } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearFechaLarga, nombreDelDia } from '../../lib/formato.ts';
import { useCrearClaseUnica, useCrearHorario } from '../grilla/api.ts';

function Renglon({ icono, children }: { icono: NombreIcono; children: string }) {
  return (
    <li className="flex items-center gap-2.5 py-2">
      <Icono nombre={icono} className="size-4 flex-none text-apagado" />
      <span className="min-w-0 wrap-anywhere tabular-nums first-letter:uppercase">{children}</span>
    </li>
  );
}

export function TarjetaDePropuesta({
  propuesta,
  creada,
  alCrearse,
}: {
  propuesta: Exclude<PropuestaDelAsistente, { tipo: 'altaDeProfesor' }>;
  creada: { enlace: string } | undefined;
  alCrearse: (enlace: string) => void;
}) {
  const crearClaseUnica = useCrearClaseUnica();
  const crearHorario = useCrearHorario();
  const mutacion = propuesta.tipo === 'claseUnica' ? crearClaseUnica : crearHorario;
  const { datos } = propuesta;
  const enlace = propuesta.tipo === 'claseUnica' ? `/grilla?fecha=${propuesta.datos.fecha}` : '/grilla';

  async function crear() {
    try {
      if (propuesta.tipo === 'claseUnica') await crearClaseUnica.mutateAsync(propuesta.datos);
      else await crearHorario.mutateAsync(propuesta.datos);
    } catch {
      return;
    }
    alCrearse(enlace);
  }

  const cuando =
    propuesta.tipo === 'claseUnica'
      ? formatearFechaLarga(propuesta.datos.fecha)
      : `los ${nombreDelDia(propuesta.datos.diaSemana).toLowerCase()}`;

  return (
    <div
      role="group"
      aria-label="Propuesta del asistente"
      className={`${superficie} flex w-full max-w-sm flex-col gap-3 p-4 max-md:max-w-none`}
    >
      <div>
        <p className="text-xs font-medium text-tenue">{propuesta.tipo === 'claseUnica' ? 'Clase única' : 'Todas las semanas'}</p>
        <p className="text-base leading-snug font-semibold wrap-anywhere">{datos.estilo}</p>
      </div>
      <ul className="divide-y divide-borde border-y border-borde">
        <Renglon icono="calendario">{cuando}</Renglon>
        <Renglon icono="reloj">{`${datos.horaInicio} a ${datos.horaFin}`}</Renglon>
        <Renglon icono="profesores">{`${propuesta.profesor.nombre} ${propuesta.profesor.apellido}`}</Renglon>
      </ul>
      {mutacion.isError && <Aviso>{mensajeDeError(mutacion.error)}</Aviso>}
      {creada !== undefined ? (
        <div className="flex items-center gap-3">
          <Insignia tono="verde">Creada</Insignia>
          <Link to={creada.enlace} className={claseDeBoton('secundario')}>
            Ver en la grilla
          </Link>
        </div>
      ) : (
        <div>
          <Boton onClick={() => void crear()} disabled={mutacion.isPending}>
            Crear
          </Boton>
        </div>
      )}
    </div>
  );
}
