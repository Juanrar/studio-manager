import { describe, expect, it } from 'vitest';
import {
  DemasiadosIntentosError,
  esErrorDeDominio,
  NoEncontradoError,
  ReglaDeNegocioError,
  ServicioNoDisponibleError,
  SinPermisoError,
} from '../errores.ts';

describe('errores de dominio', () => {
  it('NoEncontradoError usa el código 404 y conserva el mensaje', () => {
    const error = new NoEncontradoError('No existe el alumno 7');

    expect(error.codigoHttp).toBe(404);
    expect(error.message).toBe('No existe el alumno 7');
    expect(error.name).toBe('NoEncontradoError');
    expect(error).toBeInstanceOf(Error);
  });

  it('ReglaDeNegocioError usa el código 422', () => {
    expect(new ReglaDeNegocioError('El pack está vencido').codigoHttp).toBe(422);
  });

  it('SinPermisoError usa el código 403', () => {
    expect(new SinPermisoError('Necesitás rol admin').codigoHttp).toBe(403);
  });

  it('ServicioNoDisponibleError usa el código 503 y conserva el código', () => {
    const error = new ServicioNoDisponibleError('El asistente está saturado', 'MODELO_SATURADO');

    expect(error.codigoHttp).toBe(503);
    expect(error.codigo).toBe('MODELO_SATURADO');
    expect(error.message).toBe('El asistente está saturado');
    expect(error.name).toBe('ServicioNoDisponibleError');
  });

  it('DemasiadosIntentosError usa el código 429 y dice en cuántos minutos, redondeando hacia arriba', () => {
    const error = new DemasiadosIntentosError(61);

    expect(error.codigoHttp).toBe(429);
    expect(error.codigo).toBe('DEMASIADOS_INTENTOS');
    expect(error.segundosDeEspera).toBe(61);
    expect(error.message).toBe('Demasiados intentos fallidos. Probá de nuevo en 2 minutos.');
    expect(error.name).toBe('DemasiadosIntentosError');
  });

  it('DemasiadosIntentosError nunca pide esperar menos de 1 segundo ni de 1 minuto', () => {
    const error = new DemasiadosIntentosError(-30);

    expect(error.segundosDeEspera).toBe(1);
    expect(error.message).toBe('Demasiados intentos fallidos. Probá de nuevo en 1 minuto.');
  });

  it('esErrorDeDominio distingue los errores propios de los demás', () => {
    expect(esErrorDeDominio(new ReglaDeNegocioError('x'))).toBe(true);
    expect(esErrorDeDominio(new Error('cualquier cosa'))).toBe(false);
    expect(esErrorDeDominio('no soy un error')).toBe(false);
  });
});
