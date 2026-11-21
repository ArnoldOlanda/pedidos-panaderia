# Feature: inventario

> **Objetivo**: la pantalla donde el dueño mira **cuánto hay de cada insumo**, **cuánto le falta**, **cuánto vale eso** y **qué hay que comprar hoy**; y el fin del interruptor de control de stock: **todo insumo se controla siempre**.
> **Rama**: `feat/inventario`, apilada sobre `feat/compras` → `feat/usuarios-del-negocio` → … → `feat/secure-auth` (todas sin mergear).
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las doce entregas anteriores).
> **Runner**: API `jest`; el web **no tiene runner de tests** (typecheck + build + capturas + e2e con `curl`).

## Por qué

P1 dejó la compra como documento y el catálogo de proveedores, pero el insumo sigue siendo una ficha suelta: el panel muestra el stock en la fila del insumo (o un guion, si el insumo no estaba controlado) y no hay ninguna vista del negocio que responda *"¿qué me falta comprar?"*. Cada insumo, además, tiene un interruptor para decidir si se cuenta o no, que es exactamente la decisión que el usuario ya tomó: **todos se controlan siempre**.

El plan completo que el usuario pidió ("un módulo de compras e inventario") tiene tres fases. **Esta es la segunda**:

| Fase | Qué es | Estado |
|---|---|---|
| **P1 — Compras** | la cabecera de compra con N líneas, el catálogo de proveedores y la pantalla de compras | CERRADA (`464c104`, `ddef1bf`, `d412670`) |
| **P2 — Inventario** | pantalla de inventario con stock mínimo, alertas, valor del stock y "qué hay que comprar"; y el fin del interruptor de control de stock de los insumos | **este tracker** |
| **P3 — Merma y ajustes** | libro de movimientos, merma, ajuste por conteo físico y el costo FIFO por precio de compra | pendiente |

## Specs

- **S1 — El encargo**: *"sigamos con lo ultimo de engram"*, sobre el plan que el usuario pidió antes: *"para los insumos, deberiamos manejar o tener un modulo de compras e inventario, primero definamos un plan antes de implementar esto nuevo que te estoy pidiendo"*.
- **S2 — El stock mínimo es manual, con sugerencia automática**: el dueño escribe el mínimo de cada insumo y el backend le **sugiere** uno. La sugerencia es el **consumo promedio diario de los últimos 30 días × 7 días de cobertura**, redondeada hacia arriba a la unidad de compra del insumo; **0** cuando el insumo no tuvo consumo en ese periodo. El dueño confirma o cambia: el valor guardado es el suyo, la sugerencia no pisa nada.
- **S3 — La valorización es a último pagado**: el valor de un insumo es `stock × ingredients.purchasePrice` (el **último pagado**), y el valor del inventario es la suma. El FIFO por precio de compra es de P3 y no toca el precio de venta.
- **S4 — Quién ve y quién edita**: el **equipo** (dueño y empleado) ve la pantalla de inventario; **sólo el dueño edita el stock mínimo** (mismo criterio que la merma y el ajuste de P3). La API lo exige, no sólo la UI.
- **S5 — "Qué hay que comprar"**: lista de los insumos cuyo stock está **por debajo del mínimo**, con la cantidad que repone **un lote del mínimo**: `mínimo × 2 − stock` (en unidades de uso), convertida a la unidad de compra y redondeada hacia arriba. El precio propuesto es el **último pagado en unidad de compra** (`purchasePrice × conversionFactor`). Desde esa lista se **prellena el formulario de compra** con sus líneas.
- **S6 — Fin de `ingredients.stockTracked`**: se borra la columna y el interruptor. **Todo insumo se controla siempre**: `available` deja de ser `number | null` y pasa a `number` (0 cuando no hay nada). La **producción se bloquea** si a un insumo de la receta le falta stock, y el mensaje dice **qué insumo** y **cuánto falta** (un insumo sin compras tiene stock 0 y bloquea).
- **S7 — Contrato de API**:

  | Método | Ruta | Body | Respuesta | Estados |
  |---|---|---|---|---|
  | GET | `/inventory` | – | `200 InventoryView` | 401, 403 |
  | PATCH | `/inventory/ingredients/:id` | `{minStock}` | `200 InventoryItemView` | 400, 401, **403 (no es dueño)**, 404 |

  ```ts
  interface InventoryView {
    items: InventoryItemView[];
    /** El valor del stock, a último pagado. */
    totalValue: number;
    /** Cuántos insumos están por debajo de su mínimo. */
    lowStockCount: number;
    /** Qué hay que comprar: los insumos por debajo del mínimo. */
    purchaseSuggestion: PurchaseSuggestionLine[];
  }
  interface InventoryItemView {
    id: string;
    name: string;
    usageUnit: IngredientUnit;
    purchaseUnit: IngredientUnit;
    conversionFactor: number;
    /** El último pagado, por unidad de uso. */
    purchasePrice: number;
    /** El stock en unidades de uso. */
    stock: number;
    /** El stock en la unidad de compra. */
    stockInPurchaseUnits: number;
    /** El mínimo del dueño (0 por defecto). */
    minStock: number;
    /** Lo que el backend sugiere como mínimo. */
    suggestedMinStock: number;
    /** Si el stock está por debajo del mínimo. */
    isBelowMinimum: boolean;
    /** El valor del stock de este insumo, a último pagado. */
    unitValue: number;
    /** La última compra del insumo (para el panel). */
    lastPurchasedAt: string | null;
    lastPurchasePrice: number | null;
  }
  interface PurchaseSuggestionLine {
    ingredientId: string;
    ingredientName: string;
    purchaseUnit: IngredientUnit;
    /** La cantidad a comprar, en la unidad de compra. */
    quantity: number;
    /** Lo que cuesta una unidad de compra (último pagado). */
    unitPrice: number;
    /** El stock actual, en unidades de uso. */
    currentStock: number;
    minStock: number;
  }
  ```
- **S8 — La pantalla de inventario**: sección **Inventario** en el panel (`/admin/inventory`, entrada en el rail con permiso de equipo): la lista de insumos con stock, mínimo, sugerencia, valor y la **alerta** de los que están por debajo del mínimo; el **valor total** del inventario; y la lista **"qué hay que comprar"** con el botón de **prellenar la compra**.
- **S9 — La migración**: `1700000022000-Inventory`: agrega `ingredients.minStock` (float, 0 por defecto) y **borra** `ingredients.stockTracked`. El `down` la revierte (vuelve el interruptor en `false`). Los insumos que estaban en `stockTracked = false` quedan con **stock 0** (su stock nunca se contó: no hay historia de compras ni consumos que converter).
- **S10 — Reglas del repo**: *specs unitarias con repos mockeados* **más** un **e2e con `curl`** contra el Postgres local; código e identificadores en **inglés**; copy de UI en **español neutral** (sin voseo); **Conventional Commits** sin atribución de IA; **sin merge, sin push, sin deploy**.

## Tasks

| ID | Specs | Qué | Ruta | Commit |
|---|---|---|---|---|
| **T1** | S1-S10 | Tracker de la feature | inline | `docs(odd): track the inventory feature` |
| **T2** | S6, S9 | Migración: `minStock` y el fin de `stockTracked`; entidad y DTO del insumo | inline | `feat(api): every ingredient counts its stock` |
| **T3** | S2, S3, S5, S7 | `InventoryService`: stock, valorización, sugerencia de mínimo y "qué hay que comprar"; `GET /inventory` y `PATCH /inventory/ingredients/:id` (sólo dueño) | inline | `feat(api): the inventory tells what to buy` |
| **T4** | S6 | La producción bloquea sin stock, con el mensaje del insumo y lo que falta | inline | `feat(api): production needs the stock it consumes` |
| **T5** | S7, S8 | Web: `lib/inventory.ts`, hooks y la sección `/admin/inventory` | writer (web) | `feat(web): the panel shows the inventory` |
| **T6** | S5, S8 | Web: "qué hay que comprar" prellena el formulario de compra | writer (web) | `feat(web): the inventory prefills the purchase` |
| **T7** | S1-S10 | Verificación: suite del API, `tsc`, prettier, typecheck + build del web, migración aplicada/revertida/reaplicada, e2e con `curl`, capturas | inline | (sin commit) |
| **T8** | S1-S10 | Cierre: tracker, espejo en Engram y memoria | inline | `docs(odd): close the inventory feature` |

## Log

### L1 — 2026-11-21 — el encargo

> "sigamos con lo ultimo de engram"

Contexto: lo último de Engram era **P2** del plan de compras e inventario, con P1 (compras) cerrada el mismo día.

### L2 — 2026-11-21 — las decisiones que faltaban (preguntadas y respondidas por el usuario)

1. **Mínimo stock**: *"Manual + sugerencia automática"* — el mínimo es un campo del dueño; el backend propone uno a partir del consumo promedio.
2. **Valorización**: *"Último pagado"* — el valor del stock se calcula con el precio actual del insumo (el FIFO es P3).
3. **Permisos**: *"Equipo ve, dueño edita"* — el equipo ve la pantalla de inventario; sólo el dueño edita el mínimo.
4. **Cantidad sugerida**: *"Un lote del mínimo"* — la cantidad propuesta es `mínimo × 2 − stock`.

### L3 — 2026-11-21 — decisiones que ya venían de antes (no se vuelven a preguntar)

- Los insumos **también** se controlan siempre → **la producción se bloquea** si un insumo no tiene compras (S6).
- La **corrección manual del precio** se mantiene y reprecia recetas y productos (P1).
- El **stock inicial** lo carga el dueño con compras normales: no hay carga inicial.
- La merma y el ajuste por conteo son **sólo del dueño** (P3), igual que el mínimo de S4.
- Sin merge, sin push, sin deploy: siguen siendo decisiones del usuario.

### L4 — 2026-11-21 — diseño

_(pendiente)_

### L5 — 2026-11-21 — entregado

_(pendiente)_

### L6 — 2026-11-21 — verificación observada

_(pendiente)_
