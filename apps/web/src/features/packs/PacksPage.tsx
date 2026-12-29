import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  CLASES_POR_PACK_MAXIMO,
  PRECIO_MAXIMO,
  crearPackSchema,
  type CrearPackInput,
  type Pack,
} from '@studio/shared';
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
  Tabla,
  PieDeDialogo,
  Vacio,
  salvoMientrasGuarda,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearPesos } from '../../lib/formato.ts';
import { mostrarErrorDeApi } from '../../lib/formularios.ts';
import { useActualizarPack, useCrearPack, usePacks } from './api.ts';

const TEXTO_LARGO = 'en-tabla:block en-tabla:max-w-80 en-tabla:min-w-36 en-tabla:whitespace-normal en-tabla:wrap-anywhere';

export function PacksPage() {
  const [incluirInactivos, setIncluirInactivos] = useState(false);
  const packs = usePacks({ incluirInactivos });
  const actualizar = useActualizarPack();
  const [editando, setEditando] = useState<Pack | 'nuevo' | null>(null);
  const cerrarElAbierto = () => setEditando((actual) => (actual === editando ? null : actual));

  return (
    <Pagina
      titulo="Packs"
      acciones={<Boton onClick={() => setEditando('nuevo')}>Nuevo pack</Boton>}
      barra={
        <Interruptor
          etiqueta="Mostrar los que ya no se venden"
          checked={incluirInactivos}
          onChange={(e) => setIncluirInactivos(e.target.checked)}
        />
      }
    >
      {packs.isPending && <Cargando />}
      {packs.isError && <Aviso>{mensajeDeError(packs.error)}</Aviso>}
      {actualizar.isError && <Aviso>{mensajeDeError(actualizar.error)}</Aviso>}
      {packs.data?.length === 0 && <SinPacks incluirInactivos={incluirInactivos} />}
      {packs.data !== undefined && packs.data.length > 0 && (
        <Tabla enRenglones={41} columnas={['Pack', 'Clases', 'Precio', 'Estado', '']}>
          {packs.data.map((pack) => {
            const apagado = pack.activo ? '' : 'text-apagado';
            return (
              <Fila key={pack.id}>
                <Celda className={apagado}>
                  <span className={TEXTO_LARGO}>{pack.nombre}</span>
                </Celda>
                <Celda etiqueta="Clases" className={`tabular-nums ${apagado}`}>
                  {pack.cantidadClases}
                </Celda>
                <Celda className={`tabular-nums ${apagado}`}>{formatearPesos(pack.precio)}</Celda>
                <Celda>{pack.activo ? <Insignia tono="verde">Se vende</Insignia> : <Insignia>No se vende</Insignia>}</Celda>
                <CeldaDeAcciones>
                  <Boton variante="secundario" onClick={() => setEditando(pack)}>
                    Editar
                  </Boton>
                  <Boton
                    variante="secundario"
                    className="justify-center en-tabla:w-32"
                    onClick={() => actualizar.mutate({ id: pack.id, datos: { activo: !pack.activo } })}
                  >
                    {pack.activo ? 'Dejar de vender' : 'Volver a vender'}
                  </Boton>
                </CeldaDeAcciones>
              </Fila>
            );
          })}
        </Tabla>
      )}

      {editando === 'nuevo' && <NuevoPack alTerminar={cerrarElAbierto} />}
      {editando !== null && editando !== 'nuevo' && <EditarPack key={editando.id} pack={editando} alTerminar={cerrarElAbierto} />}
    </Pagina>
  );
}

function SinPacks({ incluirInactivos }: { incluirInactivos: boolean }) {
  return (
    <Vacio titulo={incluirInactivos ? 'Todavía no hay packs' : 'No hay packs a la venta'}>
      {incluirInactivos
        ? 'Creá el primero con "Nuevo pack" para poder cobrarlo.'
        : 'Creá uno con "Nuevo pack" o mostrá los que ya no se venden.'}
    </Vacio>
  );
}

function NuevoPack({ alTerminar }: { alTerminar: () => void }) {
  const crear = useCrearPack();
  return (
    <Dialogo titulo="Nuevo pack" abierto alCerrar={salvoMientrasGuarda(crear.isPending, alTerminar)}>
      <PackForm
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

function EditarPack({ pack, alTerminar }: { pack: Pack; alTerminar: () => void }) {
  const actualizar = useActualizarPack();
  return (
    <Dialogo titulo="Editar pack" abierto alCerrar={salvoMientrasGuarda(actualizar.isPending, alTerminar)}>
      <PackForm
        inicial={pack}
        alGuardar={async (datos) => {
          await actualizar.mutateAsync({ id: pack.id, datos });
          alTerminar();
        }}
        alCancelar={alTerminar}
      />
    </Dialogo>
  );
}

function PackForm({
  inicial,
  alGuardar,
  alCancelar,
}: {
  inicial: Pack | undefined;
  alGuardar: (datos: CrearPackInput) => Promise<unknown>;
  alCancelar: () => void;
}) {
  const formulario = useForm({
    resolver: zodResolver(crearPackSchema),
    defaultValues: {
      nombre: inicial?.nombre ?? '',
      cantidadClases: inicial?.cantidadClases ?? Number.NaN,
      precio: inicial?.precio ?? Number.NaN,
    },
  });
  const { errors, isSubmitting } = formulario.formState;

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
      <Campo etiqueta="Nombre" error={errors.nombre?.message}>
        {(id) => <Entrada id={id} {...formulario.register('nombre')} />}
      </Campo>
      <Campo etiqueta="Cantidad de clases" error={errors.cantidadClases?.message}>
        {(id) => (
          <Entrada
            id={id}
            type="number"
            inputMode="numeric"
            min={1}
            max={CLASES_POR_PACK_MAXIMO}
            {...formulario.register('cantidadClases', { valueAsNumber: true })}
          />
        )}
      </Campo>
      <Campo etiqueta="Precio" error={errors.precio?.message}>
        {(id) => (
          <Entrada
            id={id}
            type="number"
            inputMode="numeric"
            min={0}
            max={PRECIO_MAXIMO}
            {...formulario.register('precio', { valueAsNumber: true })}
          />
        )}
      </Campo>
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
