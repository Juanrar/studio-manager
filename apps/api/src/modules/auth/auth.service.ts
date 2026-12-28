import { randomBytes } from 'node:crypto';
import type { UsuarioPublico } from '@studio/shared';
import { db, type Ejecutor } from '../../db/client.ts';
import { hashearContrasena, verificarContrasena } from '../../lib/contrasenas.ts';
import { NoAutenticadoError } from '../../lib/errores.ts';
import type { ContadorDeIntentos } from './intentos-de-login.ts';
import * as repo from './sesiones.repository.ts';

export { crearContadorDeIntentos, type ContadorDeIntentos } from './intentos-de-login.ts';

const DURACION_SESION_MS = 7 * 24 * 60 * 60 * 1000;
const MENSAJE_CREDENCIALES = 'Email o contraseña incorrectos';

let hashDeRelleno: Promise<string> | undefined;

export type SesionIniciada = { sesionId: string; usuario: UsuarioPublico; expiraEn: Date };

export async function iniciarSesion(
  email: string,
  password: string,
  ahora: Date,
  intentos: ContadorDeIntentos,
): Promise<SesionIniciada> {
  const encontrado = await repo.buscarUsuarioParaLogin(db, email);
  const intento = intentos.anotar(email, { existeElUsuario: encontrado !== null, ahora });

  try {
    const sesion = await abrirSesion(encontrado, password, ahora);
    intentos.borrar(email);
    return sesion;
  } catch (error) {
    if (!(error instanceof NoAutenticadoError)) intento.descontar();
    throw error;
  }
}

async function abrirSesion(
  encontrado: Awaited<ReturnType<typeof repo.buscarUsuarioParaLogin>>,
  password: string,
  ahora: Date,
): Promise<SesionIniciada> {
  hashDeRelleno ??= hashearContrasena('relleno-para-igualar-tiempos');
  const hash = encontrado?.passwordHash ?? (await hashDeRelleno);
  const contrasenaValida = await verificarContrasena(password, hash);

  if (encontrado === null || !contrasenaValida) {
    throw new NoAutenticadoError(MENSAJE_CREDENCIALES);
  }

  const sesionId = randomBytes(32).toString('base64url');
  const expiraEn = new Date(ahora.getTime() + DURACION_SESION_MS);

  return db.transaction(async (tx) => {
    const actual = await repo.bloquearUsuarioParaLogin(tx, encontrado.usuario.id);
    if (actual === null || actual.passwordHash !== encontrado.passwordHash || !actual.usuario.activo) {
      throw new NoAutenticadoError(MENSAJE_CREDENCIALES);
    }
    await repo.crear(tx, { id: sesionId, usuarioId: actual.usuario.id, expiraEn });
    return { sesionId, usuario: actual.usuario, expiraEn };
  });
}

export function olvidarIntentosDeLogin(intentos: ContadorDeIntentos, email: string): void {
  intentos.borrar(email);
}

export async function cerrarSesion(sesionId: string): Promise<void> {
  await repo.borrar(db, sesionId);
}

export async function usuarioDeSesion(sesionId: string, ahora: Date): Promise<UsuarioPublico | null> {
  return repo.buscarUsuarioDeSesion(db, sesionId, ahora);
}

export async function cerrarSesionesDeUsuario(ej: Ejecutor, usuarioId: number): Promise<void> {
  await repo.borrarDeUsuario(ej, usuarioId);
}
