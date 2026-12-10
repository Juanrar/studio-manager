import { describe, expect, it } from 'vitest';
import { formatearPesosCortos } from '../formato.ts';

describe('formatearPesosCortos', () => {
  it('abrevia miles con k y millones con M, con un decimal y sin espacios', () => {
    expect([16300, 2435000, 45000, 1000000, 450, 0].map(formatearPesosCortos)).toEqual([
      '$16,3k',
      '$2,4M',
      '$45k',
      '$1M',
      '$450',
      '$0',
    ]);
  });
});
