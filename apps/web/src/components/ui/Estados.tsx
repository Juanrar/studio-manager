import { useEffect, useState, type ReactNode } from 'react';
import { superficie } from './index.tsx';

const DEMORA_DE_CARGANDO_MS = 300;

export function Cargando() {
  const [tarda, setTarda] = useState(false);

  useEffect(() => {
    const espera = setTimeout(() => setTarda(true), DEMORA_DE_CARGANDO_MS);
    return () => clearTimeout(espera);
  }, []);

  return <p className="min-h-5 text-apagado">{tarda && 'Cargando…'}</p>;
}

export function Vacio({
  titulo,
  accion,
  incrustado = false,
  children,
}: {
  titulo: string;
  accion?: ReactNode;
  incrustado?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`flex flex-col items-center gap-1 px-4 py-12 text-center ${incrustado ? '' : superficie}`}>
      <p className="font-semibold">{titulo}</p>
      {children !== undefined && <p className="max-w-sm text-tenue">{children}</p>}
      {accion !== undefined && <div className="mt-3">{accion}</div>}
    </div>
  );
}
