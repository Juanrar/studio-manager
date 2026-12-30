import { useState, type FormEvent, type ReactNode } from 'react';
import { crearHorarioSchema, type Horario } from '@studio/shared';
import { Boton, BotonIcono, Entrada, Insignia, SelectorDeHora } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { normalizarHora } from '../../lib/hora.ts';
import { useActualizarHorario, useCrearHorario } from '../horarios/api.ts';
import { BajaDeHorario } from '../horarios/BajaDeHorario.tsx';

const FILA = 'min-h-11 gap-x-3 rounded-md border py-1 md:px-2';
const COLUMNA_HORARIO = '@3xl:w-60 @3xl:flex-none';
const COLUMNA_ESTILO = 'min-w-0 @3xl:w-44 @3xl:flex-none';
const COLUMNA_NIVEL = 'min-w-0 @3xl:w-36 @3xl:flex-none';
const ACCIONES = 'flex flex-none items-center gap-1.5 @3xl:ml-auto';

const aMinutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

function duracion(inicio: string, fin: string): string {
  const minutos = aMinutos(fin) - aMinutos(inicio);
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return [horas > 0 ? `${horas} h` : '', resto > 0 ? `${resto} min` : ''].filter((parte) => parte !== '').join(' ');
}

function ErrorDeLaFila({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="pt-1 wrap-anywhere text-red-700 md:px-2">
      {children}
    </p>
  );
}

export function FilaDeLectura({ horario, alEditar }: { horario: Horario; alEditar: () => void }) {
  const actualizar = useActualizarHorario();
  const [dandoDeBaja, setDandoDeBaja] = useState(false);

  return (
    <li>
      <div
        className={`group ${FILA} grid grid-cols-[minmax(0,1fr)_auto] items-center border-transparent hover:bg-elevado @3xl:flex`}
      >
        <div className="flex min-w-0 flex-col gap-0.5 @3xl:contents">
          <span className={`${COLUMNA_HORARIO} flex flex-wrap items-center gap-x-2 tabular-nums`}>
            <span className="whitespace-nowrap">
              {horario.horaInicio} – {horario.horaFin}
            </span>
            <span className="whitespace-nowrap text-apagado">{duracion(horario.horaInicio, horario.horaFin)}</span>
          </span>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 @3xl:contents">
            <span className={`${COLUMNA_ESTILO} font-medium wrap-anywhere`}>{horario.estilo}</span>
            <span className={`${COLUMNA_NIVEL} ${horario.nivel === null ? 'hidden @3xl:block' : ''}`}>
              {horario.nivel === null ? <span className="text-apagado">—</span> : <Insignia tono="violeta">{horario.nivel}</Insignia>}
            </span>
            {!horario.activo && <Insignia>Dada de baja</Insignia>}
          </div>
        </div>
        <div
          className={`${ACCIONES} opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100 pointer-coarse:opacity-100`}
        >
          <BotonIcono icono="lapiz" etiqueta="Editar la clase" onClick={alEditar} />
          {horario.activo ? (
            <BotonIcono icono="tacho" etiqueta="Dar de baja la clase" onClick={() => setDandoDeBaja(true)} />
          ) : (
            <Boton variante="secundario" onClick={() => actualizar.mutate({ id: horario.id, datos: { activo: true } })}>
              Reactivar
            </Boton>
          )}
        </div>
      </div>
      {actualizar.isError && <ErrorDeLaFila>{mensajeDeError(actualizar.error)}</ErrorDeLaFila>}
      {dandoDeBaja && <BajaDeHorario key={horario.id} horario={horario} alTerminar={() => setDandoDeBaja(false)} />}
    </li>
  );
}

export function FilaEnEdicion({
  horario,
  diaSemana,
  profesorId,
  alTerminar,
}: {
  horario?: Horario | undefined;
  diaSemana: number;
  profesorId: number;
  alTerminar: () => void;
}) {
  const crear = useCrearHorario();
  const actualizar = useActualizarHorario();
  const [horaInicio, setHoraInicio] = useState(horario?.horaInicio ?? '18:00');
  const [horaFin, setHoraFin] = useState(horario?.horaFin ?? '19:30');
  const [estilo, setEstilo] = useState(horario?.estilo ?? '');
  const [nivel, setNivel] = useState(horario?.nivel ?? '');
  const [error, setError] = useState<string | null>(null);

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    const inicio = normalizarHora(horaInicio);
    const fin = normalizarHora(horaFin);
    if (inicio === null || fin === null) {
      setError(null);
      return;
    }
    const validada = crearHorarioSchema.safeParse({ estilo, nivel, diaSemana, horaInicio: inicio, horaFin: fin, profesorId });
    if (!validada.success) {
      setError(validada.error.issues[0]?.message ?? 'Revisá los datos de la clase');
      return;
    }
    setError(null);
    const datos = validada.data;
    try {
      if (horario === undefined) {
        await crear.mutateAsync(datos);
      } else {
        await actualizar.mutateAsync({
          id: horario.id,
          datos: { horaInicio: datos.horaInicio, horaFin: datos.horaFin, estilo: datos.estilo, nivel: datos.nivel },
        });
      }
      alTerminar();
    } catch (errorDeApi) {
      setError(mensajeDeError(errorDeApi));
    }
  }

  return (
    <li>
      <form
        onSubmit={guardar}
        noValidate
        className={`${FILA} flex flex-col gap-y-2 border-acento/40 bg-elevado px-2 py-2 @3xl:flex-row @3xl:items-start @3xl:py-1`}
      >
        <span className={`${COLUMNA_HORARIO} flex items-start gap-1.5`}>
          <SelectorDeHora etiqueta="Empieza" valor={horaInicio} alCambiar={setHoraInicio} />
          <span className="py-1.5 text-apagado">–</span>
          <SelectorDeHora etiqueta="Termina" valor={horaFin} alCambiar={setHoraFin} />
        </span>
        <span className={COLUMNA_ESTILO}>
          <Entrada
            aria-label="Estilo"
            placeholder="Estilo"
            autoFocus
            value={estilo}
            onChange={(evento) => setEstilo(evento.target.value)}
          />
        </span>
        <span className={COLUMNA_NIVEL}>
          <Entrada aria-label="Nivel" placeholder="Nivel" value={nivel} onChange={(evento) => setNivel(evento.target.value)} />
        </span>
        <div className={`${ACCIONES} justify-end`}>
          <Boton variante="secundario" onClick={alTerminar}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={crear.isPending || actualizar.isPending}>
            Guardar
          </Boton>
        </div>
      </form>
      {error !== null && <ErrorDeLaFila>{error}</ErrorDeLaFila>}
    </li>
  );
}
