import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { esErrorDeDominio } from '../lib/errores.ts';

export function registrarManejoDeErrores(app: FastifyInstance, { sirveFrontend = false } = {}): void {
  app.setErrorHandler((error, request, reply) => {
    if (esErrorDeDominio(error)) {
      if (error.segundosDeEspera !== undefined) reply.header('retry-after', error.segundosDeEspera);
      return reply
        .status(error.codigoHttp)
        .send(error.codigo === undefined ? { error: error.message } : { error: error.message, codigo: error.codigo });
    }

    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: 'Datos inválidos',
        detalles: error.issues.map((issue) => ({
          campo: issue.path.join('.'),
          mensaje: issue.message,
        })),
      });
    }

    const codigo = (error as { statusCode?: unknown }).statusCode;
    if (typeof codigo === 'number' && codigo >= 400 && codigo < 500) {
      return reply.status(codigo).send({ error: (error as Error).message });
    }

    request.log.error(error);
    return reply.status(500).send({ error: 'Error interno del servidor' });
  });

  app.setNotFoundHandler((request, reply) => {
    if (sirveFrontend && request.method === 'GET' && !request.url.startsWith('/api/')) {
      return reply.sendFile('index.html');
    }
    return reply.status(404).send({ error: 'Ruta no encontrada' });
  });
}
