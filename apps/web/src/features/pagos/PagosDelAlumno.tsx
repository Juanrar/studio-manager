import { useState } from 'react';
import { MEDIOS_PAGO, extenderVencimientoSchema, type MedioPago, type Pago } from '@studio/shared';
import {
  AreaDeTexto,
  Aviso,
  Boton,
  Campo,
  Cargando,
  Celda,
  CeldaDeAcciones,
  Dialogo,
  Entrada,
  Fila,
  Insignia,
  Selector,
  Tabla,
  PieDeDialogo,
  Vacio,
  salvoMientrasGuarda,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import {
  NOMBRES_MEDIO_DE_PAGO,
  formatearFecha,
  formatearInstante,
  formatearPesos,
} from '../../lib/formato.ts';
import { useSesion } from '../auth/api.ts';
import { usePacks } from '../packs/api.ts';
import { useAnularPago, useExtenderVencimiento, usePagosDeAlumno, useRegistrarPago } from './api.ts';

function EstadoDelPago({ pago }: { pago: Pago }) {
  if (pago.anulado) return <Insignia tono="rojo">Anulado</Insignia>;
  if (pago.vencido) return <Insignia>Vencido</Insignia>;
  if (pago.clasesRestantes === 0) return <Insignia tono="ambar">Sin clases</Insignia>;
  return <Insignia tono="verde">Vigente</Insignia>;
}

const COLUMNAS = ['Pack', 'Compra', 'Vence', 'Clases', 'Monto', 'Medio', 'Estado', ''];

export function RegistrarPago({ alumnoId }: { alumnoId: number }) {
  const [registrando, setRegistrando] = useState(false);
  return (
    <>
      <Boton onClick={() => setRegistrando(true)}>Registrar pago</Boton>
      {registrando && <NuevoPago alumnoId={alumnoId} alTerminar={() => setRegistrando(false)} />}
    </>
  );
}

export function PagosDelAlumno({ alumnoId }: { alumnoId: number }) {
  const pagos = usePagosDeAlumno(alumnoId);
  const [anulando, setAnulando] = useState<Pago | null>(null);
  const [cambiandoVencimiento, setCambiandoVencimiento] = useState<Pago | null>(null);
  const esAdmin = useSesion().data?.rol === 'admin';

  return (
    <>
      {pagos.isPending && <Cargando />}
      {pagos.isError && <Aviso>{mensajeDeError(pagos.error)}</Aviso>}
      {pagos.data && pagos.data.length === 0 && <Vacio incrustado titulo="Todavía no tiene pagos." />}
      {pagos.data && pagos.data.length > 0 && (
        <Tabla incrustada ajustada enRenglones={58} columnas={COLUMNAS}>
          {pagos.data.map((pago) => (
            <FilaDePago
              key={pago.id}
              pago={pago}
              alAnular={() => setAnulando(pago)}
              alCambiarVencimiento={esAdmin ? () => setCambiandoVencimiento(pago) : undefined}
            />
          ))}
        </Tabla>
      )}

      {anulando !== null && <AnulacionDePago key={anulando.id} alumnoId={alumnoId} pago={anulando} alTerminar={() => setAnulando(null)} />}
      {cambiandoVencimiento !== null && (
        <CambioDeVencimiento
          key={cambiandoVencimiento.id}
          alumnoId={alumnoId}
          pago={cambiandoVencimiento}
          alTerminar={() => setCambiandoVencimiento(null)}
        />
      )}
    </>
  );
}

function FilaDePago({
  pago,
  alAnular,
  alCambiarVencimiento,
}: {
  pago: Pago;
  alAnular: () => void;
  alCambiarVencimiento: (() => void) | undefined;
}) {
  const dato = pago.anulado ? 'tabular-nums text-apagado' : 'tabular-nums';
  const tachado = pago.anulado ? 'line-through' : '';
  return (
    <Fila>
      <Celda className={`renglones:-order-2 ${pago.anulado ? 'text-apagado' : ''} ${tachado}`}>{pago.pack.nombre}</Celda>
      <Celda etiqueta="Compra" className={dato}>
        {formatearInstante(pago.fecha)}
      </Celda>
      <Celda etiqueta="Vence" className={dato}>
        {formatearFecha(pago.venceEl)}
      </Celda>
      <Celda etiqueta="Clases" className={dato}>
        <span className="whitespace-nowrap">
          {pago.clasesRestantes} de {pago.cantidadClases}
        </span>
      </Celda>
      <Celda className={`${dato} ${tachado}`}>{formatearPesos(pago.monto)}</Celda>
      <Celda className={dato}>{NOMBRES_MEDIO_DE_PAGO[pago.medio]}</Celda>
      <Celda className="renglones:-order-1 renglones:w-full">
        <EstadoDelPago pago={pago} />
        {pago.motivoAnulacion !== null && (
          <span className="ml-2 text-xs whitespace-normal text-apagado">{pago.motivoAnulacion}</span>
        )}
      </Celda>
      <CeldaDeAcciones>
        {!pago.anulado && alCambiarVencimiento !== undefined && (
          <Boton variante="secundario" onClick={alCambiarVencimiento}>
            Cambiar vencimiento
          </Boton>
        )}
        {!pago.anulado && (
          <Boton variante="secundario" onClick={alAnular}>
            Anular
          </Boton>
        )}
      </CeldaDeAcciones>
    </Fila>
  );
}

function NuevoPago({ alumnoId, alTerminar }: { alumnoId: number; alTerminar: () => void }) {
  const packs = usePacks();
  const registrar = useRegistrarPago();
  const [packId, setPackId] = useState('');
  const [medio, setMedio] = useState<MedioPago>('efectivo');

  return (
    <Dialogo titulo="Registrar pago" abierto alCerrar={salvoMientrasGuarda(registrar.isPending, alTerminar)}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(evento) => {
          evento.preventDefault();
          registrar.mutate({ alumnoId, packId: Number(packId), medio }, { onSuccess: alTerminar });
        }}
      >
        {registrar.isError && <Aviso>{mensajeDeError(registrar.error)}</Aviso>}
        {packs.isPending && <Cargando />}
        {packs.isError && <Aviso>{mensajeDeError(packs.error)}</Aviso>}
        <Campo etiqueta="Pack">
          {(id) => (
            <Selector id={id} value={packId} onChange={(evento) => setPackId(evento.target.value)} required>
              <option value="">Elegí un pack</option>
              {packs.data?.map((pack) => (
                <option key={pack.id} value={pack.id}>
                  {`${pack.nombre} · ${formatearPesos(pack.precio)} · ${pack.cantidadClases} ${pack.cantidadClases === 1 ? 'clase' : 'clases'}`}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
        <Campo etiqueta="Medio de pago">
          {(id) => (
            <Selector id={id} value={medio} onChange={(evento) => setMedio(evento.target.value as MedioPago)}>
              {MEDIOS_PAGO.map((opcion) => (
                <option key={opcion} value={opcion}>
                  {NOMBRES_MEDIO_DE_PAGO[opcion]}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
        <PieDeDialogo>
          <Boton variante="secundario" disabled={registrar.isPending} onClick={alTerminar}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={packId === '' || registrar.isPending}>
            Registrar
          </Boton>
        </PieDeDialogo>
      </form>
    </Dialogo>
  );
}

function CambioDeVencimiento({ alumnoId, pago, alTerminar }: { alumnoId: number; pago: Pago; alTerminar: () => void }) {
  const extender = useExtenderVencimiento(alumnoId);
  const [venceEl, setVenceEl] = useState(pago.venceEl);
  const [errorDeFecha, setErrorDeFecha] = useState<string>();

  return (
    <Dialogo titulo="Cambiar vencimiento" abierto alCerrar={salvoMientrasGuarda(extender.isPending, alTerminar)}>
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          const validado = extenderVencimientoSchema.safeParse({ venceEl });
          if (!validado.success) {
            setErrorDeFecha(validado.error.issues[0]?.message);
            return;
          }
          extender.mutate({ pagoId: pago.id, venceEl: validado.data.venceEl }, { onSuccess: alTerminar });
        }}
      >
        <p className="text-tenue">
          {pago.pack.nombre} del {formatearInstante(pago.fecha)} por {formatearPesos(pago.monto)}. Hoy vence el{' '}
          {formatearFecha(pago.venceEl)}.
        </p>
        {extender.isError && <Aviso>{mensajeDeError(extender.error)}</Aviso>}
        <Campo etiqueta="Nuevo vencimiento" error={errorDeFecha}>
          {(id) => (
            <Entrada
              id={id}
              type="date"
              value={venceEl}
              onChange={(evento) => {
                setVenceEl(evento.target.value);
                setErrorDeFecha(undefined);
              }}
            />
          )}
        </Campo>
        <PieDeDialogo>
          <Boton variante="secundario" disabled={extender.isPending} onClick={alTerminar}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={venceEl === '' || venceEl === pago.venceEl || extender.isPending}>
            Guardar
          </Boton>
        </PieDeDialogo>
      </form>
    </Dialogo>
  );
}

function AnulacionDePago({ alumnoId, pago, alTerminar }: { alumnoId: number; pago: Pago; alTerminar: () => void }) {
  const anular = useAnularPago(alumnoId);
  const [motivo, setMotivo] = useState('');

  return (
    <Dialogo titulo="Anular pago" abierto alCerrar={salvoMientrasGuarda(anular.isPending, alTerminar)}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(evento) => {
          evento.preventDefault();
          anular.mutate({ pagoId: pago.id, motivo }, { onSuccess: alTerminar });
        }}
      >
        <p className="text-tenue">
          {pago.pack.nombre} del {formatearInstante(pago.fecha)} por {formatearPesos(pago.monto)}.
        </p>
        {anular.isError && <Aviso>{mensajeDeError(anular.error)}</Aviso>}
        <Campo etiqueta="Motivo">
          {(id) => <AreaDeTexto id={id} value={motivo} onChange={(evento) => setMotivo(evento.target.value)} />}
        </Campo>
        <PieDeDialogo>
          <Boton variante="secundario" disabled={anular.isPending} onClick={alTerminar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="peligro" disabled={motivo.trim() === '' || anular.isPending}>
            Anular pago
          </Boton>
        </PieDeDialogo>
      </form>
    </Dialogo>
  );
}
