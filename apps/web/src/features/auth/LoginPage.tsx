import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router';
import { loginSchema } from '@studio/shared';
import { Aviso, Boton, Campo, Entrada, superficie } from '../../components/ui/index.tsx';
import { mensajeDeError } from '../../lib/api.ts';
import { useTelefono } from '../../lib/useMedia.ts';
import { useLogin, useSesion } from './api.ts';

export function LoginPage() {
  const navegar = useNavigate();
  const sesion = useSesion();
  const login = useLogin();
  const telefono = useTelefono();
  const formulario = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const { setFocus } = formulario;
  const atenderElError = useCallback(
    (aviso: HTMLDivElement | null) => {
      if (aviso === null) return;
      if (telefono) aviso.focus();
      else setFocus('password', { shouldSelect: true });
      aviso.scrollIntoView?.({ block: 'nearest' });
    },
    [telefono, setFocus],
  );

  if (sesion.data) return <Navigate to="/agenda" replace />;

  const enviar = formulario.handleSubmit((datos) =>
    login.mutate(datos, { onSuccess: () => navegar('/agenda', { replace: true }) }),
  );
  const errores = formulario.formState.errors;

  return (
    <main className="flex min-h-dvh flex-col items-center px-4 pt-[18vh] pb-4 max-md:pt-4">
      <form onSubmit={enviar} className={`${superficie} flex w-full max-w-sm flex-col gap-4 p-6 max-md:gap-3 max-md:p-5`} noValidate>
        <p className="flex items-center gap-2 font-semibold">
          <span className="grid size-5 place-items-center rounded bg-acento text-[11px] text-white">S</span>
          Studio Manager
        </p>
        <h1 className="text-[22px] leading-tight font-bold tracking-[-0.018em] max-md:text-xl">Iniciar sesión</h1>
        <Campo etiqueta="Email" error={errores.email?.message}>
          {(id) => (
            <Entrada id={id} type="email" autoComplete="username" autoFocus={!telefono} {...formulario.register('email')} />
          )}
        </Campo>
        <Campo etiqueta="Contraseña" error={errores.password?.message}>
          {(id) => (
            <Entrada id={id} type="password" autoComplete="current-password" {...formulario.register('password')} />
          )}
        </Campo>
        <Boton type="submit" className="justify-center" disabled={login.isPending}>
          {login.isPending ? 'Entrando…' : 'Entrar'}
        </Boton>
        {login.isError && (
          <div ref={atenderElError} tabIndex={-1} className="outline-none">
            <Aviso>{mensajeDeError(login.error)}</Aviso>
          </div>
        )}
      </form>
    </main>
  );
}
