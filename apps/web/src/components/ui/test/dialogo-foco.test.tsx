import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Boton, BuscadorDeOpciones, Dialogo, Entrada, SelectorDeHora, Ventana } from '../index.tsx';

function PantallaConDialogo({ enfocarElCampo = false }: { enfocarElCampo?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  return (
    <>
      <button type="button">Antes</button>
      <button type="button" onClick={() => setAbierto(true)}>
        Abrir
      </button>
      <Dialogo titulo="Editar" abierto={abierto} alCerrar={() => {}}>
        {!guardando && <Entrada aria-label="Nombre" autoFocus={enfocarElCampo} />}
        <Boton disabled={guardando} onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
        <Boton disabled={guardando} onClick={() => setGuardando(true)}>
          Guardar
        </Boton>
      </Dialogo>
      <button type="button">Después</button>
    </>
  );
}

async function abrir(propiedades: { enfocarElCampo?: boolean } = {}) {
  const usuario = userEvent.setup();
  render(<PantallaConDialogo {...propiedades} />);
  await usuario.click(screen.getByRole('button', { name: 'Abrir' }));
  return { usuario, dialogo: screen.getByRole('dialog', { name: 'Editar' }) };
}

const boton = (name: string) => screen.getByRole('button', { name });
const campo = () => screen.getByRole('textbox', { name: 'Nombre' });

describe('el foco del Dialogo', () => {
  it('al abrir entra al diálogo', async () => {
    const { dialogo } = await abrir();

    expect(document.activeElement).toBe(dialogo);
  });

  it('al abrir respeta el campo con autoFocus', async () => {
    await abrir({ enfocarElCampo: true });

    expect(document.activeElement).toBe(campo());
  });

  it('Tab da la vuelta adentro del diálogo', async () => {
    const { usuario } = await abrir();
    const recorrido: (Element | null)[] = [];

    for (let vez = 0; vez < 4; vez += 1) {
      await usuario.tab();
      recorrido.push(document.activeElement);
    }

    expect(recorrido).toEqual([campo(), boton('Cancelar'), boton('Guardar'), campo()]);
  });

  it('Shift+Tab da la vuelta adentro del diálogo', async () => {
    const { usuario } = await abrir();
    const recorrido: (Element | null)[] = [];

    for (let vez = 0; vez < 4; vez += 1) {
      await usuario.tab({ shift: true });
      recorrido.push(document.activeElement);
    }

    expect(recorrido).toEqual([boton('Guardar'), boton('Cancelar'), campo(), boton('Guardar')]);
  });

  it('sin nada habilitado, el foco queda en el diálogo con Tab, Shift+Tab y un clic en el fondo', async () => {
    const { usuario, dialogo } = await abrir();

    await usuario.click(boton('Guardar'));

    await waitFor(() => expect(document.activeElement).toBe(dialogo));
    await usuario.tab();
    expect(document.activeElement).toBe(dialogo);
    await usuario.tab({ shift: true });
    expect(document.activeElement).toBe(dialogo);
    await usuario.click(dialogo.parentElement!);
    expect(document.activeElement).toBe(dialogo);
  });

  it('al cerrar vuelve al botón que lo abrió', async () => {
    const { usuario } = await abrir({ enfocarElCampo: true });

    await usuario.click(boton('Cancelar'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(boton('Abrir'));
  });

  it('adentro de una ventana, Tab y Shift+Tab no llegan a la cruz', async () => {
    const usuario = userEvent.setup();
    render(
      <Ventana etiqueta="Ficha" alCerrar={() => {}} encabezado={<h2>Ficha</h2>}>
        <Dialogo titulo="Editar" abierto alCerrar={() => {}}>
          <Boton>Guardar</Boton>
        </Dialogo>
      </Ventana>,
    );
    const recorrido: (Element | null)[] = [];

    await usuario.tab();
    recorrido.push(document.activeElement);
    await usuario.tab();
    recorrido.push(document.activeElement);
    await usuario.tab({ shift: true });
    recorrido.push(document.activeElement);

    expect(recorrido).toEqual([boton('Guardar'), boton('Guardar'), boton('Guardar')]);
  });

  it('la lista de horas y el buscador siguen andando con teclado y mouse', async () => {
    const usuario = userEvent.setup();
    function Formulario() {
      const [hora, setHora] = useState('');
      const [profesor, setProfesor] = useState(0);
      return (
        <Dialogo titulo="Editar" abierto alCerrar={() => {}}>
          <SelectorDeHora etiqueta="Empieza" valor={hora} alCambiar={setHora} />
          <BuscadorDeOpciones
            etiqueta="Profesor"
            opciones={[{ valor: 1, texto: 'Erik Zapata' }]}
            valor={profesor}
            textoDelValor=""
            alElegir={setProfesor}
          />
        </Dialogo>
      );
    }
    render(<Formulario />);
    const horas = screen.getByRole('combobox', { name: 'Empieza' });
    const profesores = screen.getByRole('combobox', { name: 'Profesor' });

    await usuario.click(horas);
    await usuario.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(horas).toHaveValue('08:00');
    await usuario.click(screen.getByRole('button', { name: 'Elegir el horario (Empieza)' }));
    await usuario.click(screen.getByRole('option', { name: '09:15' }));
    expect(horas).toHaveValue('09:15');
    expect(document.activeElement).toBe(horas);

    await usuario.tab();
    expect(document.activeElement).toBe(profesores);
    await usuario.keyboard('eri');
    await usuario.click(screen.getByRole('option', { name: 'Erik Zapata' }));
    expect(profesores).toHaveValue('Erik Zapata');
  });
});
