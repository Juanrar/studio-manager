export function Escala({ barras, linea }: { barras: string; linea?: string }) {
  return (
    <div className="mb-1 flex flex-wrap justify-between gap-x-4 text-xs tabular-nums text-apagado">
      <p className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-sm bg-acento/50" />
        <span>{barras}</span>
      </p>
      {linea !== undefined && (
        <p className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0.5 w-3 bg-texto" />
          <span>{linea}</span>
        </p>
      )}
    </div>
  );
}

export function Eje({ marcas }: { marcas: readonly { texto: string; soloAncha?: boolean }[] }) {
  return (
    <div aria-hidden="true" className="mt-1 flex text-[11px] tabular-nums text-apagado">
      {marcas.map((marca, indice) => (
        <span key={indice} className={`flex min-w-0 flex-1 justify-center whitespace-nowrap ${marca.soloAncha ? 'max-xl:invisible' : ''}`}>
          {marca.texto}
        </span>
      ))}
    </div>
  );
}
