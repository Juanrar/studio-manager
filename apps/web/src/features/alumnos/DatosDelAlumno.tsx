import { useEffect, useId, useState, type ReactNode } from 'react';
import { edadEn, hoyEnEstudio, type FichaDeAlumno } from '@studio/shared';
import { Boton, Dialogo, Icono, claseDeBoton, salvoMientrasGuarda } from '../../components/ui/index.tsx';
import { formatearFecha } from '../../lib/formato.ts';
import { enlaceDeWhatsapp } from '../../lib/whatsapp.ts';
import { AlumnoForm } from './AlumnoForm.tsx';
import { useActualizarAlumno } from './api.ts';

function Titulo({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3 id={id} className="mb-2.5 text-[15px] font-semibold">
      {children}
    </h3>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-apagado">{etiqueta}</dt>
      <dd className="mt-0.5 break-words">{valor ?? <span className="text-apagado">Vacío</span>}</dd>
    </div>
  );
}

function BotonCopiar({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    if (!copiado) return;
    const espera = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(espera);
  }, [copiado]);
  return (
    <Boton
      variante="secundario"
      className="h-7 gap-1.5 px-2 max-md:h-10"
      onClick={() => {
        void navigator.clipboard.writeText(texto).then(() => setCopiado(true));
      }}
    >
      <Icono nombre={copiado ? 'tilde' : 'copiar'} className="size-3.5" />
      {copiado ? 'Copiado' : 'Copiar'}
    </Boton>
  );
}

function BotonWhatsapp({ telefono }: { telefono: string }) {
  const enlace = enlaceDeWhatsapp(telefono);
  if (enlace === null) {
    return (
      <Boton variante="secundario" className="h-7 gap-1.5 px-2 max-md:h-10" disabled title="Falta el código de área en el teléfono">
        <Icono nombre="whatsapp" className="size-3.5" />
        WhatsApp
      </Boton>
    );
  }
  return (
    <a href={enlace} target="_blank" rel="noopener noreferrer" className={`${claseDeBoton('secundario')} h-7 gap-1.5 px-2 max-md:h-10`}>
      <Icono nombre="whatsapp" className="size-3.5" />
      WhatsApp
    </a>
  );
}

function FilaDeContacto({ icono, etiqueta, valor, accion }: { icono: 'telefono' | 'correo'; etiqueta: string; valor: string | null; accion?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 p-3">
      <Icono nombre={icono} className="size-4 flex-none text-apagado" />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-apagado">{etiqueta}</div>
        <div className="truncate max-md:break-words max-md:whitespace-normal">{valor ?? <span className="text-apagado">Vacío</span>}</div>
      </div>
      {valor !== null && accion}
    </li>
  );
}

export function DatosDelAlumno({ datos }: { datos: FichaDeAlumno }) {
  const [editando, setEditando] = useState(false);
  const idContacto = useId();
  const idIdentidad = useId();
  const idEmergencia = useId();
  const idNotas = useId();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-4 md:grid-cols-2 md:gap-8 md:p-6">
      <div className="min-w-0">
        <section aria-labelledby={idContacto}>
          <div className="mb-2.5 flex items-center justify-between [&>h3]:mb-0">
            <Titulo id={idContacto}>Contacto</Titulo>
            <Boton variante="secundario" className="max-md:h-10" onClick={() => setEditando(true)}>
              Editar
            </Boton>
          </div>
          <ul className="flex flex-col divide-y divide-borde rounded-md border border-borde">
            <FilaDeContacto
              icono="telefono"
              etiqueta="Teléfono"
              valor={datos.telefono}
              accion={datos.telefono !== null && <BotonWhatsapp telefono={datos.telefono} />}
            />
            <FilaDeContacto
              icono="correo"
              etiqueta="Email"
              valor={datos.email}
              accion={datos.email !== null && <BotonCopiar texto={datos.email} />}
            />
          </ul>
        </section>

        <section aria-labelledby={idIdentidad} className="mt-6">
          <Titulo id={idIdentidad}>Identidad</Titulo>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <Dato etiqueta="DNI" valor={datos.dni} />
            <Dato
              etiqueta="Nacimiento"
              valor={datos.fechaNacimiento && `${formatearFecha(datos.fechaNacimiento)} · ${edadEn(datos.fechaNacimiento, hoyEnEstudio())} años`}
            />
            <Dato etiqueta="Alta" valor={formatearFecha(datos.alta)} />
          </dl>
        </section>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <section aria-labelledby={idEmergencia}>
          <Titulo id={idEmergencia}>En caso de emergencia</Titulo>
          <div className="flex items-start gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
            <Icono nombre="botiquin" className="mt-0.5 size-4 flex-none text-amber-800" />
            <p className="min-w-0 break-words">
              {datos.contactoEmergencia ?? <span className="text-apagado">No cargó un contacto de emergencia.</span>}
            </p>
          </div>
        </section>
        <section aria-labelledby={idNotas} className="flex flex-1 flex-col">
          <Titulo id={idNotas}>Notas</Titulo>
          <div className="min-h-24 flex-1 rounded-md border border-borde p-3 break-words whitespace-pre-wrap">
            {datos.notas ?? <span className="text-apagado">Sin notas.</span>}
          </div>
        </section>
      </div>

      {editando && <EditarAlumno datos={datos} alTerminar={() => setEditando(false)} />}
    </div>
  );
}

function EditarAlumno({ datos, alTerminar }: { datos: FichaDeAlumno; alTerminar: () => void }) {
  const actualizar = useActualizarAlumno(datos.id);
  return (
    <Dialogo titulo="Editar alumno" abierto alCerrar={salvoMientrasGuarda(actualizar.isPending, alTerminar)}>
      <AlumnoForm
        inicial={datos}
        alGuardar={async (cambios) => {
          await actualizar.mutateAsync(cambios);
          alTerminar();
        }}
        alCancelar={alTerminar}
      />
    </Dialogo>
  );
}
