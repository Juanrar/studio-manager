import { useState } from 'react';
import { MEDIOS_PAGO, type MedioPago, type Pago } from '@studio/shared';
import {
  AreaDeTexto,
  Aviso,
  Boton,
  Campo,
  Cargando,
  Celda,
  CeldaDeAcciones,
  Dialogo,
  Insignia,
  Selector,
  Tabla,
  salvoMientrasGuarda,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import {
  NOMBRES_MEDIO_DE_PAGO,
  formatearFecha,
  formatearInstante,
  formatearPesos,
} from '../../lib/formato.ts';
import { usePacks } from '../packs/api.ts';
import { useAnularPago, usePagosDeAlumno, useRegistrarPago } from './api.ts';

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

  return (
    <>
      {pagos.isPending && <Cargando />}
      {pagos.isError && <Aviso>{mensajeDeError(pagos.error)}</Aviso>}
      {pagos.data && pagos.data.length === 0 && <p className="text-apagado">Todavía no tiene pagos.</p>}
      {pagos.data && pagos.data.length > 0 && (
        <Tabla incrustada columnas={COLUMNAS}>
          {pagos.data.map((pago) => (
            <tr key={pago.id}>
              <Celda>{pago.pack.nombre}</Celda>
              <Celda>{formatearInstante(pago.fecha)}</Celda>
              <Celda>{formatearFecha(pago.venceEl)}</Celda>
              <Celda>
                {pago.clasesRestantes} de {pago.cantidadClases}
              </Celda>
              <Celda>{formatearPesos(pago.monto)}</Celda>
              <Celda>{NOMBRES_MEDIO_DE_PAGO[pago.medio]}</Celda>
              <Celda>
                <EstadoDelPago pago={pago} />
                {pago.motivoAnulacion !== null && (
                  <span className="ml-2 text-xs whitespace-normal text-apagado">{pago.motivoAnulacion}</span>
                )}
              </Celda>
              <CeldaDeAcciones>
                {!pago.anulado && (
                  <Boton variante="secundario" onClick={() => setAnulando(pago)}>
                    Anular
                  </Boton>
                )}
              </CeldaDeAcciones>
            </tr>
          ))}
        </Tabla>
      )}

      {anulando !== null && <AnulacionDePago key={anulando.id} alumnoId={alumnoId} pago={anulando} alTerminar={() => setAnulando(null)} />}
    </>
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
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" disabled={registrar.isPending} onClick={alTerminar}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={packId === '' || registrar.isPending}>
            Registrar
          </Boton>
        </div>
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
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" disabled={anular.isPending} onClick={alTerminar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="peligro" disabled={motivo.trim() === '' || anular.isPending}>
            Anular pago
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
