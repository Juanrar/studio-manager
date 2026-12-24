import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router';
import type { Rol, UsuarioPublico } from '@studio/shared';
import { useLogout } from '../features/auth/api.ts';
import { NOMBRES_ROL } from '../lib/formato.ts';
import { BotonIcono, Icono, enfoque, type NombreIcono } from './ui/index.tsx';

type Opcion = { ruta: string; texto: string; icono: NombreIcono; fondo: string };

const SECCIONES: { titulo: string; rol: Rol; opciones: Opcion[] }[] = [
  {
    titulo: 'Recepción',
    rol: 'recepcion',
    opciones: [
      { ruta: '/agenda', texto: 'Agenda', icono: 'agenda', fondo: 'bg-menu-agenda' },
      { ruta: '/grilla', texto: 'Grilla', icono: 'grilla', fondo: 'bg-menu-grilla' },
      { ruta: '/alumnos', texto: 'Alumnos', icono: 'alumnos', fondo: 'bg-menu-alumnos' },
      { ruta: '/asistente', texto: 'Asistente', icono: 'asistente', fondo: 'bg-menu-asistente' },
    ],
  },
  {
    titulo: 'Administración',
    rol: 'admin',
    opciones: [
      { ruta: '/packs', texto: 'Packs', icono: 'packs', fondo: 'bg-menu-packs' },
      { ruta: '/profesores', texto: 'Profesores', icono: 'profesores', fondo: 'bg-menu-profesores' },
      { ruta: '/horarios', texto: 'Horarios', icono: 'horarios', fondo: 'bg-menu-horarios' },
      { ruta: '/usuarios', texto: 'Usuarios', icono: 'usuarios', fondo: 'bg-menu-usuarios' },
      { ruta: '/liquidaciones', texto: 'Liquidaciones', icono: 'liquidaciones', fondo: 'bg-menu-liquidaciones' },
    ],
  },
];

function Marca() {
  return (
    <p className="flex items-center gap-2 px-2 py-1 font-semibold">
      <span className="grid size-5 place-items-center rounded bg-acento text-[11px] text-white">S</span>
      Studio Manager
    </p>
  );
}

function useMenuMovil() {
  const [abierto, setAbierto] = useState(false);
  const botonAbrir = useRef<HTMLButtonElement>(null);
  const botonCerrar = useRef<HTMLButtonElement>(null);

  function abrir() {
    setAbierto(true);
  }

  function cerrar() {
    setAbierto(false);
    botonAbrir.current?.focus();
  }

  useEffect(() => {
    if (!abierto) return;
    botonCerrar.current?.focus();
    function alTeclear(evento: KeyboardEvent) {
      if (evento.key === 'Escape') {
        setAbierto(false);
        botonAbrir.current?.focus();
      }
    }
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [abierto]);

  return { abierto, abrir, cerrar, botonAbrir, botonCerrar };
}

export function Layout({ usuario, children }: { usuario: UsuarioPublico; children: ReactNode }) {
  const navegar = useNavigate();
  const logout = useLogout();
  const secciones = SECCIONES.filter((seccion) => seccion.rol === 'recepcion' || usuario.rol === 'admin');
  const menu = useMenuMovil();
  const idMenu = useId();

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <header className="flex h-12 flex-none items-center gap-1 px-2 md:hidden">
        <BotonIcono
          ref={menu.botonAbrir}
          icono="menu"
          etiqueta="Abrir menú"
          aria-expanded={menu.abierto}
          aria-controls={idMenu}
          className="size-10"
          onClick={menu.abrir}
        />
        <Marca />
      </header>
      {menu.abierto && (
        <div aria-hidden="true" className="fixed inset-0 z-30 bg-black/25 md:hidden" onClick={menu.cerrar} />
      )}
      <aside
        id={idMenu}
        className={`fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col gap-1 overflow-y-auto bg-lateral px-2.5 py-3 duration-200 motion-reduce:transition-none md:visible md:static md:z-auto md:w-58 md:flex-none md:translate-x-0 md:pt-4 md:transition-none ${
          menu.abierto ? 'visible translate-x-0 shadow-2xl shadow-black/20 transition-[translate]' : 'invisible -translate-x-full transition-[translate,visibility]'
        }`}
      >
        <div className="flex items-center justify-between">
          <Marca />
          <BotonIcono
            ref={menu.botonCerrar}
            icono="cerrar"
            etiqueta="Cerrar menú"
            className="size-10 md:hidden"
            onClick={menu.cerrar}
          />
        </div>
        <nav aria-label="Menú" className="flex flex-col gap-0.5">
          {secciones.map((seccion) => (
            <div key={seccion.titulo} className="contents">
              <p className="px-2 pt-4 pb-1 text-[11px] font-semibold text-apagado">{seccion.titulo}</p>
              {seccion.opciones.map((opcion) => (
                <NavLink
                  key={opcion.ruta}
                  to={opcion.ruta}
                  onClick={menu.cerrar}
                  className={({ isActive }) =>
                    `flex h-11 flex-none items-center gap-2.5 rounded-[7px] px-2 md:h-8 ${enfoque} ${isActive ? 'bg-acento font-medium text-white' : 'hover:bg-black/5 active:bg-black/8'}`
                  }
                >
                  <span
                    aria-hidden="true"
                    className={`grid size-[21px] flex-none place-items-center rounded-md text-white ${opcion.fondo}`}
                  >
                    <Icono nombre={opcion.icono} className="size-3.5" />
                  </span>
                  {opcion.texto}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2 pt-3 pl-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{usuario.nombre}</p>
            <p className="text-xs text-apagado">{NOMBRES_ROL[usuario.rol]}</p>
          </div>
          <BotonIcono
            icono="salir"
            etiqueta="Cerrar sesión"
            onClick={() => logout.mutate(undefined, { onSuccess: () => navegar('/login', { replace: true }) })}
          />
        </div>
      </aside>
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {children}
      </main>
    </div>
  );
}
