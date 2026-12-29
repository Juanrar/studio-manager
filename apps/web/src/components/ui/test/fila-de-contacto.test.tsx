import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Boton, FilaDeContacto } from '../index.tsx';

describe('FilaDeContacto', () => {
  it('muestra la etiqueta, el dato y su acción, y sin dato dice que está vacío y no ofrece la acción', () => {
    render(
      <ul>
        <FilaDeContacto icono="telefono" etiqueta="Teléfono" valor="11 5555-0101" accion={<Boton>Llamar</Boton>} />
        <FilaDeContacto icono="correo" etiqueta="Email" valor={null} accion={<Boton>Copiar</Boton>} />
      </ul>,
    );

    expect(screen.getAllByRole('listitem').map((fila) => fila.textContent)).toEqual(['Teléfono11 5555-0101Llamar', 'EmailVacío']);
  });
});
