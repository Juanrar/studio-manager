import { createContext, useContext, type ReactNode } from 'react';
import { superficie } from './index.tsx';

const EnRenglones = createContext(false);

const RENGLON = 'max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:px-3.5 max-md:py-3';
const LINEA_ENTRE_RENGLONES = 'max-md:border-b max-md:border-borde max-md:last:border-b-0';
const DATO_DE_RENGLON =
  'max-md:h-auto max-md:max-w-none max-md:min-w-0 max-md:border-0 max-md:p-0 max-md:whitespace-normal max-md:wrap-anywhere max-md:first:w-full max-md:first:pl-0 max-md:first:font-medium';

export function useClaseDeRenglon() {
  return useContext(EnRenglones) ? RENGLON : '';
}

export function Tabla({
  columnas,
  anchos,
  incrustada = false,
  enRenglones = false,
  children,
}: {
  columnas: readonly string[];
  anchos?: readonly string[];
  incrustada?: boolean;
  enRenglones?: boolean;
  children: ReactNode;
}) {
  const fija = enRenglones ? 'max-md:block md:min-w-4xl md:table-fixed' : 'min-w-4xl table-fixed';
  const suelta = enRenglones ? 'max-md:block' : '';
  return (
    <EnRenglones.Provider value={enRenglones}>
      <div className={`relative overflow-x-auto ${incrustada ? '' : superficie}`}>
        <table role="table" className={`w-full border-collapse text-left ${anchos === undefined ? suelta : fija}`}>
          {anchos !== undefined && (
            <colgroup className={enRenglones ? 'max-md:hidden' : ''}>
              {anchos.map((ancho, indice) => (
                <col key={indice} style={{ width: ancho }} />
              ))}
            </colgroup>
          )}
          <thead role="rowgroup" className={`${incrustada ? 'border-b border-borde-fuerte' : ''} ${enRenglones ? 'max-md:sr-only' : ''}`}>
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
    </EnRenglones.Provider>
  );
}

export function Fila({ children, className = '' }: { children: ReactNode; className?: string }) {
  const renglon = useContext(EnRenglones) ? `${RENGLON} ${LINEA_ENTRE_RENGLONES}` : '';
  return (
    <tr role="row" className={`${renglon} ${className}`}>
      {children}
    </tr>
  );
}

const estiloCelda = 'h-11 border-b border-borde px-3 whitespace-nowrap first:pl-3.5';

export function Celda({ children, className = '', etiqueta }: { children: ReactNode; className?: string; etiqueta?: string }) {
  const renglon = useContext(EnRenglones);
  const enRenglon = renglon ? `${DATO_DE_RENGLON} ${etiqueta === undefined ? '' : 'con-etiqueta'}` : '';
  return (
    <td role="cell" data-etiqueta={etiqueta} className={`${estiloCelda} ${enRenglon} ${className}`}>
      {children}
    </td>
  );
}

export function CeldaDeAcciones({ children }: { children: ReactNode }) {
  const renglon = useContext(EnRenglones);
  return (
    <td role="cell" className={`${estiloCelda} ${renglon ? 'max-md:h-auto max-md:w-full max-md:border-0 max-md:p-0 max-md:pt-1.5 max-md:first:pl-0' : ''}`}>
      <div
        className={`flex justify-end gap-1.5 [&>a]:h-7 [&>a]:px-2.5 [&>button]:h-7 [&>button]:px-2.5 ${renglon ? 'max-md:flex-wrap max-md:justify-start' : ''}`}
      >
        {children}
      </div>
    </td>
  );
}
