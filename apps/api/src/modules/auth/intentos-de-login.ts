import { DemasiadosIntentosError } from '../../lib/errores.ts';

const INTENTOS_PERMITIDOS = 10;
const VENTANA_MS = 15 * 60 * 1000;
const TOPE_DE_DESCONOCIDOS = 10_000;

type Cuenta = { intentos: number; venceEn: number };
type Cuentas = Map<string, Cuenta>;

export type IntentoAnotado = { descontar: () => void };

export type ContadorDeIntentos = {
  anotar: (email: string, datos: { existeElUsuario: boolean; ahora: Date }) => IntentoAnotado;
  borrar: (email: string) => void;
};

function borrarVencidas(cuentas: Cuentas, ahora: number): void {
  for (const [email, cuenta] of cuentas) {
    if (cuenta.venceEn > ahora) return;
    cuentas.delete(email);
  }
}

function borrarLaMasViejaSinBloquear(cuentas: Cuentas): boolean {
  for (const [email, cuenta] of cuentas) {
    if (cuenta.intentos < INTENTOS_PERMITIDOS) return cuentas.delete(email);
  }
  return false;
}

export function crearContadorDeIntentos({ topeDeDesconocidos = TOPE_DE_DESCONOCIDOS } = {}): ContadorDeIntentos {
  const deUsuarios: Cuentas = new Map();
  const deDesconocidos: Cuentas = new Map();

  function hayLugarParaUnDesconocido(): boolean {
    return deDesconocidos.size < topeDeDesconocidos || borrarLaMasViejaSinBloquear(deDesconocidos);
  }

  function vigente(email: string, momento: number): Cuenta | undefined {
    const guardada = deUsuarios.get(email) ?? deDesconocidos.get(email);
    if (guardada === undefined) return undefined;
    if (guardada.venceEn <= momento) {
      deUsuarios.delete(email);
      deDesconocidos.delete(email);
      return undefined;
    }
    guardada.venceEn = Math.min(guardada.venceEn, momento + VENTANA_MS);
    return guardada;
  }

  return {
    anotar(email, { existeElUsuario, ahora }) {
      const momento = ahora.getTime();
      borrarVencidas(deUsuarios, momento);
      borrarVencidas(deDesconocidos, momento);

      const guardada = vigente(email, momento);
      if (guardada !== undefined && guardada.intentos >= INTENTOS_PERMITIDOS) {
        throw new DemasiadosIntentosError(Math.ceil((guardada.venceEn - momento) / 1000));
      }

      const cuentas = existeElUsuario ? deUsuarios : deDesconocidos;
      const cuenta = guardada ?? { intentos: 0, venceEn: momento + VENTANA_MS };
      if (guardada === undefined) {
        if (!existeElUsuario && !hayLugarParaUnDesconocido()) return { descontar: () => {} };
        cuentas.set(email, cuenta);
      }
      cuenta.intentos += 1;

      return {
        descontar() {
          cuenta.intentos -= 1;
          if (cuenta.intentos > 0) return;
          for (const mapa of [deUsuarios, deDesconocidos]) {
            if (mapa.get(email) === cuenta) mapa.delete(email);
          }
        },
      };
    },

    borrar(email) {
      deUsuarios.delete(email);
      deDesconocidos.delete(email);
    },
  };
}
