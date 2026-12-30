import { colorDeNombre } from '../components/ui/index.tsx';

const COLORES_DE_ESTILO = new Map([
  ['bachata', '#3e63dd'],
  ['clasico', '#00a2c7'],
  ['contemporaneo', '#d6409f'],
  ['dancehall', '#d9a400'],
  ['folklore', '#30a46c'],
  ['heels', '#8e4ec6'],
  ['hiphop', '#978365'],
  ['jazz', '#0090ff'],
  ['reggaeton', '#73a300'],
  ['salsa', '#e5484d'],
  ['stretching', '#f76b15'],
  ['tango', '#8c1d40'],
  ['urbano', '#5f6b7a'],
]);

const claveDeEstilo = (estilo: string) =>
  estilo
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export function colorDeEstilo(estilo: string): string {
  return COLORES_DE_ESTILO.get(claveDeEstilo(estilo)) ?? colorDeNombre(estilo);
}
