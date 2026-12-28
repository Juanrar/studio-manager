import type { KeyboardEvent, Ref } from 'react';
import { LARGO_MAXIMO_DEL_MENSAJE } from '@studio/shared';
import { enfoque, Icono } from '../../components/ui/index.tsx';
import { ACENTO_OSCURO } from './estilo.ts';

export function CajaDeMensaje({
  grande,
  campo,
  valor,
  alCambiar,
  alEnviar,
  esperando,
}: {
  grande: boolean;
  campo: Ref<HTMLTextAreaElement>;
  valor: string;
  alCambiar: (texto: string) => void;
  alEnviar: () => void;
  esperando: boolean;
}) {
  function alTeclear(evento: KeyboardEvent<HTMLTextAreaElement>) {
    if (evento.key === 'Enter' && !evento.shiftKey && !evento.nativeEvent.isComposing) {
      evento.preventDefault();
      alEnviar();
    }
  }

  return (
    <div
      className={`rounded-xl p-px transition-shadow duration-700 motion-reduce:transition-none ${grande ? 'shadow-[0_0_48px_-14px_color-mix(in_oklab,var(--color-acento)_35%,transparent)] focus-within:shadow-[0_0_56px_-10px_color-mix(in_oklab,var(--color-acento)_45%,transparent)]' : 'focus-within:shadow-[0_0_0_1px_var(--color-acento)]'}`}
      style={{
        background: `linear-gradient(135deg, var(--color-acento), var(--color-borde-fuerte) 45%, var(--color-borde-fuerte) 70%, ${ACENTO_OSCURO})`,
      }}
    >
      <div className="rounded-[11px] bg-panel">
        <textarea
          ref={campo}
          aria-label="Mensaje para el asistente"
          maxLength={LARGO_MAXIMO_DEL_MENSAJE}
          value={valor}
          onChange={(evento) => alCambiar(evento.target.value)}
          onKeyDown={alTeclear}
          placeholder={grande ? 'Preguntá por clases, profesores u horarios...' : 'Escribí un mensaje...'}
          className={`field-sizing-content block max-h-[min(12rem,30dvh)] w-full resize-none bg-transparent px-4 pt-3.5 text-[14px] leading-6 max-md:text-base text-texto placeholder:text-apagado focus:outline-none ${grande ? 'min-h-21' : 'min-h-9'}`}
        />
        <div className="flex items-center gap-2 px-3 pt-1 pb-3">
          <span className="inline-flex min-h-7 min-w-0 items-center gap-1.5 rounded-[14px] border border-borde-fuerte px-2.5 py-1 text-xs text-apagado">
            <Icono nombre="escudo" className="size-3.5 flex-none" />
            Lo procesa Google. No escribas datos de alumnos.
          </span>
          <button
            type="button"
            aria-label="Enviar"
            title="Enviar"
            onClick={alEnviar}
            disabled={esperando || valor.trim() === ''}
            className={`se-aprieta ml-auto grid size-8 flex-none place-items-center rounded-lg bg-acento text-white max-md:size-10 ${enfoque} hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-35`}
          >
            <Icono nombre="flechaArriba" />
          </button>
        </div>
      </div>
    </div>
  );
}
