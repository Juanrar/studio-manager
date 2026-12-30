import type { Horario } from '@studio/shared';
import { Aviso, Boton, Dialogo, PieDeDialogo, salvoMientrasGuarda } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { nombreDelDia } from '../../lib/formato.ts';
import { useActualizarHorario } from './api.ts';

function losDias(diaSemana: number): string {
  const dia = nombreDelDia(diaSemana).toLowerCase();
  return dia.endsWith('s') ? `los ${dia}` : `los ${dia}s`;
}

export function BajaDeHorario({ horario, alTerminar }: { horario: Horario; alTerminar: () => void }) {
  const actualizar = useActualizarHorario();
  const { estilo, diaSemana, horaInicio, horaFin, profesor } = horario;

  return (
    <Dialogo titulo="Dar de baja la clase" abierto alCerrar={salvoMientrasGuarda(actualizar.isPending, alTerminar)}>
      <div className="flex flex-col gap-3">
        <p className="text-tenue wrap-anywhere">
          {`${estilo} de ${losDias(diaSemana)} de ${horaInicio} a ${horaFin}, con ${profesor.nombre} ${profesor.apellido}. Se borran sus clases desde hoy en adelante. Las que ya se dieron no cambian.`}
        </p>
        {actualizar.isError && <Aviso>{mensajeDeError(actualizar.error)}</Aviso>}
        <PieDeDialogo>
          <Boton variante="secundario" disabled={actualizar.isPending} onClick={alTerminar}>
            Cancelar
          </Boton>
          <Boton
            variante="peligro"
            disabled={actualizar.isPending}
            onClick={() => actualizar.mutate({ id: horario.id, datos: { activo: false } }, { onSuccess: alTerminar })}
          >
            Dar de baja
          </Boton>
        </PieDeDialogo>
      </div>
    </Dialogo>
  );
}
