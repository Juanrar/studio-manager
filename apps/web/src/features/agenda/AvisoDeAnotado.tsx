import { useEffect, useEffectEvent, useState } from 'react';
import { Icono } from '../../components/ui/index.tsx';

export type Anotado = { numero: number; alumno: string; sinCobrar: boolean };

const VISIBLE_MS = 4000;
const VISIBLE_TRAS_EL_MOUSE_MS = 1500;
const SALIDA_MS = 300;

const TONOS = {
  cobrado: 'border-green-500/40 bg-green-100 text-green-800',
  sinCobrar: 'border-amber-500/40 bg-amber-100 text-amber-800',
};

export function AvisoDeAnotado({ anotado, alTerminar }: { anotado: Anotado; alTerminar: () => void }) {
  const [espera, setEspera] = useState(VISIBLE_MS);
  const [mouseEncima, setMouseEncima] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const terminar = useEffectEvent(alTerminar);

  useEffect(() => {
    if (mouseEncima) return;
    const paraSalir = setTimeout(() => setSaliendo(true), espera);
    const paraTerminar = setTimeout(() => terminar(), espera + SALIDA_MS);
    return () => {
      clearTimeout(paraSalir);
      clearTimeout(paraTerminar);
    };
  }, [mouseEncima, espera]);

  const entrarConElMouse = () => {
    if (!saliendo) setMouseEncima(true);
  };

  const salirConElMouse = () => {
    if (!mouseEncima) return;
    setEspera(VISIBLE_TRAS_EL_MOUSE_MS);
    setMouseEncima(false);
  };

  return (
    <span
      role="status"
      title={anotado.sinCobrar ? 'Ya tenía clases para esa fecha' : undefined}
      onMouseEnter={entrarConElMouse}
      onMouseLeave={salirConElMouse}
      className={`absolute top-full right-0 z-10 mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border py-1 pr-3 pl-2 font-medium shadow-superficie pointer-coarse:pointer-events-none ${
        anotado.sinCobrar ? TONOS.sinCobrar : TONOS.cobrado
      } ${saliendo ? 'aviso-anotado-saliendo' : 'aviso-anotado-entrando'}`}
    >
      <Icono nombre="tilde" className="size-3.5" />
      <span className="truncate">
        <span className="sr-only">Se anotó a </span>
        {anotado.alumno}
        {anotado.sinCobrar && ', no se cobró'}
      </span>
    </span>
  );
}
