import { vi } from 'vitest';

export function simularPantallaAngosta(angosta: boolean) {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: angosta,
    media: consulta,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}
