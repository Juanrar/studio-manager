# Ficha del alumno en el teléfono

**Estado:** en curso  
**Depende de:** resumen-del-alumno, menu-lateral-en-el-telefono, tema-claro  
**Listo cuando:** `pnpm test` y `pnpm typecheck` pasan, y a 390 px la ficha del alumno se lee entera, sin columnas encimadas ni desplazamiento horizontal de la ventana.

> **Para el agente:** leé primero [CLAUDE.md](../../CLAUDE.md) y [docs/entorno/web.md](../entorno/web.md).

## Qué cambia

A 390 px, el Resumen usa tres columnas de ancho fijo y el gráfico "Mes a mes" dos. Se enciman, y el nombre se corta porque comparte la fila con "Registrar pago".

- **Ventana:** en el teléfono (menos de 768 px) ocupa casi toda la pantalla, con 8 px de margen y menos relleno interno. En pantallas anchas no cambia.
- **Encabezado:** el nombre usa la fila entera. "Registrar pago" pasa abajo, a lo ancho.
- **Resumen:** Contacto, Actividad y "Toma clases con" van en una sola columna; los indicadores, de a dos.
- **Mes a mes:** el gráfico ocupa el ancho y el detalle del mes va debajo. Los 12 meses tienen que poder leerse y tocarse: si no entran, se desplaza el gráfico dentro de su recuadro, no la ventana, y arranca mostrando el mes más reciente.
- **Pestañas:** las cuatro se alcanzan a 390 px. Actividad, Datos y Pagos se leen sin desplazar la ventana a lo ancho. La tabla de Pagos puede desplazarse dentro de su recuadro.

## Restricciones

- A 1024 px o más la ficha queda como está. Entre 768 y 1023 px no se encima nada.
- Mismos datos y mismas acciones en las dos versiones, y el mismo orden al navegar con Tab que el que se ve.
- La distribución sale del CSS (`md:`, `lg:`), salvo que haga falta otra cosa.
- `Ventana` y `Pestanas` son de `components/ui`: sus cambios no pueden alterar la ficha del profesor ni Liquidaciones.

## Tests

jsdom no calcula distribución, así que las medidas van en Chromium.

| Test | Qué cambio lo rompería |
|---|---|
| Los tests actuales de `ficha.test.tsx` y `resumen.test.tsx` | Perder un dato o una acción al reordenar |
| En el teléfono "Cerrar" va antes de "Registrar pago" al recorrer con Tab, y al ensanchar la pantalla el foco sigue en el mismo botón | Cambiar el orden solo con CSS, o volver a montar el botón al cruzar el ancho |

## Tarea 1: la ficha a 390 px

- [x] Medir en Chromium la ficha a 390 px antes del cambio y anotar qué se desborda.

  Medido antes, a 390 px:

  - El cuerpo de la ventana medía 600 px en un lugar de 342 y se desplazaba a lo ancho.
  - En Resumen se encimaban las tres columnas (26 pares de textos con datos comunes, 40 con datos largos) y el gráfico "Mes a mes" quedaba en 0 px de ancho.
  - El encabezado cortaba el nombre, y la pestaña Pagos quedaba fuera de la vista.
  - Datos pisaba el teléfono con "WhatsApp" y "Nacimiento" con "Alta".
  - A 768 px se encimaban los indicadores de Actividad. A 1024 px, con un estilo largo, la insignia pisaba "Suele venir".
- [x] Encabezado, `Ventana` y pestañas.
- [x] Resumen y "Mes a mes".
- [x] Actividad, Datos y Pagos.
- [x] Medir a 360, 390, 768, 1024 y 1280 px, con datos comunes y con un nombre largo, cuatro profesores y 12 meses con compras: la ventana no se desplaza a lo ancho y ningún texto se encima.
- [x] `pnpm mirar /alumnos/:alumno /alumnos/:alumno-sin-pack` a 390 y a 1280 px, sin errores.

## Verificación

- [x] `pnpm --filter @studio/web test` y `pnpm typecheck` pasan.
- [x] Las capturas a 390 px muestran la ficha entera y a 1280 px está igual que antes.
