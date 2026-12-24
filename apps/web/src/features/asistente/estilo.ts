import type { CSSProperties } from 'react';

export const ACENTO_OSCURO = 'color-mix(in oklab, var(--color-acento) 80%, black)';
export const DEGRADE: CSSProperties = { background: `linear-gradient(135deg, var(--color-acento), ${ACENTO_OSCURO})` };
