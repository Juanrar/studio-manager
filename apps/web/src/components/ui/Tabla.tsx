import { createContext, useContext, type ReactNode } from 'react';
import { superficie } from './index.tsx';

export type Corte = 27 | 41 | 46.5 | 56 | 58;

const CORTE_CHICO: Corte = 27;

const EnRenglones = createContext<{ accionAlLado: boolean } | null>(null);

const RENGLON = 'renglones:flex renglones:flex-wrap renglones:items-center renglones:gap-x-3 renglones:gap-y-1 renglones:px-3.5 renglones:py-3';
const RENGLON_CON_ACCION =
  'renglones:grid renglones:grid-cols-[minmax(0,1fr)_auto] renglones:items-center renglones:gap-x-3 renglones:gap-y-0.5 renglones:px-3.5 renglones:py-2 renglones:[&>td:not(:last-child)]:col-start-1 renglones:[&>td:last-child]:col-start-2 renglones:[&>td:last-child]:row-start-1 renglones:[&>td:last-child]:row-span-2 renglones:[&>td:last-child]:w-auto renglones:[&>td:last-child]:pt-0';
const LINEA_ENTRE_RENGLONES = 'renglones:border-b renglones:border-borde renglones:last:border-b-0';
const DATO_DE_RENGLON =
  'renglones:h-auto renglones:max-w-none renglones:min-w-0 renglones:border-0 renglones:p-0 renglones:whitespace-normal renglones:wrap-anywhere renglones:first:w-full renglones:first:pl-0 renglones:first:font-medium';
const SIN_DESPLAZAR =
  'en-tabla:[&_td]:whitespace-normal en-tabla:[&_th]:whitespace-normal en-tabla:max-2xl:[&_td]:px-2 en-tabla:max-2xl:[&_th]:px-2';

export function useClaseDeRenglon() {
  const renglones = useContext(EnRenglones);
  if (renglones === null) return '';
  return renglones.accionAlLado ? RENGLON_CON_ACCION : RENGLON;
}

export function Tabla({
  columnas,
  anchos,
  incrustada = false,
  enRenglones = false,
  accionAlLado = false,
  ajustada = false,
  children,
}: {
  columnas: readonly string[];
  anchos?: readonly string[];
  incrustada?: boolean;
  enRenglones?: boolean | Corte;
  accionAlLado?: boolean;
  ajustada?: boolean;
  children: ReactNode;
}) {
  const anidada = useContext(EnRenglones) !== null;
  const corte = enRenglones === false ? null : enRenglones === true ? CORTE_CHICO : enRenglones;
  const fija = corte === null ? 'min-w-4xl table-fixed' : 'renglones:block en-tabla:min-w-4xl en-tabla:table-fixed';
  const suelta = corte === null ? '' : 'renglones:block';
  const aSangre = incrustada && !anidada && corte !== null ? 'renglones:-mx-3.5' : '';
  const tabla = (
    <div className={`relative overflow-x-auto ${incrustada ? '' : superficie} ${aSangre} ${ajustada ? SIN_DESPLAZAR : ''}`}>
      <table role="table" className={`w-full border-collapse text-left ${anchos === undefined ? suelta : fija}`}>
        {anchos !== undefined && (
          <colgroup className={corte === null ? '' : 'renglones:hidden'}>
            {anchos.map((ancho, indice) => (
              <col key={indice} style={{ width: ancho }} />
            ))}
          </colgroup>
        )}
        <thead role="rowgroup" className={`${incrustada ? 'border-b border-borde-fuerte' : ''} ${corte === null ? '' : 'renglones:sr-only'}`}>
          <tr role="row">
            {columnas.map((columna) => (
              <th
                key={columna}
                role="columnheader"
                scope="col"
                className="h-9 px-3 text-xs font-medium whitespace-nowrap text-apagado first:pl-3.5"
              >
                {columna}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          role="rowgroup"
          className={`[&>tr:last-child>td]:border-b-0 [&>tr:not(.bg-acento-fondo):hover]:bg-elevado ${suelta}`}
        >
          {children}
        </tbody>
      </table>
    </div>
  );
  if (corte === null) return <EnRenglones.Provider value={null}>{tabla}</EnRenglones.Provider>;
  return (
    <EnRenglones.Provider value={{ accionAlLado }}>
      <div data-corte={corte} className="@container">
        {tabla}
      </div>
    </EnRenglones.Provider>
  );
}

export function Fila({ children, className = '' }: { children: ReactNode; className?: string }) {
  const clase = useClaseDeRenglon();
  const renglon = clase === '' ? '' : `${clase} ${LINEA_ENTRE_RENGLONES}`;
  return (
    <tr role="row" className={`${renglon} ${className}`}>
      {children}
    </tr>
  );
}

const estiloCelda = 'h-11 border-b border-borde px-3 whitespace-nowrap first:pl-3.5';

export function Celda({ children, className = '', etiqueta }: { children: ReactNode; className?: string; etiqueta?: string }) {
  const renglon = useContext(EnRenglones) !== null;
  const enRenglon = renglon ? `${DATO_DE_RENGLON} ${etiqueta === undefined ? '' : 'con-etiqueta'}` : '';
  return (
    <td role="cell" data-etiqueta={etiqueta} className={`${estiloCelda} ${enRenglon} ${className}`}>
      {children}
    </td>
  );
}

export function CeldaDeAcciones({ children }: { children: ReactNode }) {
  const renglon = useContext(EnRenglones) !== null;
  return (
    <td role="cell" className={`${estiloCelda} ${renglon ? 'renglones:h-auto renglones:w-full renglones:border-0 renglones:p-0 renglones:pt-1.5 renglones:first:pl-0' : ''}`}>
      <div
        className={`flex justify-end gap-1.5 [&>a]:h-7 [&>a]:px-2.5 [&>button]:h-7 [&>button]:px-2.5 ${renglon ? 'renglones:flex-wrap renglones:justify-start' : ''}`}
      >
        {children}
      </div>
    </td>
  );
}
