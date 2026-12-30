import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN, conAgendaVacia, conSesion, renderizarEn } from '../../test/render.tsx';

vi.mock('../features/usuarios/UsuariosPage.tsx', () => ({
  UsuariosPage: () => {
    throw new Error('Falla al dibujar Usuarios');
  },
}));

function enlacesDelMenu() {
  return within(screen.getByRole('navigation', { name: 'Menú' }))
    .getAllByRole('link')
    .map((enlace) => enlace.textContent);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('rutas', () => {
  it('una pantalla que lanza al renderizar muestra el aviso de error dentro del layout, con el menú', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    conSesion(ADMIN);
    conAgendaVacia();
    const { usuario } = renderizarEn('/usuarios');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('No se pudo mostrar esta pantalla');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Algo falló al dibujar esta pantalla. Probá recargar la página o elegí otra en el menú.',
    );
    expect(enlacesDelMenu()).toEqual([
      'Agenda',
      'Grilla',
      'Alumnos',
      'Asistente',
      'Packs',
      'Profesores',
      'Horarios',
      'Usuarios',
      'Liquidaciones',
    ]);

    await usuario.click(within(screen.getByRole('navigation', { name: 'Menú' })).getByRole('link', { name: 'Agenda' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) \d+ de / }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
