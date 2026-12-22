import { describe, expect, it } from 'vitest';
import { patronContiene } from '../postgres.ts';

describe('patronContiene', () => {
  it('rodea el texto con % y escapa el % y el _ que escribió el usuario', () => {
    expect(patronContiene('50%_')).toBe('%50\\%\\_%');
  });

  it('escapa la barra invertida para que no escape al carácter siguiente', () => {
    expect(patronContiene('a\\_')).toBe('%a\\\\\\_%');
  });

  it('deja igual un texto sin comodines', () => {
    expect(patronContiene('García')).toBe('%García%');
  });
});
