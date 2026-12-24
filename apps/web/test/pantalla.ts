import { vi } from 'vitest';

const avisos = new Set<() => void>();

export function simularPantallaAngosta(angosta: boolean) {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: angosta,
    media: consulta,
    addEventListener: (_evento: string, avisar: () => void) => avisos.add(avisar),
    removeEventListener: (_evento: string, avisar: () => void) => avisos.delete(avisar),
  }));
  for (const avisar of avisos) avisar();
}
