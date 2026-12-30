import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Pago } from '@studio/shared';
import { crearClienteQuery } from '../../../lib/query.ts';
import { useAnularPago, useComprasDeHoy, useRegistrarPago } from '../api.ts';
import { unaFichaDeAlumno, unAlumnoEnListado, unListadoDeAlumnos, unPack, unPago, unResumenDeAlumno } from '../../../../test/datos.ts';
import { ADMIN, RECEPCION, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

function fichaDeMartina(pagos: Pago[] = [], sesion = RECEPCION) {
  conSesion(sesion);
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

async function losPagosDe(ficha: HTMLElement, usuario: ReturnType<typeof renderizarEn>['usuario']) {
  await usuario.click(within(ficha).getByRole('tab', { name: 'Pagos' }));
  await within(ficha).findByRole('row', { name: /Pack x8/ });
}

const botonDeVencimiento = (ficha: HTMLElement, fila: RegExp) =>
  within(within(ficha).getByRole('row', { name: fila })).getByRole('button', { name: 'Cambiar vencimiento' });

const botonesDe = (ficha: HTMLElement, fila: RegExp) =>
  within(within(ficha).getByRole('row', { name: fila }))
    .queryAllByRole('button')
    .map((boton) => boton.textContent);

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
    await usuario.click(dialogo.parentElement!);
    expect(screen.queryByRole('dialog', { name: 'Registrar pago' })).toBeNull();
    const otro = await registrarUnPago(usuario, ficha);
    expect(await within(otro).findByRole('alert')).toHaveTextContent(/^El alumno no existe$/);
    await usuario.click(within(otro).getByRole('button', { name: 'Cancelar' }));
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

  it('si se anula otro pago con una anulación en curso, arranca vacío y la respuesta de la primera no lo cierra', async () => {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const pagos = [
      unPago({ id: 101, pack: { id: 3, nombre: 'Pack x8' } }),
      unPago({ id: 102, pack: { id: 4, nombre: 'Pack x4' } }),
    ];
    servidor.use(
      http.post('/api/pagos/101/anular', async () => {
        await respuesta;
        pagos[0] = unPago({ id: 101, pack: { id: 3, nombre: 'Pack x8' }, anulado: true });
        return HttpResponse.json(pagos[0]);
      }),
    );
    const { usuario } = fichaDeMartina(pagos);
    const ficha = await laFicha();
    await usuario.click(within(ficha).getByRole('tab', { name: 'Pagos' }));
    const anularDe = (nombre: RegExp) => within(within(ficha).getByRole('row', { name: nombre })).getByRole('button', { name: 'Anular' });
    await within(ficha).findByRole('row', { name: /Pack x8/ });
    await usuario.click(anularDe(/Pack x8/));
    await usuario.type(screen.getByLabelText('Motivo'), 'Se cargó dos veces');
    await usuario.click(within(screen.getByRole('dialog', { name: 'Anular pago' })).getByRole('button', { name: 'Anular pago' }));

    await usuario.click(anularDe(/Pack x4/));
    const dialogo = screen.getByRole('dialog', { name: 'Anular pago' });
    expect(within(dialogo).getByLabelText('Motivo')).toHaveValue('');

    responder();

    await within(ficha).findByText('Anulado');
    expect(screen.getByRole('dialog', { name: 'Anular pago' })).toBe(dialogo);
  });

  it('en el teléfono, cada renglón etiqueta compra, vencimiento y clases', async () => {
    const { usuario } = fichaDeMartina([unPago()]);
    const ficha = await laFicha();
    await usuario.click(within(ficha).getByRole('tab', { name: 'Pagos' }));

    const fila = await within(ficha).findByRole('row', { name: /Pack x8/ });

    expect(within(fila).getAllByRole('cell').map((celda) => celda.dataset.etiqueta ?? null)).toEqual([
      null,
      'Compra',
      'Vence',
      'Clases',
      null,
      null,
      null,
      null,
    ]);
  });

  it('un pago anulado tacha el pack y el monto, y uno vigente no', async () => {
    const { usuario } = fichaDeMartina([
      unPago({ id: 100, monto: 9600 }),
      unPago({ id: 101, monto: 5200, pack: { id: 2, nombre: 'Pack x4' }, anulado: true, motivoAnulacion: 'Se cargó dos veces' }),
    ]);
    const ficha = await laFicha();
    await usuario.click(within(ficha).getByRole('tab', { name: 'Pagos' }));

    const anulado = await within(ficha).findByRole('row', { name: /Pack x4/ });
    const vigente = within(ficha).getByRole('row', { name: /Pack x8/ });

    expect(within(anulado).getByRole('cell', { name: 'Pack x4' })).toHaveClass('line-through');
    expect(within(anulado).getByRole('cell', { name: '$5.200' })).toHaveClass('line-through');
    expect(within(vigente).getByRole('cell', { name: 'Pack x8' })).not.toHaveClass('line-through');
    expect(within(vigente).getByRole('cell', { name: '$9.600' })).not.toHaveClass('line-through');
  });

  it('mientras registra un pago, Tab y Shift+Tab no llegan a la cruz de la ficha', async () => {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    servidor.use(
      http.post('/api/pagos', async () => {
        await respuesta;
        return HttpResponse.json(unPago({ id: 104 }), { status: 201 });
      }),
    );
    const { usuario } = fichaDeMartina();
    const ficha = await laFicha();
    const dialogo = await registrarUnPago(usuario, ficha);
    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());

    for (const shift of [false, false, false, false, true, true, true, true]) {
      await usuario.tab({ shift });
      expect(dialogo.contains(document.activeElement)).toBe(true);
    }

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Registrar pago' })).toBeNull());
  });

  it('el administrador cambia el vencimiento desde un diálogo que arranca con la fecha actual', async () => {
    const pagos = [unPago({ id: 101 })];
    const cuerpos: unknown[] = [];
    let pedidosDelResumen = 0;
    const { usuario } = fichaDeMartina(pagos, ADMIN);
    servidor.use(
      http.get('/api/alumnos/10/resumen', () => {
        pedidosDelResumen += 1;
        return HttpResponse.json(unResumenDeAlumno());
      }),
      http.patch('/api/pagos/101/vencimiento', async ({ request }) => {
        cuerpos.push(await request.json());
        pagos[0] = unPago({ id: 101, venceEl: '2026-05-15' });
        return HttpResponse.json(pagos[0]);
      }),
    );
    const ficha = await laFicha();
    await losPagosDe(ficha, usuario);
    const pedidosAntes = pedidosDelResumen;

    await usuario.click(botonDeVencimiento(ficha, /Pack x8/));

    const dialogo = screen.getByRole('dialog', { name: 'Cambiar vencimiento' });
    expect(dialogo).toHaveTextContent('Pack x8 del 10/03/2026 por $9.600. Hoy vence el 10/04/2026.');
    const campo = within(dialogo).getByLabelText('Nuevo vencimiento');
    const guardar = within(dialogo).getByRole('button', { name: 'Guardar' });
    expect(campo).toHaveAttribute('type', 'date');
    expect(campo).toHaveValue('2026-04-10');
    expect(guardar).toBeDisabled();
    await usuario.clear(campo);
    expect(guardar).toBeDisabled();
    await usuario.type(campo, '2026-05-15');

    await usuario.click(guardar);

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Cambiar vencimiento' })).toBeNull());
    expect(await within(ficha).findByRole('cell', { name: '15/05/2026' })).toBeInTheDocument();
    expect(cuerpos).toEqual([{ venceEl: '2026-05-15' }]);
    await waitFor(() => expect(pedidosDelResumen).toBeGreaterThan(pedidosAntes));
  });

  it('recepción no puede cambiar el vencimiento', async () => {
    const { usuario } = fichaDeMartina([unPago()]);
    const ficha = await laFicha();
    await losPagosDe(ficha, usuario);

    expect(botonesDe(ficha, /Pack x8/)).toEqual(['Anular']);
  });

  it('un pago anulado no ofrece cambiar el vencimiento', async () => {
    const { usuario } = fichaDeMartina(
      [unPago({ id: 100 }), unPago({ id: 101, pack: { id: 2, nombre: 'Pack x4' }, anulado: true })],
      ADMIN,
    );
    const ficha = await laFicha();
    await losPagosDe(ficha, usuario);

    expect(botonesDe(ficha, /Pack x8/)).toEqual(['Cambiar vencimiento', 'Anular']);
    expect(botonesDe(ficha, /Pack x4/)).toEqual([]);
  });

  it('si la API rechaza el vencimiento, el diálogo muestra el motivo y sigue abierto', async () => {
    servidor.use(
      http.patch('/api/pagos/100/vencimiento', () =>
        HttpResponse.json({ error: 'El vencimiento tiene que ser posterior a la compra (2026-03-10)' }, { status: 422 }),
      ),
    );
    const { usuario } = fichaDeMartina([unPago()], ADMIN);
    const ficha = await laFicha();
    await losPagosDe(ficha, usuario);
    await usuario.click(botonDeVencimiento(ficha, /Pack x8/));
    const dialogo = screen.getByRole('dialog', { name: 'Cambiar vencimiento' });
    await usuario.clear(within(dialogo).getByLabelText('Nuevo vencimiento'));
    await usuario.type(within(dialogo).getByLabelText('Nuevo vencimiento'), '2026-03-01');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      /^El vencimiento tiene que ser posterior a la compra \(2026-03-10\)$/,
    );
    expect(screen.getByRole('dialog', { name: 'Cambiar vencimiento' })).toBe(dialogo);
  });

  it('un vencimiento con el año fuera de rango se avisa en el campo y no se manda', async () => {
    const { usuario } = fichaDeMartina([unPago()], ADMIN);
    const mandados: unknown[] = [];
    servidor.use(
      http.patch('/api/pagos/:id/vencimiento', async ({ request }) => {
        mandados.push(await request.json());
        return HttpResponse.json(unPago());
      }),
    );
    const ficha = await laFicha();
    await losPagosDe(ficha, usuario);
    await usuario.click(botonDeVencimiento(ficha, /Pack x8/));
    const dialogo = screen.getByRole('dialog', { name: 'Cambiar vencimiento' });
    await usuario.clear(within(dialogo).getByLabelText('Nuevo vencimiento'));
    await usuario.type(within(dialogo).getByLabelText('Nuevo vencimiento'), '0202-05-15');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    expect(within(dialogo).getByText('El año tiene que estar entre 1900 y 2200')).toBeInTheDocument();
    expect(mandados).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Cambiar vencimiento' })).toBe(dialogo);
  });

  it('mientras guarda el vencimiento el diálogo no se cierra, y el de otro pago arranca con su fecha y queda abierto', async () => {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const pagos = [unPago({ id: 101 }), unPago({ id: 102, pack: { id: 4, nombre: 'Pack x4' }, venceEl: '2026-04-20' })];
    servidor.use(
      http.patch('/api/pagos/101/vencimiento', async () => {
        await respuesta;
        pagos[0] = unPago({ id: 101, venceEl: '2026-05-15' });
        return HttpResponse.json(pagos[0]);
      }),
    );
    const { usuario } = fichaDeMartina(pagos, ADMIN);
    const ficha = await laFicha();
    await losPagosDe(ficha, usuario);
    await usuario.click(botonDeVencimiento(ficha, /Pack x8/));
    const primero = screen.getByRole('dialog', { name: 'Cambiar vencimiento' });
    await usuario.clear(within(primero).getByLabelText('Nuevo vencimiento'));
    await usuario.type(within(primero).getByLabelText('Nuevo vencimiento'), '2026-05-15');

    await usuario.click(within(primero).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(within(primero).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    expect(within(primero).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    await usuario.keyboard('{Escape}');
    await usuario.click(primero.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Cambiar vencimiento' })).toBe(primero);

    await usuario.click(botonDeVencimiento(ficha, /Pack x4/));
    const otro = screen.getByRole('dialog', { name: 'Cambiar vencimiento' });
    expect(within(otro).getByLabelText('Nuevo vencimiento')).toHaveValue('2026-04-20');

    responder();

    await within(ficha).findByRole('cell', { name: '15/05/2026' });
    expect(screen.getByRole('dialog', { name: 'Cambiar vencimiento' })).toBe(otro);
  });
});

describe('las compras de hoy', () => {
  it.each([
    ['registrar', (pagos: ReturnType<typeof usarPagosYCompras>) => pagos.registrar.mutateAsync({ alumnoId: 10, packId: 3, medio: 'efectivo' })],
    ['anular', (pagos: ReturnType<typeof usarPagosYCompras>) => pagos.anular.mutateAsync({ pagoId: 100, motivo: 'Error de carga' })],
  ])('al %s un pago se vuelven a pedir', async (_accion, ejecutar) => {
    let pedidos = 0;
    servidor.use(
      http.get('/api/pagos/compras-de-hoy', () => {
        pedidos += 1;
        return HttpResponse.json({ total: null, items: [] });
      }),
      http.post('/api/pagos', () => HttpResponse.json(unPago(), { status: 201 })),
      http.post('/api/pagos/100/anular', () => HttpResponse.json(unPago({ anulado: true }))),
    );
    const clienteQuery = crearClienteQuery({ reintentos: false });
    const { result } = renderHook(usarPagosYCompras, {
      wrapper: ({ children }) => <QueryClientProvider client={clienteQuery}>{children}</QueryClientProvider>,
    });
    await waitFor(() => expect(result.current.compras.isSuccess).toBe(true));
    expect(pedidos).toBe(1);

    await act(() => ejecutar(result.current));

    expect(pedidos).toBe(2);
  });
});

function usarPagosYCompras() {
  return { compras: useComprasDeHoy('2026-03-10'), registrar: useRegistrarPago(), anular: useAnularPago(10) };
}
