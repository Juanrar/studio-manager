import { screen, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { unAlumnoEnListado, unListadoDeAlumnos } from '../../../../test/datos.ts';
import { simularPantallaAngosta } from '../../../../test/pantalla.ts';
import { ADMIN, RECEPCION, conAgendaVacia, conSesion, renderizarEn, sesionDelServidor } from '../../../../test/render.tsx';
import { servidor } from '../../../../test/servidor.ts';

const sinSesion = () => HttpResponse.json({ error: 'Tenés que iniciar sesión' }, { status: 401 });

describe('login', () => {
  it('con credenciales correctas lleva a la agenda y muestra el nombre del usuario', async () => {
    sesionDelServidor(ADMIN);
    conAgendaVacia();
    const { router, usuario } = renderizarEn('/login');

    await usuario.type(await screen.findByLabelText('Email'), 'ana@estudio.test');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-de-ana-1');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Ana Admin')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/agenda');
  });

  it('con credenciales incorrectas muestra el mensaje de la API y se queda en el formulario', async () => {
    conSesion(null);
    servidor.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json({ error: 'Email o contraseña incorrectos' }, { status: 401 }),
      ),
    );
    const { router, usuario } = renderizarEn('/login');

    await usuario.type(await screen.findByLabelText('Email'), 'ana@estudio.test');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-equivocada');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email o contraseña incorrectos');
    expect(screen.getByLabelText('Email')).toHaveValue('ana@estudio.test');
    expect(screen.getByLabelText('Contraseña')).toHaveValue('clave-equivocada');
    expect(router.state.location.pathname).toBe('/login');
  });

  it('con demasiados intentos muestra en cuántos minutos se puede volver a probar', async () => {
    conSesion(null);
    servidor.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json(
          { error: 'Demasiados intentos fallidos. Probá de nuevo en 15 minutos.', codigo: 'DEMASIADOS_INTENTOS' },
          { status: 429, headers: { 'Retry-After': '900' } },
        ),
      ),
    );
    const { router, usuario } = renderizarEn('/login');

    await usuario.type(await screen.findByLabelText('Email'), 'ana@estudio.test');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-de-ana-1');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Demasiados intentos fallidos. Probá de nuevo en 15 minutos.',
    );
    expect(router.state.location.pathname).toBe('/login');
  });
});

describe('pantalla de entrada', () => {
  it('en una pantalla ancha arranca en el email', async () => {
    conSesion(null);
    renderizarEn('/login');

    expect(await screen.findByLabelText('Email')).toHaveFocus();
  });

  it('en el teléfono no enfoca ningún campo, para no abrir el teclado solo', async () => {
    simularPantallaAngosta(true);
    conSesion(null);
    renderizarEn('/login');

    await screen.findByLabelText('Email');
    expect(document.body).toHaveFocus();
  });

  it('mientras entra, el botón lo dice y no deja mandar de nuevo', async () => {
    conSesion(null);
    servidor.use(
      http.post('/api/auth/login', async () => {
        await delay('infinite');
        return sinSesion();
      }),
    );
    const { usuario } = renderizarEn('/login');

    await usuario.type(await screen.findByLabelText('Email'), 'ana@estudio.test');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-de-ana-1');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('button', { name: 'Entrando…' })).toBeDisabled();
  });

  it('si la sesión no responde, el formulario está y se puede entrar', async () => {
    servidor.use(
      http.get('/api/auth/yo', async () => {
        await delay('infinite');
        return sinSesion();
      }),
      http.post('/api/auth/login', () => HttpResponse.json(ADMIN)),
    );
    conAgendaVacia();
    const { router, usuario } = renderizarEn('/login');

    await usuario.type(screen.getByLabelText('Email'), 'ana@estudio.test');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-de-ana-1');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Ana Admin')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/agenda');
  });

  it.each([
    ['en una pantalla ancha, después de un error el foco va a la contraseña', false],
    ['en el teléfono, después de un error el foco va al aviso y no abre el teclado', true],
  ])('%s', async (_caso, telefono) => {
    simularPantallaAngosta(telefono);
    conSesion(null);
    servidor.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json({ error: 'Email o contraseña incorrectos' }, { status: 401 }),
      ),
    );
    const { usuario } = renderizarEn('/login');

    await usuario.type(await screen.findByLabelText('Email'), 'ana@estudio.test');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-equivocada');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    const aviso = await screen.findByRole('alert');
    expect(telefono ? aviso.parentElement : screen.getByLabelText('Contraseña')).toHaveFocus();
  });
});

describe('sesión', () => {
  it('sin sesión, una ruta protegida redirige al login', async () => {
    conSesion(null);
    const { router } = renderizarEn('/alumnos');

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it.each([
    ['recepción no ve el menú de administración', RECEPCION, false],
    ['admin ve el menú de administración', ADMIN, true],
  ])('%s', async (_caso, usuarioLogueado, veAdministracion) => {
    conSesion(usuarioLogueado);
    conAgendaVacia();
    renderizarEn('/agenda');

    expect(await screen.findByRole('link', { name: 'Alumnos' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Liquidaciones' }) !== null).toBe(veAdministracion);
  });

  it('cerrar sesión avisa a la API y vuelve al login', async () => {
    const registro = sesionDelServidor(RECEPCION, true);
    conAgendaVacia();
    const { usuario, router } = renderizarEn('/agenda');

    await usuario.click(await screen.findByRole('button', { name: 'Cerrar sesión' }));

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(registro.logoutLlamado).toBe(true);
  });

  it('un 401 al pedir datos lleva al login', async () => {
    conSesion(ADMIN);
    servidor.use(http.get('/api/packs', sinSesion));
    const { router } = renderizarEn('/packs');

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.queryByRole('navigation', { name: 'Menú' })).not.toBeInTheDocument();
  });

  it('un 403 muestra el error en la pantalla y no lleva al login', async () => {
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/packs', () => HttpResponse.json({ error: 'No tenés permiso para esta acción' }, { status: 403 })),
    );
    const { router } = renderizarEn('/packs');

    expect(await screen.findByRole('alert')).toHaveTextContent('No tenés permiso para esta acción');
    expect(router.state.location.pathname).toBe('/packs');
    expect(screen.getByRole('navigation', { name: 'Menú' })).toBeInTheDocument();
  });

  it('si la sesión no se puede pedir al abrir la app, muestra que no hay conexión', async () => {
    servidor.use(http.get('/api/auth/yo', () => HttpResponse.json({ error: 'Error interno del servidor' }, { status: 500 })));
    const { router } = renderizarEn('/packs');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo conectar con el servidor. Probá recargar la página.',
    );
    expect(router.state.location.pathname).toBe('/packs');
    expect(screen.queryByRole('navigation', { name: 'Menú' })).not.toBeInTheDocument();
  });

  it('varios 401 juntos llevan al login sin volver a pedir la sesión, y se puede entrar de nuevo', async () => {
    const pedidos: string[] = [];
    const responder = (ruta: string, respuesta: () => Response) =>
      http.get(ruta, () => {
        pedidos.push(ruta);
        return respuesta();
      });
    conAgendaVacia();
    servidor.use(
      responder('/api/auth/yo', () => HttpResponse.json(ADMIN)),
      responder('/api/alumnos', sinSesion),
      responder('/api/alumnos/10', sinSesion),
      http.post('/api/auth/login', () => HttpResponse.json(ADMIN)),
    );
    const { router, usuario } = renderizarEn('/alumnos/10');

    await usuario.type(await screen.findByLabelText('Email'), 'ana@estudio.test');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-de-ana-1');
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Ana Admin')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/agenda');
    expect(pedidos.toSorted()).toEqual(['/api/alumnos', '/api/alumnos/10', '/api/auth/yo']);
  });

  it('un 401 al guardar un cambio lleva al login', async () => {
    conSesion(ADMIN);
    servidor.use(
      http.get('/api/usuarios', () => HttpResponse.json({ items: [ADMIN, RECEPCION] })),
      http.patch('/api/usuarios/2', sinSesion),
    );
    const { router, usuario } = renderizarEn('/usuarios');

    await usuario.click(await screen.findByRole('button', { name: 'Desactivar' }));

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('cambiar la propia contraseña lleva al login', async () => {
    let sesionCerrada = false;
    let cuerpoRecibido: unknown;
    servidor.use(
      http.get('/api/auth/yo', () => (sesionCerrada ? sinSesion() : HttpResponse.json(ADMIN))),
      http.get('/api/usuarios', () => (sesionCerrada ? sinSesion() : HttpResponse.json({ items: [ADMIN] }))),
      http.patch('/api/usuarios/1', async ({ request }) => {
        cuerpoRecibido = await request.json();
        sesionCerrada = true;
        return HttpResponse.json(ADMIN);
      }),
    );
    const { router, usuario } = renderizarEn('/usuarios');

    await usuario.click(await screen.findByRole('button', { name: 'Editar' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar usuario' });
    await usuario.type(within(dialogo).getByLabelText('Contraseña nueva (opcional)'), 'clave-nueva-de-ana');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(cuerpoRecibido).toEqual({ nombre: 'Ana Admin', password: 'clave-nueva-de-ana' });
  });

  it('si la sesión vence y entra otra persona, no ve los datos que cargó la anterior', async () => {
    conSesion(ADMIN);
    conAgendaVacia();
    servidor.use(
      http.get('/api/alumnos', () =>
        HttpResponse.json(unListadoDeAlumnos([unAlumnoEnListado({ id: 10, nombre: 'Martina', apellido: 'García' })])),
      ),
      http.get('/api/alumnos/10', sinSesion),
      http.post('/api/auth/login', () => HttpResponse.json(RECEPCION)),
    );
    const { router, usuario } = renderizarEn('/alumnos');

    await usuario.click(await screen.findByRole('link', { name: 'García, Martina' }));
    await usuario.type(await screen.findByLabelText('Email'), 'rita@estudio.test');
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-de-rita-1');
    servidor.use(
      http.get('/api/alumnos', async () => {
        await delay('infinite');
        return sinSesion();
      }),
    );
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Rita Recepción')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/agenda');
    await usuario.click(screen.getByRole('link', { name: 'Alumnos' }));

    expect(await screen.findByRole('heading', { name: 'Alumnos' })).toBeInTheDocument();
    expect(await screen.findByText('Cargando…')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'García, Martina' })).not.toBeInTheDocument();
  });
});
