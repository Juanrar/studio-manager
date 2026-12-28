export abstract class ErrorDeDominio extends Error {
  abstract readonly codigoHttp: number;
  readonly segundosDeEspera?: number;

  constructor(
    mensaje: string,
    readonly codigo?: string,
  ) {
    super(mensaje);
    this.name = new.target.name;
  }
}

export class NoEncontradoError extends ErrorDeDominio {
  override readonly codigoHttp = 404;
}

export class NoAutenticadoError extends ErrorDeDominio {
  override readonly codigoHttp = 401;
}

export class ReglaDeNegocioError extends ErrorDeDominio {
  override readonly codigoHttp = 422;
}

export class SinPermisoError extends ErrorDeDominio {
  override readonly codigoHttp = 403;
}

export class ServicioNoDisponibleError extends ErrorDeDominio {
  override readonly codigoHttp = 503;
}

export class DemasiadosIntentosError extends ErrorDeDominio {
  override readonly codigoHttp = 429;
  override readonly segundosDeEspera: number;

  constructor(segundosDeEspera: number) {
    const segundos = Math.max(1, segundosDeEspera);
    const minutos = Math.ceil(segundos / 60);
    const espera = minutos === 1 ? '1 minuto' : `${minutos} minutos`;
    super(`Demasiados intentos fallidos. Probá de nuevo en ${espera}.`, 'DEMASIADOS_INTENTOS');
    this.segundosDeEspera = segundos;
  }
}

export function esErrorDeDominio(error: unknown): error is ErrorDeDominio {
  return error instanceof ErrorDeDominio;
}
