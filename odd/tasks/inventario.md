# Feature: inventario

> **Objetivo**: la pantalla donde el dueño mira **cuánto hay de cada insumo**, **cuánto le falta**, **cuánto vale eso** y **qué hay que comprar hoy**; y el fin del interruptor de control de stock: **todo insumo se controla siempre**.
> **Estado**: **CERRADA** el 2026-11-21 (API 56 suites / 673 tests, e2e 31/31, migración aplicada/revertida/reaplicada).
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
| **T1** | S1-S10 | Tracker de la feature | inline | `0760266` |
| **T2** | S6, S9 | Migración: `minStock` y el fin de `stockTracked`; entidad y DTO del insumo | inline | `8905913` |
| **T3** | S2, S3, S5, S7 | `InventoryService`: stock, valorización, sugerencia de mínimo y "qué hay que comprar"; `GET /inventory` y `PATCH /inventory/ingredients/:id` (sólo dueño) | inline | `83fe89e` |
| **T4** | S6 | La producción bloquea sin stock, con el mensaje del insumo y lo que falta | inline | `83fe89e` (mismo archivo que T3) |
| **T5** | S7, S8 | Web: `lib/inventory.ts`, `hooks/use-inventory.ts` y la sección `/admin/inventory` | inline | `5264e8a` |
| **T6** | S5, S8 | Web: "qué hay que comprar" prellena el formulario de compra | inline | `5264e8a` (misma unidad que T5) |
| **T4-web** | S6 | Web: el fin del interruptor de stock en los insumos | inline | `805ae16` |
| **T7** | S1-S10 | Verificación: suite del API, `tsc`, prettier, typecheck + build del web, migración aplicada/revertida/reaplicada, e2e con `curl`, capturas | inline | `229f324` (el aviso del stock corto) y `89a9bd4` (formato) |
| **T8** | S1-S10 | Cierre: tracker, espejo en Engram y memoria | inline | (este commit) |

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

1. **Las unidades**: el `stock` y el `minStock` hablan en **unidades de uso** (gramos, mililitros); los precios hablan en **unidades de compra** (el precio del insumo ya era por unidad de compra, como en `costing.ts`). Por eso el valor del stock es `(stock ÷ factor) × purchasePrice` y el mínimo se escribe en la unidad de compra (el dueño piensa en "2 kg") y viaja en unidades de uso.
2. **La sugerencia del mínimo** se calcula en el backend: consumo promedio de los últimos 30 días ÷ 30 × 7 días de cobertura, redondeado hacia arriba a la unidad de compra y devuelto en unidades de uso. Es un número **derivado**: la sugerencia no se guarda y no pisa el mínimo del dueño (que vive en `ingredients.minStock`).
3. **La cantidad sugerida de compra** es `mínimo × 2 − stock` (unidades de uso), convertida a la unidad de compra y redondeada hacia arriba; el precio propuesto es el último pagado por unidad de compra.
4. **El mínimo es del dueño**: `PATCH /inventory/ingredients/:id` es `OWNER` only (403 al empleado) y la UI muestra el control sólo con `canManageInventory` (permiso nuevo, `true` sólo para el dueño). El equipo lee el inventario con `canManageCatalog`.
5. **El fin de `stockTracked`**: la columna se borra; `available` pasa de `number | null` a `number`; `InventoryService.consume` ya no se salta ningún insumo, así que **la producción se bloquea** cuando falta stock (un insumo sin compras tiene stock 0). El mensaje sigue siendo "No hay stock de X: faltan N unidad".
6. **El prellenado de la compra**: el diálogo de compra ya existente acepta un prop opcional `initialLines`; la página del inventario lo abre con las líneas de la sugerencia (cantidad y precio en unidad de compra). Sin el prop, el diálogo se abre vacío como siempre.
7. **El aviso de stock corto** vive en la fila de la tabla (triángulo + stock en rojo), no sólo en la tarjeta móvil.

### L5 — 2026-11-21 — entregado

- **API** (`8905913`, `83fe89e`, `89a9bd4`): migración `1700000022000-Inventory` (`ingredients.minStock` + se borra `ingredients.stockTracked`), `InventoryService.overview()` y `setMinStock()`, `InventoryController` (`GET /inventory` para el equipo, `PATCH /inventory/ingredients/:id` sólo del dueño), el permiso `canManageInventory` (sólo dueño) en `auth-context.ts`, `stockOf` sin `null`, `consume` sin excepciones, y `available: number` en los insumos.
- **Web** (`805ae16`, `5264e8a`, `229f324`): `lib/inventory.ts`, `hooks/use-inventory.ts` (`inventoryKeys`, `useInventory`, `useSetMinStock`), la sección **Inventario** del panel (`/admin/inventory`, entrada en el rail con `canManageCatalog`), `MinStockEditor` (el mínimo en unidad de compra, con el botón de "usar el mínimo sugerido"), la lista **"qué hay que comprar"** con el botón **Registrar compra de lo que falta** que abre el diálogo de compra con las líneas escritas, el `prop initialLines` del diálogo, y el fin del interruptor de stock en los insumos (se borró `ingredient-stock-actions.tsx` y sus usos).

### L6 — 2026-11-21 — verificación observada

- **Suite del API**: **56 suites / 673 tests** en verde (antes 54/652). `tsc --noEmit` en 0. `prettier --check` en verde sobre los archivos de la feature.
- **Web**: `npm run typecheck` y `npm run build` en 0.
- **Migración**: aplicada, **revertida** y **reaplicada** contra el Postgres local (127.0.0.1:5433/pedidos): con `minStock` presente y `stockTracked` ausente; al revertir, `stockTracked` vuelve (en `false`) y `minStock` se va; al reaplicar, `minStock` vuelve en 0 para los dos insumos de la base.
- **e2e contra la API real** (`pedidos-api/.atl/e2e-inventario.mjs`, **31 comprobaciones en verde**): el inventario responde 200 con `items`, `totalValue`, `lowStockCount` y `purchaseSuggestion`; un insumo recién creado tiene stock 0; una compra mueve el stock (2000 g, 2 kg, valor 8); el dueño pone el mínimo (3000) y el insumo queda por debajo; la sugerencia dice 4 kg a 4; el mínimo sugerido es 0 sin consumo; el empleado lee (200) pero no escribe (403); el comprador recibe 403; un mínimo negativo es 400 y no cambia lo guardado; **la producción se rechaza** con "No hay stock de …: faltan 500 G"; y la base local quedó como estaba (mismas filas antes y después).
- **Differential check**: el e2e de P1 (`pedidos-api/.atl/e2e-compras.mjs`) sigue **22/22 en verde** contra el código nuevo: la compra como documento, el total derivado, el proveedor, el 409 del proveedor con compras y el 400 del insumo repetido no se movieron.
- **Capturas**: la sección de inventario (con la alerta del insumo por debajo del mínimo) y el diálogo de compra prellenado con la línea de la sugerencia.

### L7 — 2026-11-21 — lo que sigue

- **P3 (merma, ajustes y FIFO)**: el libro de movimientos, la merma, el ajuste por conteo físico (**sólo del dueño**) y el costo FIFO por precio de compra (que **no** cambia el precio de venta: alimenta el informe de costo real y la valorización).
- Sin merge, sin push, sin deploy: siguen siendo decisiones del usuario.
