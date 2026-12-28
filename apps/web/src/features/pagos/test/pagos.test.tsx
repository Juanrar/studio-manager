import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Pago } from '@studio/shared';
import { unaFichaDeAlumno, unAlumnoEnListado, unListadoDeAlumnos, unPack, unPago, unResumenDeAlumno } from '../../../../test/datos.ts';
import { RECEPCION, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

function fichaDeMartina(pagos: Pago[] = []) {
  conSesion(RECEPCION);
  servidor.use(
    http.get('/api/alumnos', () =>
      HttpResponse.json(unListadoDeAlumnos([unAlumnoEnListado({ id: 10, nombre: 'Martina', apellido: 'García' })])),
    ),
    http.get('/api/alumnos/10', () => HttpResponse.json(unaFichaDeAlumno({ id: 10, nombre: 'Martina', apellido: 'García' }))),
    http.get('/api/alumnos/10/resumen', () => HttpResponse.json(unResumenDeAlumno())),
    http.get('/api/pagos', () => HttpResponse.json({ items: pagos })),
    http.get('/api/packs', () => HttpResponse.json({ items: [unPack({ id: 3, nombre: 'Pack x8', cantidadClases: 8, precio: 9600 })] })),
  );
  return renderizarEn('/alumnos/10');
}

const laFicha = () => screen.findByRole('dialog', { name: 'Ficha de Martina García' });

async function registrarUnPago(usuario: ReturnType<typeof renderizarEn>['usuario'], ficha: HTMLElement) {
  await usuario.click(within(ficha).getByRole('button', { name: 'Registrar pago' }));
  const dialogo = screen.getByRole('dialog', { name: 'Registrar pago' });
  await usuario.selectOptions(await within(dialogo).findByLabelText('Pack'), await within(dialogo).findByRole('option', { name: 'Pack x8 · $9.600 · 8 clases' }));
  await usuario.click(within(dialogo).getByRole('button', { name: 'Registrar' }));
  return dialogo;
}

describe('pagos del alumno', () => {
  it('mientras registra un pago, el diálogo no se cierra con Escape, el fondo ni "Cancelar", y la ficha tampoco', async () => {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const cuerpos: unknown[] = [];
    servidor.use(
      http.post('/api/pagos', async ({ request }) => {
        cuerpos.push(await request.json());
        await respuesta;
        return HttpResponse.json(unPago({ id: 104 }), { status: 201 });
      }),
    );
    const { usuario } = fichaDeMartina();
    const ficha = await laFicha();

    const dialogo = await registrarUnPago(usuario, ficha);

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.keyboard('{Escape}');
    await usuario.click(dialogo.parentElement!);
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('dialog', { name: 'Registrar pago' })).toBe(dialogo);
    expect(screen.getByRole('dialog', { name: 'Ficha de Martina García' })).toBe(ficha);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Registrar pago' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Ficha de Martina García' })).toBe(ficha);
    expect(cuerpos).toEqual([{ alumnoId: 10, packId: 3, medio: 'efectivo' }]);
  });

  it('si registrar el pago falla, el diálogo se puede cerrar y al reabrirlo no muestra el error', async () => {
    servidor.use(http.post('/api/pagos', () => HttpResponse.json({ error: 'El alumno no existe' }, { status: 404 })));
    const { usuario } = fichaDeMartina();
    const ficha = await laFicha();
    const dialogo = await registrarUnPago(usuario, ficha);

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(/^El alumno no existe$/);
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog', { name: 'Registrar pago' })).toBeNull();

    await usuario.click(within(ficha).getByRole('button', { name: 'Registrar pago' }));

    expect(within(screen.getByRole('dialog', { name: 'Registrar pago' })).queryByRole('alert')).toBeNull();
  });

  it('mientras anula un pago, el diálogo no se cierra con Escape, el fondo ni "Cancelar", y la ficha tampoco', async () => {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const cuerpos: unknown[] = [];
    servidor.use(
      http.post('/api/pagos/101/anular', async ({ request }) => {
        cuerpos.push(await request.json());
        await respuesta;
        return HttpResponse.json(unPago({ id: 101, anulado: true }));
      }),
    );
    const { usuario } = fichaDeMartina([unPago({ id: 101, pack: { id: 3, nombre: 'Pack x8' } })]);
    const ficha = await laFicha();
    await usuario.click(within(ficha).getByRole('tab', { name: 'Pagos' }));
    const fila = await within(ficha).findByRole('row', { name: /Pack x8/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Anular' }));
    const dialogo = screen.getByRole('dialog', { name: 'Anular pago' });
    await usuario.type(within(dialogo).getByLabelText('Motivo'), 'Se cargó dos veces');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Anular pago' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.keyboard('{Escape}');
    await usuario.click(dialogo.parentElement!);
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('dialog', { name: 'Anular pago' })).toBe(dialogo);
    expect(screen.getByRole('dialog', { name: 'Ficha de Martina García' })).toBe(ficha);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Anular pago' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Ficha de Martina García' })).toBe(ficha);
    expect(cuerpos).toEqual([{ motivo: 'Se cargó dos veces' }]);
  });
});
