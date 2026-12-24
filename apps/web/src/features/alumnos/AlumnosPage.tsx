import { useState } from 'react';
import { Outlet, useMatch } from 'react-router';
import type { AlumnoEnListado } from '@studio/shared';
import {
  Aviso,
  Avatar,
  Boton,
  Buscador,
  Cargando,
  Celda,
  Copiable,
  Dialogo,
  EnlaceDeFila,
  FilaConEnlace,
  Interruptor,
  PaginaDeListado,
  Tabla,
  salvoMientrasGuarda,
  superficie,
} from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { formatearFechaCorta } from '../../lib/formato.ts';
import { useDemorado } from '../../lib/useDemorado.ts';
import { AlumnoForm } from './AlumnoForm.tsx';
import { useAlumnos, useCrearAlumno } from './api.ts';
import { ClasesRestantes, EstadoDelAlumno } from './EstadoDelPack.tsx';

const COLUMNAS = ['Alumno', 'Estado', 'Pack', 'Clases restantes', 'Vence', 'Teléfono', 'DNI', 'Última clase'];

export function AlumnosPage() {
  const [texto, setTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const [incluirInactivos, setIncluirInactivos] = useState(false);
  const [creando, setCreando] = useState(false);
  const q = useDemorado(texto.trim());

  const alumnos = useAlumnos({ q, pagina, incluirInactivos });
  const idAbierto = useMatch('/alumnos/:id')?.params.id;

  const totalPaginas = alumnos.data ? Math.max(1, Math.ceil(alumnos.data.total / alumnos.data.porPagina)) : 1;

  return (
    <>
      <PaginaDeListado
        titulo="Alumnos"
        interruptor={
          <Interruptor
            etiqueta="Mostrar dados de baja"
            checked={incluirInactivos}
            onChange={(evento) => {
              setIncluirInactivos(evento.target.checked);
              setPagina(1);
            }}
          />
        }
        buscador={
          <Buscador
            etiqueta="Buscar alumno"
            placeholder="Buscar por nombre, apellido o DNI"
            value={texto}
            onChange={(evento) => {
              setTexto(evento.target.value);
              setPagina(1);
            }}
          />
        }
        acciones={
          <Boton className="max-md:h-10" onClick={() => setCreando(true)}>
            Nuevo alumno
          </Boton>
        }
      >
        {alumnos.isPending && <Cargando />}
        {alumnos.isError && <Aviso>{mensajeDeError(alumnos.error)}</Aviso>}
        {alumnos.data && (
          <>
            {alumnos.data.items.length === 0 ? (
              <p className={`px-4 py-12 text-center text-tenue ${superficie}`}>No hay alumnos que coincidan con la búsqueda.</p>
            ) : (
              <Tabla columnas={COLUMNAS}>
                {alumnos.data.items.map((alumno) => (
                  <FilaDeAlumno
                    key={alumno.id}
                    alumno={alumno}
                    hoy={alumnos.data.hoy}
                    abierto={String(alumno.id) === idAbierto}
                  />
                ))}
              </Tabla>
            )}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 px-1 text-tenue">
              <span>
                {alumnos.data.total} alumnos · {alumnos.data.vigentes} con el pack vigente
              </span>
              <div className="flex items-center gap-2">
                <Boton variante="secundario" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>
                  Anterior
                </Boton>
                <span>
                  Página {pagina} de {totalPaginas}
                </span>
                <Boton variante="secundario" disabled={pagina >= totalPaginas} onClick={() => setPagina(pagina + 1)}>
                  Siguiente
                </Boton>
              </div>
            </div>
          </>
        )}

        {creando && <NuevoAlumno alTerminar={() => setCreando(false)} />}
      </PaginaDeListado>
      <Outlet />
    </>
  );
}

function NuevoAlumno({ alTerminar }: { alTerminar: () => void }) {
  const crear = useCrearAlumno();
  return (
    <Dialogo titulo="Nuevo alumno" abierto alCerrar={salvoMientrasGuarda(crear.isPending, alTerminar)}>
      <AlumnoForm
        alGuardar={async (datos) => {
          await crear.mutateAsync(datos);
          alTerminar();
        }}
        alCancelar={alTerminar}
      />
    </Dialogo>
  );
}

function FilaDeAlumno({ alumno, hoy, abierto }: { alumno: AlumnoEnListado; hoy: string; abierto: boolean }) {
  const { pagoActual: pago } = alumno;

  return (
    <FilaConEnlace elegida={abierto}>
      <Celda className="w-[24%] max-w-0 min-w-47">
        <span className="flex items-center gap-2.5">
          <Avatar nombre={alumno.nombre} mediano />
          <EnlaceDeFila a={`/alumnos/${alumno.id}`} texto={`${alumno.apellido}, ${alumno.nombre}`} />
        </span>
      </Celda>
      <Celda>
        <EstadoDelAlumno activo={alumno.activo} estadoPack={alumno.estadoPack} />
      </Celda>
      <Celda>{pago?.pack ?? '—'}</Celda>
      <Celda>{pago === null ? '—' : <ClasesRestantes pago={pago} />}</Celda>
      <Celda>{pago === null ? '—' : formatearFechaCorta(pago.venceEl, hoy)}</Celda>
      <Celda>
        <Copiable texto={alumno.telefono} />
      </Celda>
      <Celda>
        <Copiable texto={alumno.dni} />
      </Celda>
      <Celda>{alumno.ultimaClase === null ? '—' : formatearFechaCorta(alumno.ultimaClase, hoy)}</Celda>
    </FilaConEnlace>
  );
}
