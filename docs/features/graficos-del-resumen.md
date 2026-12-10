# Gráficos animados en el resumen de liquidaciones

**Estado:** en curso  
**Depende de:** solapas-de-liquidaciones  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan; en `/liquidaciones`, solapa Resumen, el gráfico de actividad diaria se arma con una animación y "Ingresos del mes" muestra una dona por medio de pago con la lista de medios debajo.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [el índice de features](index.md). Trabajá una tarea por vez y marcá cada checkbox recién cuando su verificación pasa.

**Referencia:** la variante A del prototipo, en la rama `prototipo/graficos-del-resumen` (commit `39dcc31`, fuera de main). Se ve con `pnpm dev` en `/liquidaciones?variante=A&demo=1`. El estudio la eligió el 2026-12-10 entre tres variantes, a partir de un tablero de un club de pádel. Probó también una curva suave para la actividad diaria y prefirió la línea recta de siempre, con animación.

## Para qué

La tabla de ingresos por medio obliga a comparar montos a ojo. La dona muestra de un vistazo qué parte entra por cada medio. La animación hace que el tablero se lea en orden: primero las barras, después la línea.

## Qué no se hace

- **Curva suave en la actividad diaria.** Se probó y el estudio prefirió la línea recta.
- **Torta llena o dona en partes.** Fueron las variantes B y C.
- **Animación al pasar de mes.** Se anima al montar el gráfico; si el componente no se remonta, no se repite.

## Pantalla

### Actividad diaria

El gráfico no cambia de forma. Al montarse, las barras crecen desde abajo una tras otra (20 ms entre una y la siguiente, 700 ms cada una) y la línea de lo cobrado se dibuja de izquierda a derecha en 1400 ms, empezando a los 400 ms. Lo mismo vale para `Barras`, que comparte el dibujo. Con `prefers-reduced-motion: reduce` no hay animación.

### Ingresos del mes

- Título "Ingresos del mes", igual que hoy.
- Una dona de hasta `max-w-56`, centrada. Una porción por medio con total mayor a 0, en este orden y color, con variables de `index.css`:

  | Medio | Color |
  |---|---|
  | efectivo | `--color-serie-verde` |
  | transferencia | `--color-acento` |
  | mercado_pago | `--color-serie-ambar` |
  | otro | `--color-apagado` |

- En el centro, "Total" y el total en pesos cortos (`$16,3k`, `$2,4M`). Al pasar el mouse por una porción, el centro muestra su medio, su monto corto y su porcentaje, y las demás porciones se atenúan.
- Cada porción tiene nombre accesible `<Medio>: <monto>, <porcentaje>`, por ejemplo `Efectivo: $9.600, 59%`.
- Al montarse, la dona se completa en círculo en 1100 ms. Con `prefers-reduced-motion: reduce` aparece entera.
- Los colores `--color-serie-verde` y `--color-serie-ambar` se agregaron a `@theme` en esta feature: `main` no tenía verde ni ámbar como variables. La revisión de la tarea 2 lo encontró.
- Cada porcentaje se redondea por separado, así que la lista puede sumar 99% o 101%.
- Debajo, una lista con un renglón por medio: punto del color, nombre, "· N pagos" ("1 pago" en singular), monto en pesos y porcentaje redondeado.
- Sin cobros en el mes: en lugar de la dona y la lista, "No hubo cobros en este mes.".

## Tareas

### Tarea 1: animar el armado de los gráficos de barras

- [x] Test: la línea tiene `pathLength="1"` y la clase `grafico-trazo`, y cada barra la clase `grafico-barra`.
- [x] Implementación en `components/ui/Graficos.tsx` y las animaciones en `index.css`.

Commit `fdae87b`.

### Tarea 2: componente `Dona`

En `components/ui/Graficos.tsx`, exportado desde `components/ui/index.tsx`. Recibe `etiqueta`, `porciones: { nombre: string; valor: number; color: string }[]`, `textoMonto` y `textoMontoCorto`. Dibuja en SVG propio, sin biblioteca: un círculo por porción con `stroke-dasharray`, y una máscara que se barre para la animación. `formatearPesosCortos` va en `lib/formato.ts`.

Cambios al plan, hechos al implementar:

- Son dos funciones para escribir montos y no una. El nombre accesible de cada porción lleva el monto entero (`Efectivo: $9.600, 59%`) y el centro el monto corto (`$16,3k`). Recibe los formatos como funciones, como `BarrasConLinea` con `textoLinea`, para que la dona no dependa de que los montos sean pesos.
- El centro tiene `role="status"`, así un lector de pantalla anuncia el cambio al pasar el mouse y el test lo encuentra por rol.
- El id de la máscara sale de `useId`. Con un id fijo, dos donas en la misma página usarían la máscara de la primera. Hay un test para eso.
- En Node 22, `Intl` en `es-AR` con `notation: 'compact'` escribe `16,3 K` con K mayúscula y espacio, y `450,0` con decimal sobrante. `formatearPesosCortos` usa `minimumFractionDigits: 0`, quita los espacios y pasa la K a minúscula.

- [x] Test: con tres porciones dibuja tres porciones con su nombre accesible y su porcentaje, y el centro dice "Total" y el total corto.
- [x] Test: al pasar el mouse por una porción, el centro muestra su nombre, su monto y su porcentaje; al salir vuelve al total.
- [x] Test: `formatearPesosCortos` da `$16,3k` para 16300 y `$2,4M` para 2435000.

### Tarea 3: "Ingresos del mes" con la dona

En `features/liquidaciones/ResumenDelMes.tsx`. Reemplaza la tabla.

Cambios al plan, hechos al implementar:

- Sale también el total grande que estaba arriba de la tabla: el total ya está en el centro de la dona y en el indicador "Ingresos cobrados".
- `porcentajeDe` pasó de `Graficos.tsx` a `lib/formato.ts`, porque la lista tiene que mostrar el mismo porcentaje que la dona.
- La lista lleva `aria-label` "Ingresos por medio de pago", igual que la dona, para que el test la encuentre por rol.

- [x] Test: el panel muestra la dona con una porción por medio con cobros y la lista con nombre, pagos, monto y porcentaje.
- [x] Test: un medio con un solo pago dice "1 pago".
- [x] Test: sin cobros muestra "No hubo cobros en este mes." y no dibuja la dona.

## Tests

| Test | Qué cambio lo rompería |
|---|---|
| `graficos.test.tsx`, línea fina de `BarrasConLinea` | Sacar `pathLength` o las clases de animación |
| `graficos.test.tsx`, `Dona` con tres porciones | Calcular mal el porcentaje o el total, o perder el nombre accesible |
| `graficos.test.tsx`, `Dona` al pasar el mouse | Que el centro no cambie con la porción elegida |
| `graficos.test.tsx`, `Dona` con su propia máscara | Volver a un id de máscara fijo |
| `formato.test.ts`, `formatearPesosCortos` | Cambiar el formato corto o dejar espacios |
| `tablero.test.tsx`, ingresos con la dona | Volver a la tabla o perder la lista |
| `tablero.test.tsx`, "1 pago" | Dejar el plural fijo |
| `tablero.test.tsx`, sin cobros | Dibujar una dona vacía |

## Verificación final

- `pnpm test` y `pnpm typecheck` en todo el repositorio.
- Skill `verify` con `pnpm mirar "/liquidaciones?periodo=:periodo"`.
