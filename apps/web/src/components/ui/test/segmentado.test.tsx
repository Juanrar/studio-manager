import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Segmentado } from '../index.tsx';

const VISTAS = [
  { id: 'dia', texto: 'Día' },
  { id: 'semana', texto: 'Semana' },
  { id: 'mes', texto: 'Mes' },
] as const;

function Vista() {
  const [elegida, setElegida] = useState<(typeof VISTAS)[number]['id']>('semana');
  return <Segmentado etiqueta="Vista" opciones={VISTAS} elegida={elegida} alElegir={setElegida} />;
}

function estado() {
  const grupo = screen.getByRole('group', { name: 'Vista' });
  return within(grupo)
    .getAllByRole('button')
    .map((boton) => [boton.textContent, boton.getAttribute('aria-pressed'), boton === document.activeElement]);
}

describe('Segmentado', () => {
  it('marca la opción elegida y la cambia con un clic', async () => {
    const usuario = userEvent.setup();
    render(<Vista />);

    await usuario.click(screen.getByRole('button', { name: 'Mes' }));

    expect(estado()).toEqual([
      ['Día', 'false', false],
      ['Semana', 'false', false],
      ['Mes', 'true', true],
    ]);
  });

  it('las flechas eligen la vecina, con vuelta en las puntas, y le llevan el foco', async () => {
    const usuario = userEvent.setup();
    render(<Vista />);
    await usuario.tab();
    await usuario.tab();

    await usuario.keyboard('{ArrowRight}{ArrowRight}');

    expect(estado()).toEqual([
      ['Día', 'true', true],
      ['Semana', 'false', false],
      ['Mes', 'false', false],
    ]);

    await usuario.keyboard('{ArrowLeft}');

    expect(estado()).toEqual([
      ['Día', 'false', false],
      ['Semana', 'false', false],
      ['Mes', 'true', true],
    ]);
  });

  it('una flecha con Alt queda para el navegador', async () => {
    const usuario = userEvent.setup();
    render(<Vista />);
    await usuario.tab();
    await usuario.tab();

    await usuario.keyboard('{Alt>}{ArrowLeft}{/Alt}');

    expect(estado()).toEqual([
      ['Día', 'false', false],
      ['Semana', 'true', true],
      ['Mes', 'false', false],
    ]);
  });
});
