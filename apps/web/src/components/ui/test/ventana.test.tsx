import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Boton, Dialogo, Entrada, Ventana } from '../index.tsx';

function PantallaConVentana({ conAyuda = false }: { conAyuda?: boolean }) {
  const [abierta, setAbierta] = useState(false);
  const [dialogo, setDialogo] = useState(false);
  const [anulado, setAnulado] = useState(false);
  const [hayAbridor, setHayAbridor] = useState(true);
  const [hayAyuda, setHayAyuda] = useState(conAyuda);
  return (
    <>
      <button type="button">Antes</button>
      {hayAbridor && (
        <button type="button" onClick={() => setAbierta(true)}>
          Abrir
        </button>
      )}
      {abierta && (
        <Ventana etiqueta="Ficha" alCerrar={() => setAbierta(false)} encabezado={<h2>Ficha</h2>}>
          {!anulado && <Boton onClick={() => setDialogo(true)}>Anular</Boton>}
          <Boton onClick={() => setHayAbridor(false)}>Sacar el abridor</Boton>
          <Dialogo titulo="Anular pago" abierto={dialogo} alCerrar={() => setDialogo(false)}>
            <Entrada aria-label="Motivo" />
            {hayAyuda && <Boton onClick={() => setHayAyuda(false)}>Ocultar la ayuda</Boton>}
            <Boton
              onClick={() => {
                setDialogo(false);
                setAnulado(true);
              }}
            >
              Confirmar
            </Boton>
          </Dialogo>
          <div inert>
            <Boton>Tapado</Boton>
          </div>
        </Ventana>
      )}
      <button type="button">Después</button>
    </>
  );
}

async function abrir({ conAyuda = false } = {}) {
  const usuario = userEvent.setup();
  render(<PantallaConVentana conAyuda={conAyuda} />);
  await usuario.click(screen.getByRole('button', { name: 'Abrir' }));
  return { usuario, ventana: screen.getByRole('dialog', { name: 'Ficha' }) };
}

const boton = (name: string) => screen.getByRole('button', { name });

async function recorrer(usuario: ReturnType<typeof userEvent.setup>, veces: number, shift = false) {
  const recorrido: (Element | null)[] = [];
  for (let vez = 0; vez < veces; vez += 1) {
    await usuario.tab({ shift });
    recorrido.push(document.activeElement);
  }
  return recorrido;
}

describe('el foco de la Ventana', () => {
  it('al abrir entra a la ventana', async () => {
    const { ventana } = await abrir();

    expect(document.activeElement).toBe(ventana);
  });

  it('Shift+Tab desde la ventana va al último control que no está inerte', async () => {
    const { usuario } = await abrir();

    const vuelta = await recorrer(usuario, 3, true);

    expect(vuelta).toEqual([boton('Sacar el abridor'), boton('Anular'), boton('Cerrar')]);
  });

  it('desde el primer control, Shift+Tab da la vuelta', async () => {
    const { usuario } = await abrir();
    await usuario.tab();

    const vuelta = await recorrer(usuario, 1, true);

    expect(vuelta).toEqual([boton('Sacar el abridor')]);
  });

  it('con un Dialogo encima, el foco no sale del Dialogo', async () => {
    const { usuario } = await abrir();
    await usuario.click(boton('Anular'));

    const recorrido = await recorrer(usuario, 3);

    const motivo = screen.getByRole('textbox', { name: 'Motivo' });
    expect(recorrido).toEqual([motivo, boton('Confirmar'), motivo]);
  });

  it('si desaparece quien abrió el Dialogo, el foco queda en la ventana', async () => {
    const { usuario, ventana } = await abrir();
    await usuario.click(boton('Anular'));

    await usuario.click(boton('Confirmar'));

    await waitFor(() => expect(document.activeElement).toBe(ventana));
  });

  it('al cerrar vuelve a quien la abrió', async () => {
    const { usuario } = await abrir();

    await usuario.keyboard('{Escape}');

    expect(document.activeElement).toBe(boton('Abrir'));
  });

  it('si quien la abrió ya no está, cerrar no falla', async () => {
    const { usuario } = await abrir();
    await usuario.click(boton('Sacar el abridor'));

    await usuario.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(document.body);
  });

  it('si desaparece lo enfocado en el diálogo de arriba, el foco sigue en ese diálogo', async () => {
    const { usuario } = await abrir({ conAyuda: true });
    await usuario.click(boton('Anular'));

    await usuario.click(boton('Ocultar la ayuda'));

    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Anular pago' })).toHaveFocus());
  });

  it('Escape cierra una capa por vez: primero el diálogo y después la ventana', async () => {
    const { usuario } = await abrir();
    await usuario.click(boton('Anular'));

    await usuario.keyboard('{Escape}');

    expect(screen.queryByRole('dialog', { name: 'Anular pago' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Ficha' })).toBeInTheDocument();
    expect(boton('Anular')).toHaveFocus();

    await usuario.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

function Cargada({ alCerrar }: { alCerrar: () => void }) {
  return (
    <Ventana etiqueta="Ficha cargada" alCerrar={alCerrar} encabezado={<h2>Ficha</h2>}>
      lista
    </Ventana>
  );
}

function PantallaQueCargaLaFicha() {
  const [paso, setPaso] = useState<'cerrada' | 'cargando' | 'cargada'>('cerrada');
  const cerrar = () => setPaso('cerrada');
  return (
    <>
      <button type="button" onClick={() => setPaso('cargando')}>
        Abrir
      </button>
      {paso === 'cargando' && (
        <Ventana etiqueta="Ficha" alCerrar={cerrar} encabezado={<h2>Ficha</h2>}>
          <Boton onClick={() => setPaso('cargada')}>Llegaron los datos</Boton>
        </Ventana>
      )}
      {paso === 'cargada' && <Cargada alCerrar={cerrar} />}
    </>
  );
}

describe('una Ventana que reemplaza a otra', () => {
  it('toma el foco y al cerrar lo devuelve a quien abrió la primera', async () => {
    const usuario = userEvent.setup();
    render(<PantallaQueCargaLaFicha />);
    await usuario.click(boton('Abrir'));

    await usuario.click(boton('Llegaron los datos'));

    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Ficha cargada' }));
    await usuario.keyboard('{Escape}');
    expect(document.activeElement).toBe(boton('Abrir'));
  });
});
