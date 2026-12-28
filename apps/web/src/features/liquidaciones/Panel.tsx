import type { ReactNode } from 'react';
import { superficie } from '../../components/ui/index.tsx';

export const TABLA_SIN_DESPLAZAR =
  'max-md:-mx-3.5 md:[&_td]:whitespace-normal md:[&_th]:whitespace-normal md:max-2xl:[&_td]:px-2 md:max-2xl:[&_th]:px-2';

export function Panel({
  id,
  titulo,
  incrustado = false,
  children,
}: {
  id: string;
  titulo: string;
  incrustado?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={incrustado ? 'border-t border-borde pt-4' : `${superficie} p-4`}>
      <h2 id={id} className="mb-3 text-base font-semibold">
        {titulo}
      </h2>
      {children}
    </section>
  );
}
