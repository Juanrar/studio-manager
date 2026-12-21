const HORA_TIPEADA = /^(\d|[01]\d|2[0-3])(?::([0-5]\d))?$/;

export const HORA_MAL_ESCRITA = 'Escribí la hora como 19:00';

export function normalizarHora(tipeada: string): string | null {
  const partes = HORA_TIPEADA.exec(tipeada);
  if (partes === null) return null;
  const [, horas = '', minutos = '00'] = partes;
  return `${horas.padStart(2, '0')}:${minutos}`;
}
