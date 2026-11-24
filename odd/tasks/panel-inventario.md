# Feature: panel-inventario

> **Objetivo**: una vista de **panel** con gráficos (valor de lo guardado, insumos por debajo del mínimo y qué hay que comprar), el inventario limpio (sin valor ni "qué hay que comprar"), los movimientos con **verde lo que entra** y **rojo lo que sale**, y **fuera "Costo real"**.
> **Rama**: `feat/panel-inventario`, sobre `main`.
> **Estado**: en curso.
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las entregas anteriores).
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
| **T1** | S1-S9 | Tracker de la feature y rama `feat/panel-inventario` | inline | (primer commit) |
| **T2** | S4 | `lib/dashboard.ts`: agregaciones puras (flujo diario, valor por insumo, merma por insumo) | inline | — |
| **T3** | S4 | Componentes de gráfico en SVG (`components/dashboard/`) | inline | — |
| **T4** | S3, S4 | Página `/admin/panel`: tarjetas, gráficos y "qué hay que comprar" con el diálogo de compra | inline | — |
| **T5** | S2, S7 | Inventario: quitar valor, mínimos y "qué hay que comprar"; sin columna FIFO | inline | — |
| **T6** | S5 | Movimientos: cantidades en verde (entran) y rojo (salen) | inline | — |
| **T7** | S6, S7 | Fuera "Costo real" (página, menú, ruta) y barrido de terminología FIFO | inline | — |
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

1. **Sin dependencias nuevas**: los gráficos son **SVG a mano** (`components/dashboard/`), sin `recharts` ni otra librería: el bundle no crece y el control del color (verde/rojo) es total.
2. **El flujo diario se mide en dinero**, no en cantidad: mezclar gramos y mililitros en un mismo total no significa nada para una panadería; los soles sí. Las barras van por día, con el dinero que entró y el que salió.
3. **Una sola lectura de movimientos**: el panel pide `GET /inventory/movements` con `from = hoy − 30 días` y de ahí salen los tres gráficos (el flujo diario, la merma por insumo y el valor por insumo vía `GET /inventory`).
4. **La lista "qué hay que comprar" se muda, no se copia**: la deja el inventario y la recibe el panel con el mismo botón y el mismo diálogo de compra prellenado.
5. **`/admin/costs` responde con redirect** a `/admin/panel`: se borra la pantalla pero ningún enlace guardado queda muerto.
6. **El color de los movimientos** usa los tokens que ya existen: `text-success-foreground` (verde) y `text-destructive` (rojo).

### L4 — 2026-11-24 — lo que sigue

- Sin merge, sin push, sin deploy: siguen siendo decisiones del usuario.
