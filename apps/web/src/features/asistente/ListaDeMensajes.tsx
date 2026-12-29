import { Icono } from '../../components/ui/index.tsx';
import type { MensajeDelChat } from './ConversacionDelAsistente.tsx';
import { DEGRADE } from './estilo.ts';
import { TarjetaDeAltaDeProfesor } from './TarjetaDeAltaDeProfesor.tsx';
import { TarjetaDePropuesta } from './TarjetaDePropuesta.tsx';

const ENTRADA = 'animate-[aparecer_var(--duracion-entrada)_var(--ease-out)]';

function AvatarDelAsistente() {
  return (
    <span className="grid size-7 flex-none place-items-center rounded-full text-white" style={DEGRADE}>
      <Icono nombre="destellos" className="size-3.5" />
    </span>
  );
}

function Pensando() {
  return (
    <div className={`flex items-center gap-3 self-start ${ENTRADA}`}>
      <AvatarDelAsistente />
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((punto) => (
          <span
            key={punto}
            className="size-1.5 animate-bounce rounded-full bg-apagado motion-reduce:animate-none"
            style={{ animationDelay: `${punto * 150}ms` }}
          />
        ))}
      </span>
      <span className="sr-only">Pensando...</span>
    </div>
  );
}

export function ListaDeMensajes({
  mensajes,
  yaEstaban,
  esperando,
  alCrearse,
}: {
  mensajes: MensajeDelChat[];
  yaEstaban: ReadonlySet<number>;
  esperando: boolean;
  alCrearse: (idDelMensaje: number, indice: number, enlace: string) => void;
}) {
  const entrada = (id: number) => (yaEstaban.has(id) ? '' : ENTRADA);

  return (
    <div
      data-mensajes
      className="flex flex-col gap-6 py-6 text-[14px] [&_[tabindex]]:scroll-mb-(--alto-del-pie) [&_a]:scroll-mb-(--alto-del-pie) [&_button]:scroll-mb-(--alto-del-pie) [&_input]:scroll-mb-(--alto-del-pie)"
    >
      {mensajes.map((mensaje) =>
        mensaje.autor === 'usuario' ? (
          <div
            key={mensaje.id}
            className={`max-w-[80%] self-end rounded-2xl rounded-br-md bg-resalte px-3.5 py-2 leading-6 wrap-anywhere whitespace-pre-wrap ${entrada(mensaje.id)}`}
          >
            {mensaje.texto}
          </div>
        ) : (
          <div key={mensaje.id} className={`grid grid-cols-[auto_minmax(0,1fr)] gap-3 self-stretch ${entrada(mensaje.id)}`}>
            <AvatarDelAsistente />
            <p className="pt-0.5 leading-6 wrap-anywhere whitespace-pre-wrap">{mensaje.texto}</p>
            {mensaje.propuestas.map(({ propuesta, creada }, indice) => (
              <div key={indice} className="col-start-2 min-w-0 max-md:col-span-2 max-md:col-start-1">
                {propuesta.tipo === 'altaDeProfesor' ? (
                  <TarjetaDeAltaDeProfesor
                    propuesta={propuesta}
                    creada={creada}
                    alCrearse={(enlace) => alCrearse(mensaje.id, indice, enlace)}
                  />
                ) : (
                  <TarjetaDePropuesta
                    propuesta={propuesta}
                    creada={creada}
                    alCrearse={(enlace) => alCrearse(mensaje.id, indice, enlace)}
                  />
                )}
              </div>
            ))}
          </div>
        ),
      )}
      {esperando && <Pensando />}
    </div>
  );
}
