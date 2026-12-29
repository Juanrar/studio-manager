import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ADMIN, RECEPCION, conSesion, renderizarEn } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';
import { celdasDe } from '../../../../test/tabla.ts';

describe('/usuarios', () => {
  it('el formulario avisa el largo mínimo de la contraseña, y que cambiar la propia cierra la sesión', async () => {
    conSesion(ADMIN);
    servidor.use(http.get('/api/usuarios', () => HttpResponse.json({ items: [ADMIN, RECEPCION] })));
    const { usuario } = renderizarEn('/usuarios');

    await usuario.click(await screen.findByRole('button', { name: 'Nuevo usuario' }));
    expect(screen.getByLabelText('Contraseña')).toHaveAccessibleDescription('Al menos 8 caracteres.');
    await usuario.keyboard('{Escape}');

    await usuario.click(within(screen.getByRole('row', { name: /Ana Admin/ })).getByRole('button', { name: 'Editar' }));
    expect(screen.getByLabelText('Contraseña nueva (opcional)')).toHaveAccessibleDescription(
      'Al menos 8 caracteres. Si la cambiás, vas a tener que volver a entrar.',
    );
    await usuario.keyboard('{Escape}');

    await usuario.click(within(screen.getByRole('row', { name: /Rita Recepción/ })).getByRole('button', { name: 'Editar' }));
    expect(screen.getByLabelText('Contraseña nueva (opcional)')).toHaveAccessibleDescription('Al menos 8 caracteres.');
  });

  it('crear un usuario manda el rol elegido', async () => {
    conSesion(ADMIN);
    let cuerpoRecibido: unknown;
    servidor.use(
      http.get('/api/usuarios', () => HttpResponse.json({ items: [ADMIN] })),
      http.post('/api/usuarios', async ({ request }) => {
        cuerpoRecibido = await request.json();
        return HttpResponse.json(
          { id: 3, nombre: 'Tomás Turno Tarde', email: 'tomas@estudio.test', rol: 'recepcion', activo: true },
          { status: 201 },
        );
      }),
    );
    const { usuario } = renderizarEn('/usuarios');

    await usuario.click(await screen.findByRole('button', { name: 'Nuevo usuario' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo usuario' });
    await usuario.type(within(dialogo).getByLabelText('Nombre'), 'Tomás Turno Tarde');
    await usuario.type(within(dialogo).getByLabelText('Email'), 'tomas@estudio.test');
    await usuario.type(within(dialogo).getByLabelText('Contraseña'), 'clave-de-tomas-1');
    await usuario.selectOptions(within(dialogo).getByLabelText('Rol'), 'Recepción');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(cuerpoRecibido).toEqual({
        nombre: 'Tomás Turno Tarde',
        email: 'tomas@estudio.test',
        password: 'clave-de-tomas-1',
        rol: 'recepcion',
      }),
    );
  });

  it('no ofrece desactivar al propio usuario logueado', async () => {
    conSesion(ADMIN);
    const recepcion = { id: 2, nombre: 'Rita Recepción', email: 'rita@estudio.test', rol: 'recepcion', activo: true };
    servidor.use(http.get('/api/usuarios', () => HttpResponse.json({ items: [ADMIN, recepcion] })));
    renderizarEn('/usuarios');

    const filaPropia = await screen.findByRole('row', { name: /Ana Admin/ });
    const filaDeRita = screen.getByRole('row', { name: /Rita Recepción/ });
    expect(within(filaPropia).queryByRole('button', { name: 'Desactivar' })).not.toBeInTheDocument();
    expect(within(filaDeRita).getByRole('button', { name: 'Desactivar' })).toBeInTheDocument();
  });

  it('"Editar" en la fila propia no ofrece el rol ni lo manda, y en otra fila sí', async () => {
    conSesion(ADMIN);
    const cuerposRecibidos: Record<string, unknown> = {};
    servidor.use(
      http.get('/api/usuarios', () => HttpResponse.json({ items: [ADMIN, RECEPCION] })),
      http.patch('/api/usuarios/:id', async ({ params, request }) => {
        cuerposRecibidos[String(params.id)] = await request.json();
        return HttpResponse.json(params.id === '1' ? ADMIN : RECEPCION);
      }),
    );
    const { usuario } = renderizarEn('/usuarios');

    const filaPropia = await screen.findByRole('row', { name: /Ana Admin/ });
    await usuario.click(within(filaPropia).getByRole('button', { name: 'Editar' }));
    const dialogoPropio = screen.getByRole('dialog', { name: 'Editar usuario' });
    expect(within(dialogoPropio).getByLabelText('Nombre')).toHaveValue('Ana Admin');
    expect(within(dialogoPropio).queryByLabelText('Rol')).not.toBeInTheDocument();
    await usuario.click(within(dialogoPropio).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(dialogoPropio).not.toBeInTheDocument());

    const filaDeRita = screen.getByRole('row', { name: /Rita Recepción/ });
    await usuario.click(within(filaDeRita).getByRole('button', { name: 'Editar' }));
    const dialogoDeRita = screen.getByRole('dialog', { name: 'Editar usuario' });
    await usuario.selectOptions(within(dialogoDeRita).getByLabelText('Rol'), 'Administración');
    await usuario.click(within(dialogoDeRita).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(dialogoDeRita).not.toBeInTheDocument());

    expect(cuerposRecibidos).toEqual({
      1: { nombre: 'Ana Admin' },
      2: { nombre: 'Rita Recepción', rol: 'admin' },
    });
  });

  it('cambiarse el nombre actualiza el menú lateral y la fila de la tabla', async () => {
    let ana = ADMIN;
    servidor.use(
      http.get('/api/auth/yo', () => HttpResponse.json(ana)),
      http.get('/api/usuarios', () => HttpResponse.json({ items: [ana] })),
      http.patch('/api/usuarios/1', async ({ request }) => {
        const { nombre } = (await request.json()) as { nombre: string };
        ana = { ...ana, nombre };
        return HttpResponse.json(ana);
      }),
    );
    const { usuario } = renderizarEn('/usuarios');

    await usuario.click(await screen.findByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar usuario' });
    await usuario.clear(within(dialogo).getByLabelText('Nombre'));
    await usuario.type(within(dialogo).getByLabelText('Nombre'), 'Ana Directora');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    const menuLateral = screen.getByRole('complementary');
    expect(await within(menuLateral).findByText('Ana Directora')).toBeInTheDocument();
    expect(within(menuLateral).queryByText('Ana Admin')).not.toBeInTheDocument();
    const filaPropia = await screen.findByRole('row', { name: /Ana Directora/ });
    expect(celdasDe(filaPropia)).toEqual(['Ana Directora', 'ana@estudio.test', 'Administración', 'Activo', 'Editar']);
    expect(screen.queryByRole('row', { name: /Ana Admin/ })).not.toBeInTheDocument();
  });

  it('si la sesión no se puede volver a pedir después de editarse, la app sigue a la vista', async () => {
    let pedidosDeSesion = 0;
    servidor.use(
      http.get('/api/auth/yo', () => {
        pedidosDeSesion += 1;
        return pedidosDeSesion === 1
          ? HttpResponse.json(ADMIN)
          : HttpResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
      }),
      http.get('/api/usuarios', () => HttpResponse.json({ items: [ADMIN] })),
      http.patch('/api/usuarios/1', () => HttpResponse.json(ADMIN)),
    );
    const { router, usuario } = renderizarEn('/usuarios');

    await usuario.click(await screen.findByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar usuario' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(dialogo).not.toBeInTheDocument());

    expect(pedidosDeSesion).toBe(2);
    expect(screen.getByRole('navigation', { name: 'Menú' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Ana Admin/ })).toBeInTheDocument();
    expect(screen.queryByText(/No se pudo conectar con el servidor/)).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/usuarios');
  });

  it('mientras guarda un alta, el diálogo no se cierra con Escape, el fondo ni "Cancelar"', async () => {
    conSesion(ADMIN);
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const cuerpos: unknown[] = [];
    servidor.use(
      http.get('/api/usuarios', () => HttpResponse.json({ items: [ADMIN] })),
      http.post('/api/usuarios', async ({ request }) => {
        cuerpos.push(await request.json());
        await respuesta;
        return HttpResponse.json(RECEPCION, { status: 201 });
      }),
    );
    const { usuario } = renderizarEn('/usuarios');
    await usuario.click(await screen.findByRole('button', { name: 'Nuevo usuario' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo usuario' });
    await usuario.type(within(dialogo).getByLabelText('Nombre'), 'Rita Recepción');
    await usuario.type(within(dialogo).getByLabelText('Email'), 'rita@estudio.test');
    await usuario.type(within(dialogo).getByLabelText('Contraseña'), 'clave-de-rita-1');

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.keyboard('{Escape}');
    await usuario.click(dialogo.parentElement!);
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('dialog', { name: 'Nuevo usuario' })).toBe(dialogo);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nuevo usuario' })).toBeNull());
    expect(cuerpos).toEqual([
      { nombre: 'Rita Recepción', email: 'rita@estudio.test', password: 'clave-de-rita-1', rol: 'recepcion' },
    ]);
  });

  it('mientras guarda una edición, el diálogo no se cierra con Escape, el fondo ni "Cancelar"', async () => {
    conSesion(ADMIN);
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    const cuerpos: unknown[] = [];
    servidor.use(
      http.get('/api/usuarios', () => HttpResponse.json({ items: [ADMIN, RECEPCION] })),
      http.patch('/api/usuarios/2', async ({ request }) => {
        cuerpos.push(await request.json());
        await respuesta;
        return HttpResponse.json(RECEPCION);
      }),
    );
    const { usuario } = renderizarEn('/usuarios');
    const fila = await screen.findByRole('row', { name: /Rita Recepción/ });
    await usuario.click(within(fila).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar usuario' });

    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled());
    await usuario.keyboard('{Escape}');
    await usuario.click(dialogo.parentElement!);
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('dialog', { name: 'Editar usuario' })).toBe(dialogo);

    responder();

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar usuario' })).toBeNull());
    expect(cuerpos).toEqual([{ nombre: 'Rita Recepción', rol: 'recepcion' }]);
  });

  it('si se abre otro usuario con un guardado en curso, muestra sus datos y la respuesta del primero no lo cierra', async () => {
    conSesion(ADMIN);
    let responder = () => {};
    const respuesta = new Promise<void>((resolver) => {
      responder = resolver;
    });
    let ana = ADMIN;
    servidor.use(
      http.get('/api/usuarios', () => HttpResponse.json({ items: [ana, RECEPCION] })),
      http.patch('/api/usuarios/1', async () => {
        await respuesta;
        ana = { ...ADMIN, nombre: 'Ana Directora' };
        return HttpResponse.json(ana);
      }),
    );
    const { usuario } = renderizarEn('/usuarios');
    const filaPropia = await screen.findByRole('row', { name: /Ana Admin/ });
    await usuario.click(within(filaPropia).getByRole('button', { name: 'Editar' }));
    await usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));

    await usuario.click(within(screen.getByRole('row', { name: /Rita Recepción/ })).getByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar usuario' });
    expect(within(dialogo).getByLabelText('Nombre')).toHaveValue('Rita Recepción');

    responder();

    await screen.findByRole('row', { name: /Ana Directora/ });
    expect(screen.getByRole('dialog', { name: 'Editar usuario' })).toBe(dialogo);
  });
});
