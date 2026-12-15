import { Aviso, Pagina } from './ui/index.tsx';

export function ErrorDePantalla() {
  return (
    <Pagina titulo="No se pudo mostrar esta pantalla">
      <Aviso>Algo falló al dibujar esta pantalla. Probá recargar la página o elegí otra en el menú.</Aviso>
    </Pagina>
  );
}
