import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { simularPantallaAngosta } from './pantalla.ts';
import { servidor } from './servidor.ts';

beforeAll(() => servidor.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => simularPantallaAngosta(false));
afterEach(() => {
  cleanup();
  servidor.resetHandlers();
});
afterAll(() => servidor.close());
