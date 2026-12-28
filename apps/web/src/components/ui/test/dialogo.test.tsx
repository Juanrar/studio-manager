import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Campo, Dialogo, Entrada } from '../index.tsx';

function AltaDeAlumno() {
  const [abierto, setAbierto] = useState(true);
  return (
    <Dialogo titulo="Nuevo alumno" abierto={abierto} alCerrar={() => setAbierto(false)}>
      <Campo etiqueta="Nombre">{(id) => <Entrada id={id} />}</Campo>
    </Dialogo>
  );
}

function abrirAltaDeAlumno() {
  const usuario = userEvent.setup();
  render(<AltaDeAlumno />);
  const dialogo = screen.getByRole('dialog', { name: 'Nuevo alumno' });
  return { usuario, dialogo, fondo: dialogo.parentElement!, campo: screen.getByRole('textbox', { name: 'Nombre' }) };
}

describe('Dialogo', () => {
  it('seleccionar el texto de un campo y soltar en el fondo no cierra el diálogo ni borra lo escrito', async () => {
    const { usuario, fondo, campo } = abrirAltaDeAlumno();
    await usuario.type(campo, 'Martina');

    await usuario.pointer([
      { keys: '[MouseLeft>]', target: campo, offset: 0 },
      { target: campo, offset: 7 },
      { target: fondo },
      { keys: '[/MouseLeft]' },
    ]);

    expect(screen.getByRole('dialog', { name: 'Nuevo alumno' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Martina');
  });

  it('un arrastre que empieza en el fondo y termina dentro del diálogo no lo cierra', async () => {
    const { usuario, fondo, campo } = abrirAltaDeAlumno();

    await usuario.pointer([{ keys: '[MouseLeft>]', target: fondo }, { target: campo }, { keys: '[/MouseLeft]' }]);

    expect(screen.getByRole('dialog', { name: 'Nuevo alumno' })).toBeInTheDocument();
  });

  it('un clic que empieza y termina en el fondo cierra el diálogo', async () => {
    const { usuario, fondo } = abrirAltaDeAlumno();

    await usuario.click(fondo);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Escape cierra el diálogo desde un campo', async () => {
    const { usuario, campo } = abrirAltaDeAlumno();
    await usuario.type(campo, 'Martina');

    await usuario.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('un clic dentro del diálogo no lo cierra', async () => {
    const { usuario, dialogo } = abrirAltaDeAlumno();

    await usuario.click(screen.getByRole('heading', { name: 'Nuevo alumno' }));

    expect(screen.getByRole('dialog', { name: 'Nuevo alumno' })).toBe(dialogo);
  });
});

function DosPasos() {
  const [paso, setPaso] = useState<'elegir' | 'confirmar'>('elegir');
  return (
    <>
      {paso === 'elegir' && (
        <Dialogo titulo="Elegir" abierto alCerrar={() => {}}>
          <button type="button" onClick={() => setPaso('confirmar')}>
            Seguir
          </button>
        </Dialogo>
      )}
      {paso === 'confirmar' && (
        <Dialogo titulo="Confirmar" abierto alCerrar={() => {}}>
          listo
        </Dialogo>
      )}
    </>
  );
}

describe('el paso de un Dialogo a otro', () => {
  it('el primero entra animado y el que lo releva no vuelve a entrar', async () => {
    const usuario = userEvent.setup();
    render(<DosPasos />);
    const primero = screen.getByRole('dialog', { name: 'Elegir' });

    expect(primero).toHaveClass('dialogo-entrando', 'hoja-entrando');
    expect(primero.parentElement).toHaveClass('fondo-entrando');

    await usuario.click(screen.getByRole('button', { name: 'Seguir' }));

    const segundo = screen.getByRole('dialog', { name: 'Confirmar' });
    expect(segundo).not.toHaveClass('dialogo-entrando');
    expect(segundo).not.toHaveClass('hoja-entrando');
    expect(segundo.parentElement).not.toHaveClass('fondo-entrando');
  });
});
