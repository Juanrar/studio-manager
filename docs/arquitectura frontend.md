# Arquitectura del frontend

Ubicación: `apps/web`. Panel interno para el personal del estudio, detrás de un login.

## Stack

| Pieza | Elección | Motivo |
|---|---|---|
| Build | Vite | No hace falta Next.js: no hay SEO, páginas públicas ni render en servidor |
| UI | React + TypeScript | |
| Rutas | React Router | Suficiente para unas diez pantallas. TanStack Router da más tipado pero necesita un plugin de generación de código |
| Datos del servidor | TanStack Query | Caché, recarga después de guardar, estados de carga y error |
| Formularios | React Hook Form + Zod | Usa los esquemas de `packages/shared`, los mismos que valida la API |
| Estilos | Tailwind CSS 4 | Con componentes propios chicos en `components/ui`. No se usa shadcn/ui: su CLI es interactivo y la app es casi toda tablas, formularios y diálogos. La app es solo clara y su aspecto sigue a Ajustes de macOS: fondo gris muy claro, superficies blancas y casi sin bordes, con la fuente Inter empaquetada. Los colores y las decisiones están en [tema-claro.md](features/tema-claro.md) |
| Tests | Vitest + Testing Library + MSW | MSW simula la API a nivel de red. Una prueba de punta a punta con Playwright recorre el flujo real contra la API |

## Estructura de carpetas

```
apps/web/
├── src/
│   ├── features/              # misma división que los módulos del backend
│   │   ├── auth/
│   │   ├── alumnos/
│   │   │   ├── api.ts         # hooks de TanStack Query para este módulo
│   │   │   ├── AlumnosPage.tsx
│   │   │   ├── AlumnoForm.tsx
│   │   │   └── test/          # los tests de la feature, aparte del código
│   │   │       ├── alumnos.test.tsx
│   │   │       └── ficha.test.tsx
│   │   └── ...
│   ├── components/ui/         # componentes genéricos sin lógica de negocio
│   ├── lib/
│   │   ├── api.ts             # cliente HTTP y ErrorDeApi
│   │   └── formato.ts         # pesos, fechas y porcentajes como texto
│   ├── rutas.tsx              # árbol de rutas
│   ├── App.tsx
│   └── main.tsx
├── test/                      # servidor MSW y helpers de render
└── package.json
```

## Reglas

- **Toda llamada a la API pasa por `lib/api.ts`.** Los componentes no hacen `fetch` directo. Cada feature expone sus hooks en su `api.ts`.
- **Los errores de la API llegan como `ErrorDeApi`** con `status`, `mensaje` y `detalles`. Los formularios muestran `detalles` en cada campo y el resto como aviso.
- **`components/ui` no importa nada de `features/`.**
- **Los colores salen de las variables de `index.css`** (`bg-panel`, `text-tenue`, `border-borde`), no de la paleta de Tailwind, salvo los estados: verde, rojo y ámbar.
- **Las reglas de negocio viven en el backend.** El frontend valida formato con los esquemas compartidos, no reglas como "el pack está vencido": esas llegan como 422 y se muestran.
- **Montos, fechas y porcentajes se muestran solo con `lib/formato.ts`.** El dinero es entero y se muestra como `$9.600`; los porcentajes vienen en puntos básicos y se muestran como `52,5%`.
- **Las cuentas con días salen de `@studio/shared`** (`hoyEnEstudio`, `sumarDias`, `lunesDe`, `diaSemanaIso`, `sumarMeses`, `periodoDe`, `edadEn`). `lib/formato.ts` solo pasa a texto y no reexporta fechas.
- **La sesión viaja en la cookie.** El frontend no guarda tokens. Quién está logueado sale de `GET /api/auth/yo`. Un 401 de cualquier pedido vacía la sesión en `lib/query.ts` y lleva al login; una pantalla no maneja el 401 por su cuenta.
- **En desarrollo, Vite hace de proxy de `/api` a la API** en el puerto 3000, así la cookie es del mismo origen.

## Piezas

Todas salen de `components/ui/index.tsx`. Una pantalla no arma su propio botón, interruptor, buscador ni lista. Ya miden 40 px y usan letra de 16 px en el teléfono (menos de 768 px): una pantalla no agrega `max-md:h-10`.

| Para | Pieza |
|---|---|
| Acción con texto | `Boton` (`primario`, `secundario`, `peligro`). Un enlace que se ve como botón usa `claseDeBoton` |
| Acción solo con ícono | `BotonIcono` |
| Campo de un formulario | `Campo` con `Entrada`, `Selector` o `AreaDeTexto`; `SelectorDeHora`, `BuscadorDeOpciones` |
| Buscar en un listado | `Buscador` |
| Filtro "Mostrar…" que se prende y apaga | `Interruptor`. `Casilla` queda para marcar algo dentro de un formulario |
| Elegir una entre dos o tres vistas | `Segmentado` |
| Secciones de una pantalla | `Pestanas` |
| Encabezado y cuerpo de una pantalla | `Pagina`, o `PaginaDeListado` para un listado con buscador. Un avatar va en `imagen`, no dentro de `titulo` |
| Datos en filas | `Tabla` con `Fila`, `Celda` y `CeldaDeAcciones`; `FilaConEnlace` y `EnlaceDeFila` si la fila abre una ficha |
| Lista sin datos | `Vacio` |
| Esperando datos | `Cargando` |
| Error o confirmación | `Aviso` |
| Decir qué se hizo y ofrecer "Deshacer" | `AvisoDeCambio`, abajo de la pantalla. Se va a los 8 segundos |
| Color de un estilo de danza | `colorDeEstilo` de `lib/colorDeEstilo.ts`. Un estilo nuevo se agrega ahí con un color que no se repita |
| Teléfono, email o alias en una ficha | `FilaDeContacto`, dentro de un `ul` |
| Estado o etiqueta corta de un dato | `Insignia`. Un texto largo se parte solo |
| Tarea corta que interrumpe | `Dialogo` con `PieDeDialogo` |
| Ficha sobre un listado | `Ventana` |
| Editor al lado de lo que se tocó | `Flotante` |
| Bloque blanco sobre el fondo | la clase `superficie` |
| Algo que se toca y no es `Boton` | la clase `se-aprieta` |

`Tabla` con `enRenglones` muestra cada fila como un renglón cuando no entra en su lugar: la primera celda es el título, las demás van debajo y las acciones quedan a la vista. Las filas se escriben con `Fila`, no con `<tr>`. `etiqueta` es el texto que va delante de un dato que no se entiende solo.

`enRenglones` recibe el corte: los rem de ancho que la tabla necesita para verse como tabla. Sin número son 27. Los que hay son 27, 41, 46.5, 56 y 58.

Props que la acompañan:

- `accionAlLado`: la última celda queda a la derecha del título en vez de debajo. Para una sola acción con un texto corto, en una lista larga.
- `ajustada`: como tabla, parte los textos y achica el relleno para no desplazarse de costado.

Una tabla `incrustada` en renglones compensa sola el relleno de su panel.

```tsx
<Tabla enRenglones={41} columnas={['Pack', 'Clases', 'Precio', '']}>
  <Fila key={pack.id}>
    <Celda>{pack.nombre}</Celda>
    <Celda etiqueta="Clases">{pack.cantidadClases}</Celda>
    <Celda>{formatearPesos(pack.precio)}</Celda>
    <CeldaDeAcciones>
      <Boton variante="secundario">Editar</Boton>
    </CeldaDeAcciones>
  </Fila>
</Tabla>
```

`PieDeDialogo` va al final del formulario de un `Dialogo`. Queda a la vista mientras el contenido se desplaza.

```tsx
<Dialogo titulo="Nuevo pack" abierto alCerrar={salvoMientrasGuarda(crear.isPending, alTerminar)}>
  <form className="flex flex-col gap-3">
    <Campo etiqueta="Nombre">{(id) => <Entrada id={id} />}</Campo>
    <PieDeDialogo>
      <Boton variante="secundario" onClick={alTerminar}>Cancelar</Boton>
      <Boton type="submit">Guardar</Boton>
    </PieDeDialogo>
  </form>
</Dialogo>
```

`Segmentado` son botones con `aria-pressed` dentro de un grupo con nombre. Se recorre con Tab o con las flechas.

```tsx
<Segmentado etiqueta="Vista" opciones={VISTAS} elegida={vista} alElegir={elegirVista} />
```

`Vacio` dice qué pasa en `titulo` y qué hacer en el contenido o en `accion`. Dentro de algo blanco lleva `incrustado`.

```tsx
<Vacio titulo="Todavía no hay packs" accion={<Boton onClick={crear}>Nuevo pack</Boton>}>
  Creá el primero para poder cobrarlo.
</Vacio>
```

`PieDeDialogo`, `Fila`, `Segmentado` y `Vacio` son las piezas nuevas. `Cargando` no cambia de uso: no escribe nada durante los primeros 300 ms y reserva un renglón.

```tsx
{packs.isPending && <Cargando />}
```

### Movimiento

La curva es `ease-out` y las duraciones están en `index.css`. `prefers-reduced-motion` se resuelve ahí, en un solo bloque: apaga los desplazamientos y deja los fundidos. Una pantalla no escribe `motion-safe:` ni `motion-reduce:` para una transición. Un `@keyframes` nuevo se suma a ese bloque.

## Tests

- Cada pantalla tiene tests de integración con Testing Library: se renderiza la app con el router en una ruta, MSW responde como la API y el test interactúa como un usuario (escribe, hace clic, lee lo que aparece).
- Los handlers de MSW devuelven la misma forma que la API real, tipada con los tipos de `packages/shared`.
- No se testean componentes de `components/ui` por separado: los cubren las pantallas.
