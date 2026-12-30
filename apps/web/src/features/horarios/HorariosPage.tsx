import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { crearHorarioSchema, type Horario, type CrearHorarioInput } from '@studio/shared';
import {
  Aviso,
  Boton,
  Campo,
  Cargando,
  Interruptor,
  Celda,
  CeldaDeAcciones,
  Dialogo,
  Entrada,
  Fila,
  Insignia,
  Pagina,
  Selector,
  Tabla,
  PieDeDialogo,
  Vacio,
  salvoMientrasGuarda,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { DIAS_DE_LA_SEMANA, nombreDelDia } from '../../lib/formato.ts';
import { mostrarErrorDeApi } from '../../lib/formularios.ts';
import { useProfesores } from '../profesores/api.ts';
import { useActualizarHorario, useHorarios, useCrearHorario } from './api.ts';
import { BajaDeHorario } from './BajaDeHorario.tsx';

const DATO_QUE_PARTE = 'en-tabla:py-2 en-tabla:whitespace-normal en-tabla:wrap-anywhere';

export function HorariosPage() {
  const [incluirInactivos, setIncluirInactivos] = useState(false);
  const horarios = useHorarios({ incluirInactivos });
  const actualizar = useActualizarHorario();
  const [editando, setEditando] = useState<Horario | 'nueva' | null>(null);
  const [dandoDeBaja, setDandoDeBaja] = useState<Horario | null>(null);
  const cerrarElAbierto = () => setEditando((actual) => (actual === editando ? null : actual));

  const abrirLaBaja = (horario: Horario) => {
    actualizar.reset();
    setDandoDeBaja(horario);
  };

  const porDia = Map.groupBy(horarios.data ?? [], (horario) => horario.diaSemana);

  return (
    <Pagina
      titulo="Horario de clases"
      acciones={<Boton onClick={() => setEditando('nueva')}>Nueva clase</Boton>}
      barra={
        <Interruptor
          etiqueta="Mostrar clases dadas de baja"
          checked={incluirInactivos}
          onChange={(e) => setIncluirInactivos(e.target.checked)}
        />
      }
    >
      {horarios.isPending && <Cargando />}
      {horarios.isError && <Aviso>{mensajeDeError(horarios.error)}</Aviso>}
      {actualizar.isError && <Aviso>{mensajeDeError(actualizar.error)}</Aviso>}
      {horarios.data?.length === 0 && <Vacio titulo="Todavía no hay clases en el horario." />}
      {[...porDia.entries()].map(([dia, delDia]) => (
        <div key={dia} className="mb-6">
          <h2 className="mb-2 text-base font-semibold">{nombreDelDia(dia)}</h2>
          <Tabla
            enRenglones={56}
            columnas={['Horario', 'Estilo', 'Nivel', 'Profesor titular', 'Estado', '']}
            anchos={['14%', '16%', '14%', '22%', '14%', '20%']}
          >
            {delDia.map((horario) => (
              <Fila key={horario.id}>
                <Celda className="tabular-nums">
                  {horario.horaInicio} a {horario.horaFin}
                </Celda>
                <Celda className={DATO_QUE_PARTE}>{horario.estilo}</Celda>
                <Celda etiqueta="Nivel" className={DATO_QUE_PARTE}>
                  {horario.nivel ?? '—'}
                </Celda>
                <Celda etiqueta="Profesor" className={DATO_QUE_PARTE}>
                  {horario.profesor.nombre} {horario.profesor.apellido}
                </Celda>
                <Celda>{horario.activo ? <Insignia tono="verde">Activa</Insignia> : <Insignia>Dada de baja</Insignia>}</Celda>
                <CeldaDeAcciones>
                  <Boton variante="secundario" onClick={() => setEditando(horario)}>
                    Editar
                  </Boton>
                  <Boton
                    variante="secundario"
                    onClick={() =>
                      horario.activo ? abrirLaBaja(horario) : actualizar.mutate({ id: horario.id, datos: { activo: true } })
                    }
                  >
                    {horario.activo ? 'Dar de baja' : 'Reactivar'}
                  </Boton>
                </CeldaDeAcciones>
              </Fila>
            ))}
          </Tabla>
        </div>
      ))}

      {editando === 'nueva' && <NuevoHorario alTerminar={cerrarElAbierto} />}
      {editando !== null && editando !== 'nueva' && <EditarHorario key={editando.id} horario={editando} alTerminar={cerrarElAbierto} />}
      {dandoDeBaja !== null && <BajaDeHorario key={dandoDeBaja.id} horario={dandoDeBaja} alTerminar={() => setDandoDeBaja(null)} />}
    </Pagina>
  );
}

function NuevoHorario({ alTerminar }: { alTerminar: () => void }) {
  const crear = useCrearHorario();
  return (
    <Dialogo titulo="Nueva clase" abierto alCerrar={salvoMientrasGuarda(crear.isPending, alTerminar)}>
      <HorarioForm
        inicial={undefined}
        alGuardar={async (datos) => {
          await crear.mutateAsync(datos);
          alTerminar();
        }}
        alCancelar={alTerminar}
      />
    </Dialogo>
  );
}

function EditarHorario({ horario, alTerminar }: { horario: Horario; alTerminar: () => void }) {
  const actualizar = useActualizarHorario();
  return (
    <Dialogo titulo="Editar clase" abierto alCerrar={salvoMientrasGuarda(actualizar.isPending, alTerminar)}>
      <HorarioForm
        inicial={horario}
        alGuardar={async (datos) => {
          await actualizar.mutateAsync({ id: horario.id, datos });
          alTerminar();
        }}
        alCancelar={alTerminar}
      />
    </Dialogo>
  );
}

function HorarioForm({
  inicial,
  alGuardar,
  alCancelar,
}: {
  inicial: Horario | undefined;
  alGuardar: (datos: CrearHorarioInput) => Promise<unknown>;
  alCancelar: () => void;
}) {
  const profesores = useProfesores();
  const formulario = useForm({
    resolver: zodResolver(crearHorarioSchema),
    defaultValues: {
      estilo: inicial?.estilo ?? '',
      nivel: inicial?.nivel ?? '',
      diaSemana: inicial?.diaSemana ?? 1,
      horaInicio: inicial?.horaInicio ?? '',
      horaFin: inicial?.horaFin ?? '',
      profesorId: inicial?.profesor.id ?? Number.NaN,
    },
  });
  const { errors, isSubmitting } = formulario.formState;
  const titular = inicial?.profesor;
  const titularDadoDeBaja =
    titular && profesores.data && !profesores.data.some((profesor) => profesor.id === titular.id) ? titular : undefined;

  const enviar = formulario.handleSubmit(async (datos) => {
    try {
      await alGuardar(datos);
    } catch (error) {
      mostrarErrorDeApi(error, formulario.setError);
    }
  });

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3" noValidate>
      {errors.root?.message !== undefined && <Aviso>{errors.root.message}</Aviso>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Estilo" error={errors.estilo?.message}>
          {(id) => <Entrada id={id} {...formulario.register('estilo')} />}
        </Campo>
        <Campo etiqueta="Nivel" error={errors.nivel?.message}>
          {(id) => <Entrada id={id} placeholder="Inicial, Intermedio…" {...formulario.register('nivel')} />}
        </Campo>
        <Campo etiqueta="Día" error={errors.diaSemana?.message}>
          {(id) => (
            <Selector id={id} {...formulario.register('diaSemana', { valueAsNumber: true })}>
              {DIAS_DE_LA_SEMANA.map((nombre, indice) => (
                <option key={nombre} value={indice + 1}>
                  {nombre}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
        <Campo etiqueta="Profesor titular" error={errors.profesorId?.message}>
          {(id) =>
            profesores.isPending ? (
              <Selector id={id} disabled>
                <option>Cargando profesores…</option>
              </Selector>
            ) : (
              <Selector id={id} {...formulario.register('profesorId', { valueAsNumber: true })}>
                <option value="NaN">Elegí un profesor</option>
                {titularDadoDeBaja && (
                  <option value={titularDadoDeBaja.id}>
                    {titularDadoDeBaja.nombre} {titularDadoDeBaja.apellido} (dado de baja)
                  </option>
                )}
                {profesores.data?.map((profesor) => (
                  <option key={profesor.id} value={profesor.id}>
                    {profesor.nombre} {profesor.apellido}
                  </option>
                ))}
              </Selector>
            )
          }
        </Campo>
        <Campo etiqueta="Empieza" error={errors.horaInicio?.message}>
          {(id) => <Entrada id={id} type="time" {...formulario.register('horaInicio')} />}
        </Campo>
        <Campo etiqueta="Termina" error={errors.horaFin?.message}>
          {(id) => <Entrada id={id} type="time" {...formulario.register('horaFin')} />}
        </Campo>
      </div>
      <PieDeDialogo>
        <Boton variante="secundario" disabled={isSubmitting} onClick={alCancelar}>
          Cancelar
        </Boton>
        <Boton type="submit" disabled={isSubmitting}>
          Guardar
        </Boton>
      </PieDeDialogo>
    </form>
  );
}
