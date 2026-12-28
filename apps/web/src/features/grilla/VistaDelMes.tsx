import { diaSemanaIso, sumarDias, type Clase } from '@studio/shared';
import { colorDeNombre, superficie } from '../../components/ui/index.tsx';
import { abreviaturaDelDia, nombreDelDia } from '../../lib/formato.ts';

const POR_DIA = 4;

const cantidad = (n: number) => (n === 0 ? 'sin clases' : n === 1 ? '1 clase' : `${n} clases`);

export function VistaDelMes({
  semanas,
  mes,
  clases,
  hoy,
  alElegirDia,
}: {
  semanas: string[];
  mes: string;
  clases: Clase[];
  hoy: string;
  alElegirDia: (fecha: string) => void;
}) {
  return (
    <div className={`${superficie} flex min-h-full flex-col overflow-hidden`}>
      <div className="grid flex-none grid-cols-7 border-b border-borde">
        {[1, 2, 3, 4, 5, 6, 7].map((dia) => (
          <div key={dia} aria-hidden="true" className="py-2 text-center text-apagado">
            {abreviaturaDelDia(dia)}
          </div>
        ))}
      </div>
      <div className="grid flex-1 grid-cols-7" style={{ gridTemplateRows: `repeat(${semanas.length}, minmax(112px, 1fr))` }}>
        {semanas.flatMap((lunes) =>
          [0, 1, 2, 3, 4, 5, 6].map((desplazamiento) => {
            const fecha = sumarDias(lunes, desplazamiento);
            const delDia = clases.filter((clase) => clase.fecha === fecha);
            const numero = Number(fecha.slice(8));
            const esDelMes = fecha.slice(0, 7) === mes;
            const gris = esDelMes ? 'text-apagado' : 'text-tenue';
            return (
              <button
                key={fecha}
                type="button"
                aria-label={`${nombreDelDia(diaSemanaIso(fecha))} ${numero}, ${cantidad(delDia.length)}`}
                onClick={() => alElegirDia(fecha)}
                className={`se-aprieta @container flex min-w-0 flex-col gap-0.5 overflow-hidden border-borde p-1.5 text-left max-md:p-1 ${desplazamiento < 6 ? 'border-r' : ''} ${
                  lunes === semanas.at(-1) ? '' : 'border-b'
                } ${esDelMes ? 'hover:bg-elevado' : 'bg-fondo hover:bg-resalte'}`}
              >
                <span
                  className={`mb-0.5 grid h-5 min-w-5 place-items-center self-start rounded-full px-1 text-xs ${
                    fecha === hoy ? 'bg-green-700 font-semibold text-white' : 'text-tenue'
                  }`}
                >
                  {numero}
                </span>
                <ul className="flex min-w-0 flex-col gap-0.5 @max-[60px]:flex-row @max-[60px]:flex-wrap">
                  {delDia.slice(0, POR_DIA).map((clase) => {
                    const color = colorDeNombre(clase.estilo);
                    const cancelada = clase.estado === 'cancelada';
                    return (
                      <li
                        key={clase.id}
                        className={`flex items-center gap-1.5 truncate text-[11px] ${cancelada ? `line-through ${gris}` : ''}`}
                        style={cancelada ? undefined : { color: `color-mix(in oklab, ${color} 55%, black)` }}
                      >
                        <span
                          aria-hidden="true"
                          className={`size-1.5 flex-none rounded-full ${cancelada ? 'border border-current' : ''}`}
                          style={cancelada ? undefined : { backgroundColor: color }}
                        />
                        <span className={`hidden tabular-nums @min-[60px]:inline ${gris}`}>{clase.horaInicio}</span>{' '}
                        <span className="hidden truncate @min-[120px]:inline">{clase.estilo}</span>
                      </li>
                    );
                  })}
                  {delDia.length > POR_DIA && <li className={`text-[11px] whitespace-nowrap @max-[60px]:basis-full @min-[60px]:pl-3 ${gris}`}>{delDia.length - POR_DIA} más</li>}
                </ul>
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
