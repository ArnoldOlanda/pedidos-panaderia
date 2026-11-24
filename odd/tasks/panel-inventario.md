# Feature: panel-inventario

> **Objetivo**: una vista de **panel** con gráficos (valor de lo guardado, insumos por debajo del mínimo y qué hay que comprar), el inventario limpio (sin valor ni "qué hay que comprar"), los movimientos con **verde lo que entra** y **rojo lo que sale**, y **fuera "Costo real"**.
> **Rama**: `feat/panel-inventario`, sobre `main`.
> **Estado**: **CERRADA** el 2026-11-24 (typecheck + build del web en verde, revisión en navegador de las tres pantallas).
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las entregas anteriores; el dueño eligió entregar la rama entera de una).
> **Runner**: el web **no tiene runner de tests** (typecheck + build + revisión en navegador); el API **no cambia**.

## Por qué

El módulo de inventario mezcló tres cosas: el **estado** (qué queda de cada insumo), el **diagnóstico** (cuánto vale, qué falta, qué comprar) y la **historia** (los movimientos). El dueño leyó la primera bien y las otras dos no: *"la seccion de valor del inventario y los insumos por debajo del minimo, eso deberia ir en una vista de dashboard con graficos"*. Y el mismo día pidió menos ruido técnico: *"veo que colocaste teminologia muy tecnica para usuarios de panaderia como el FIFO"*.

El **"Costo real"** fue el caso extremo: *"el modulo de costo real no lo enteindo que hace"*. La decisión del dueño fue sacarlo del panel: el dato sigue existiendo en la base y en la API, pero el panel del equipo no lo muestra.

## Specs

- **S1 — El encargo**: *"en el modulo de inventario hay cosas que quiero que quites, la seccion de valor del inventario y los insumos por debajo del minimo, eso deberia ir en una vista de dashboard con graficos tambien lo de que hay que comprar. en la tabl de movimientos podriamos poner con texto verde las cantidades que entran y en rojo las que reducen para identificar mas rapido los ingresos/egresos de insumos., el modulo de costo real no lo enteindo que hace, y veo que colocaste teminologia muy tecnica para usuarios de panaderia como el FIFO que lo veo en algunos modulos."*
- **S2 — El inventario se queda con el estado**: de la pantalla `/admin/inventory` salen la tarjeta **"Valor del inventario"**, la tarjeta **"Insumos por debajo del mínimo"**, la sección **"Qué hay que comprar"** (con su botón de registrar compra) y el aviso de "sin alertas de stock". Quedan la lista de **insumos** (stock, mínimo, mínimo sugerido, valor a última compra, última compra, ajuste de mínimo) y la lista de **movimientos**.
- **S3 — El panel**: una vista nueva en `/admin/panel`, primera entrada del menú del admin, con permiso de equipo (`canManageCatalog`), que muestra: **las tres tarjetas** (valor de lo guardado, insumos por debajo del mínimo, qué hay que comprar), **los tres gráficos** y la **lista "qué hay que comprar"** con el botón **"Registrar compra de lo que falta"**, que abre el diálogo de compra con las líneas prellenadas (el comportamiento de P2, mudado de pantalla).
- **S4 — Los tres gráficos** (elegidos por el dueño): **entradas y salidas por día** (los últimos 30 días), **valor del stock por insumo** y **merma por insumo** (los últimos 30 días).
- **S5 — El color de los movimientos**: *"con texto verde las cantidades que entran y en rojo las que reducen"*. En la tabla y en la tarjeta móvil: la cantidad va en **verde** cuando el movimiento **entra** (cantidad positiva) y en **rojo** cuando **sale** (cantidad negativa). El signo `+`/`−` se mantiene.
- **S6 — "Costo real" fuera del panel** (decisión del dueño: *"Quitarlo del panel"*): se borra la página `/admin/costs` y su entrada del menú. La ruta `/admin/costs` **responde con un redirect** a `/admin/panel` (así ningún enlace guardado queda muerto). **El API no se toca**: `GET /production/costs` sigue existiendo y `lib/production.ts` sigue en el repo.
- **S7 — Terminología sin tecnicismos**: en las pantallas **no aparece "FIFO"**. El valor del stock se nombra **"Valor a última compra"** (el precio que se está pagando hoy) y **"Costo real de lo que hay"** (lo que lo que está en la bodega costó de verdad). El resto del copy es español de panadería, sin siglas de contabilidad ni de logística.
- **S8 — Sin cambios de API**: el panel lee lo que ya existe: `GET /inventory` (stock, valor, mínimos, sugerencia de compra) y `GET /inventory/movements` con `from` (movimientos de los últimos 30 días). Los gráficos se calculan **en el navegador**, sobre los movimientos que ya llegan.
- **S9 — Reglas del repo**: copy de UI en **español neutral (sin voseo)**; código e identificadores en **inglés**; **Conventional Commits** sin atribución de IA; **sin merge, sin push, sin deploy**.

## Tasks

| ID | Specs | Qué | Ruta | Commit |
|---|---|---|---|---|
| **T1** | S1-S9 | Tracker de la feature y rama `feat/panel-inventario` | inline | `91edc18` |
| **T2** | S4 | `lib/dashboard.ts`: agregaciones puras (flujo diario, valor por insumo, merma por insumo) | inline | `6d054e8` |
| **T3** | S4 | Componentes de gráfico en SVG (`components/dashboard/`) | inline | `6d054e8` |
| **T4** | S3, S4 | Página `/admin/panel`: tarjetas, gráficos y "qué hay que comprar" con el diálogo de compra | inline | `6d054e8` |
| **T5** | S2, S7 | Inventario: quitar valor, mínimos y "qué hay que comprar"; sin columna FIFO | inline | `c7e633e` |
| **T6** | S5 | Movimientos: cantidades en verde (entran) y rojo (salen) | inline | `c7e633e` |
| **T7** | S6, S7 | Fuera "Costo real" (página, menú, ruta) y barrido de terminología FIFO | inline | `aef457a` |
| **T8** | S1-S9 | Verificación: `tsc`, `build` del web, revisión en navegador de las tres pantallas | inline | — |
| **T9** | S1-S9 | Cierre: tracker, espejo en Engram y memoria | inline | — |

## Log

### L1 — 2026-11-24 — el encargo

> "en el modulo de inventario hay cosas que quiero que quites, la seccion de valor del inventario y los insumos por debajo del minimo, eso deberia ir en una vista de dashboard con graficos tambien lo de que hay que comprar. en la tabl de movimientos podriamos poner con texto verde las cantidades que entran y en rojo las que reducen para identificar mas rapido los ingresos/egresos de insumos., el modulo de costo real no lo enteindo que hace, y veo que colocaste teminologia muy tecnica para usuarios de panaderia como el FIFO que lo veo en algunos modulos."

### L2 — 2026-11-24 — las decisiones que faltaban (preguntadas y respondidas por el usuario)

1. **"Costo real"**: *"Quitarlo del panel"*.
2. **Dónde vive el dashboard**: *"Una pestaña nueva 'Panel'"*.
3. **La palabra FIFO**: *"Costo real de lo que hay"* — sin siglas en las pantallas.
4. **Los gráficos**: *"Entradas y salidas por día"*, *"Valor del stock por insumo"* y *"Merma por insumo"*.

### L3 — 2026-11-24 — diseño

1. **Los gráficos son el chart de shadcn** (`components/ui/chart.tsx` + `recharts`), no SVG a mano: el dueño lo pidió después de ver la primera versión (L4). El `import { cn }` del archivo del registry se repuntó a `@/lib/utils`, **sin agregar el paquete `cn`** (convención del repo).
2. **El flujo diario se mide en dinero**, no en cantidad: mezclar gramos y mililitros en un mismo total no significa nada para una panadería; los soles sí. Las barras van por día, con el dinero que entró y el que salió.
3. **Una sola lectura de movimientos**: el panel pide `GET /inventory/movements` con `from = hoy − 29 días` y de ahí salen los tres gráficos (el flujo diario, la merma por insumo y el valor por insumo vía `GET /inventory`).
4. **La lista "qué hay que comprar" se muda, no se copia**: la deja el inventario y la recibe el panel con el mismo botón y el mismo diálogo de compra prellenado.
5. **`/admin/costs` responde con redirect** a `/admin/panel`: se borra la pantalla pero ningún enlace guardado queda muerto.
6. **El color de los movimientos** usa los tokens que ya existen: `text-success-foreground` (verde) y `text-destructive` (rojo); los gráficos usan los mismos tokens (`--success-foreground`, `--destructive`, `--primary`).

### L4 — 2026-11-24 — la entrega que eligió el dueño

*"Rama entera, merge a main (como siempre)"*: los cuatro commits van en `feat/panel-inventario` y se mergean a `main` de una, como las entregas anteriores.

### L5 — 2026-11-24 — entregado

- **Web** (`6d054e8`, `aef457a`, `c7e633e`): `lib/dashboard.ts` (las tres agregaciones), `components/dashboard/daily-flow-chart.tsx` y `components/dashboard/amount-bars.tsx` (SVG y barras a mano, **sin dependencia nueva**), la página **`/admin/panel`** con sus tres tarjetas, sus tres gráficos y la lista **"qué hay que comprar"** con el diálogo de compra prellenado, la entrada **"Panel"** en el menú (primera), el **inventario** limpio (sin valor, sin mínimos, sin "qué hay que comprar", sin columna FIFO) con la columna **"Valor a última compra"**, los **movimientos en verde y en rojo**, y **"Costo real" fuera del panel** (página borrada, entrada de menú quitada, `/admin/costs` con redirect a `/admin/panel`, cliente del informe de costo borrado del web; **la API no se toca**).

### L6 — 2026-11-24 — verificación observada

- **Web**: `npm run typecheck` y `npm run build` en 0.
- **Navegador** (brave headless contra el dev server, capturas en `pedidos-web/.atl/shots/`): el **panel** muestra las tres tarjetas (valor de lo guardado S/ 103,00; 2 insumos por debajo del mínimo; 2 para comprar ≈ S/ 167,40), los **tres gráficos** con datos (barras verdes y rojas del flujo diario, valor del stock por insumo, merma por insumo) y la lista de compra; el **inventario** ya no tiene valor, mínimos ni "qué hay que comprar"; los **movimientos** salen en **verde** (`+50`, `+10,000`) y en **rojo** (`-1,000`, `-250`); el **menú** dice `Panel | Pedidos | Catálogo | Recetas | Insumos | Compras | Inventario | Usuarios` (**"Costo real" ya no está**).
- **Rutas**: `/admin/costs` responde con **redirect a `/admin/panel`** y muestra el panel; `/admin/panel` sin sesión manda a `/login`.
- **Diálogo de compra**: el botón "Registrar compra de lo que falta" abre el diálogo con las líneas de la sugerencia ya escritas (Harina 15 kg a 6,40; Huevo 102 a 0,70).
- **Base local de desarrollo**: para que las capturas tuvieran algo que mostrar se dejaron mínimos (Harina 12 kg, Huevo 80 u), cuatro compras de prueba, una merma y un lote de producción. La contraseña del dueño local (`dueno@example.com`) se volvió a poner en el valor de `.env` (`una-clave-larga-de-prueba`), que es la que el seed declara.

### L7 — 2026-11-24 — los gráficos pasan al chart de shadcn

El dueño preguntó si los gráficos eran los de shadcn y, al ver que eran a mano, pidió migrarlos (*"dale"*).

- `npx shadcn add chart` → `src/components/ui/chart.tsx` (ChartContainer, ChartTooltip, ChartLegend, ChartStyle) + **`recharts` 3.8** como dependencia.
- El archivo del registry importa `cn` del paquete `cn`: se repuntó a `@/lib/utils` y **el paquete `cn` no se instala** (convención del repo).
- `daily-flow-chart.tsx` y `amount-bars.tsx` reescritos con `BarChart`: ejes, grilla, leyenda, tooltip al pasar el mouse y el dinero al final de cada barra (`LabelList`).
- `formatAxisPrice` en `lib/format.ts`: el eje muestra "S/ 1.2k", "S/ 40" o "S/ 0.4" (con decimal por debajo de diez soles, para que dos ticks no se repitan).
- **Costo**: el bundle del web pasó de 875 kB (253 kB gzip) a **1.249 kB (366 kB gzip)**.

### L8 — 2026-11-24 — lo que sigue

- Sin merge, sin push, sin deploy: siguen siendo decisiones del usuario.
- Opcional: cargar `/admin/panel` en diferido (`lazy`) para que `recharts` no entre en el bundle de la tienda pública.
