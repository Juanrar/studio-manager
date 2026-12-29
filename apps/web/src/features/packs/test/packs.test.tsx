import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Pack } from '@studio/shared';
import { unPack } from '../../../../test/datos.ts';
import { ADMIN, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

function packsDelEstudio(packs: Pack[]) {
  conSesion(ADMIN);
  const cuerpos: unknown[] = [];
  servidor.use(
    http.get('/api/packs', () => HttpResponse.json({ items: packs })),
    http.post('/api/packs', async ({ request }) => {
      const cuerpo = (await request.json()) as Omit<Pack, 'id' | 'activo'>;
      cuerpos.push(cuerpo);
      packs.push({ id: 9, activo: true, ...cuerpo });
      return HttpResponse.json(packs.at(-1), { status: 201 });
    }),
  );
  return { cuerpos, ...renderizarEn('/packs') };
}

async function completarNuevoPack(usuario: ReturnType<typeof renderizarEn>['usuario'], precio: string) {
  await usuario.click(await screen.findByRole('button', { name: 'Nuevo pack' }));
  const dialogo = screen.getByRole('dialog', { name: 'Nuevo pack' });
  await usuario.type(within(dialogo).getByLabelText('Nombre'), 'Pack x12');
  await usuario.type(within(dialogo).getByLabelText('Cantidad de clases'), '12');
  await usuario.type(within(dialogo).getByLabelText('Precio'), precio);
  await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
  return dialogo;
}

describe('/packs', () => {
  it('sin packs a la venta lo dice, y distinto si tampoco hay de los que ya no se venden', async () => {
    const { usuario } = packsDelEstudio([]);

    expect(await screen.findByText('No hay packs a la venta')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();

    await usuario.click(screen.getByRole('switch', { name: 'Mostrar los que ya no se venden' }));

    expect(await screen.findByText('Todavía no hay packs')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('crear un pack manda la cantidad y el precio como números, y lo muestra', async () => {
    const { cuerpos, usuario } = packsDelEstudio([unPack({ id: 1, nombre: 'Clase suelta', cantidadClases: 1, precio: 1500 })]);

    await completarNuevoPack(usuario, '13000');

    const fila = await screen.findByRole('row', { name: /Pack x12/ });
    expect(within(fila).getByText('$13.000')).toBeInTheDocument();
    expect(cuerpos).toEqual([{ nombre: 'Pack x12', cantidadClases: 12, precio: 13_000 }]);
  });

  it('un precio con centavos muestra el error y no llama a la API', async () => {
    const { cuerpos, usuario } = packsDelEstudio([]);

    const dialogo = await completarNuevoPack(usuario, '12999.50');

    expect(await within(dialogo).findByText('El precio es en pesos enteros, sin centavos')).toBeInTheDocument();
    expect(cuerpos).toEqual([]);
  });

  it('una cantidad de clases o un precio fuera de tope marcan su campo y no llaman a la API', async () => {
    const { cuerpos, usuario } = packsDelEstudio([]);

    await usuario.click(await screen.findByRole('button', { name: 'Nuevo pack' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo pack' });
    await usuario.type(within(dialogo).getByLabelText('Nombre'), 'Pack enorme');
    await usuario.type(within(dialogo).getByLabelText('Cantidad de clases'), '1001');
    await usuario.type(within(dialogo).getByLabelText('Precio'), '1000000001');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    expect(await within(dialogo).findByText('El pack puede tener hasta 1000 clases')).toBeInTheDocument();
    expect(within(dialogo).getByText('El precio puede ser de hasta $1.000.000.000')).toBeInTheDocument();
    expect(cuerpos).toEqual([]);
  });

  it('el error de una edición aparece una sola vez y no queda arriba de la tabla después de cancelar', async () => {
    servidor.use(http.patch('/api/packs/3', () => HttpResponse.json({ error: 'No existe el pack 3' }, { status: 404 })));
    const { usuario } = packsDelEstudio([unPack({ id: 3, nombre: 'Pack x8' })]);

    const fila = await screen.findByRole('row', { name: /Pack x8/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar pack' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await within(dialogo).findByRole('alert');

    expect(screen.getAllByRole('alert').map((aviso) => aviso.textContent)).toEqual(['No existe el pack 3']);

    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog', { name: 'Editar pack' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('mientras guarda una edición, el diálogo no se cierra con "Cancelar" ni con el fondo', async () => {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    servidor.use(
      http.patch('/api/packs/3', async () => {
        await respuesta;
        return HttpResponse.json(unPack({ id: 3, nombre: 'Pack x8' }));
      }),
    );
    const { usuario } = packsDelEstudio([unPack({ id: 3, nombre: 'Pack x8' })]);
    const fila = await screen.findByRole('row', { name: /Pack x8/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar pack' });

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.click(dialogo.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Editar pack' })).toBe(dialogo);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar pack' })).toBeNull());
  });

  it('mientras guarda un alta, el diálogo no se cierra con "Cancelar" ni con el fondo', async () => {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const packs = [unPack({ id: 3, nombre: 'Pack x8' })];
    const { usuario } = packsDelEstudio(packs);
    servidor.use(
      http.post('/api/packs', async ({ request }) => {
        const cuerpo = (await request.json()) as Omit<Pack, 'id' | 'activo'>;
        await respuesta;
        packs.push({ id: 9, activo: true, ...cuerpo });
        return HttpResponse.json(packs.at(-1), { status: 201 });
      }),
    );

    const dialogo = await completarNuevoPack(usuario, '13000');

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.click(dialogo.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Nuevo pack' })).toBe(dialogo);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nuevo pack' })).toBeNull());
    expect(await screen.findByRole('row', { name: /Pack x12/ })).toBeInTheDocument();
  });

  it('si "Dejar de vender" falla, el aviso aparece arriba de la tabla', async () => {
    servidor.use(http.patch('/api/packs/3', () => HttpResponse.json({ error: 'No existe el pack 3' }, { status: 404 })));
    const { usuario } = packsDelEstudio([unPack({ id: 3, nombre: 'Pack x8' })]);
    const fila = await screen.findByRole('row', { name: /Pack x8/ });

    await usuario.click(within(fila).getByRole('button', { name: 'Dejar de vender' }));

    const aviso = await screen.findByRole('alert');
    expect(screen.getAllByRole('alert').map((cada) => cada.textContent)).toEqual(['No existe el pack 3']);
    expect(aviso.compareDocumentPosition(screen.getByRole('table'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('si se abre otro pack con un guardado en curso, muestra sus datos y la respuesta del primero no lo cierra', async () => {
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const packs = [unPack({ id: 3, nombre: 'Pack x8' }), unPack({ id: 4, nombre: 'Pack x4', cantidadClases: 4 })];
    servidor.use(
      http.patch('/api/packs/3', async () => {
        await respuesta;
        packs[0] = unPack({ id: 3, nombre: 'Pack x10' });
        return HttpResponse.json(packs[0]);
      }),
    );
    const { usuario } = packsDelEstudio(packs);
    const fila = await screen.findByRole('row', { name: /Pack x8/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }));
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));

    await usuario.click(within(screen.getByRole('row', { name: /Pack x4/ })).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar pack' });
    expect(within(dialogo).getByLabelText('Nombre')).toHaveValue('Pack x4');

    responder();

    await screen.findByRole('row', { name: /Pack x10/ });
    expect(screen.getByRole('dialog', { name: 'Editar pack' })).toBe(dialogo);
  });
});
