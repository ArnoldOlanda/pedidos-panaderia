# Feature: merma-ajustes-fifo

> **Objetivo**: saber **cuánto se perdió**, **qué dice el conteo físico** y **cuánto cuesta de verdad** lo que se produjo y lo que quedó: la merma (de insumos y de lotes), el ajuste por conteo general y el **costo FIFO**.
> **Rama**: `feat/merma-ajustes-fifo`, apilada sobre `feat/inventario` → `feat/compras` → … → `feat/secure-auth` (todas sin mergear).
> **Estado**: **CERRADA** el 2026-11-21 (API 57 suites / 705 tests, e2e 42/42, migración aplicada/revertida/reaplicada con el backfill probado).
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las trece entregas anteriores).
> **Runner**: API `jest`; el web **no tiene runner de tests** (typecheck + build + capturas + e2e con `curl`).

## Por qué

El stock que muestra P2 es *compras − consumos*: un número correcto pero que no sabe por qué baja. La merma (lo que se rompió o se venció), el conteo físico (cuál es el stock real) y el costo real (lo que se pagó de verdad por lo que salió) son tres cosas que el negocio necesita y que el modelo actual no tiene.

El plan de compras e inventario tiene tres fases. **Esta es la tercera**:

| Fase | Qué es | Estado |
|---|---|---|
| **P1 — Compras** | la cabecera de compra con N líneas, el catálogo de proveedores y la pantalla de compras | CERRADA (`464c104`, `ddef1bf`, `d412670`) |
| **P2 — Inventario** | pantalla de inventario con stock mínimo, alertas, valor del stock y "qué hay que comprar"; y el fin del interruptor de control de stock | CERRADA (`8905913`, `83fe89e`, `5264e8a`, `d2ae53d`) |
| **P3 — Merma, ajustes y FIFO** | libro de movimientos, merma, ajuste por conteo físico y el costo FIFO por precio de compra | **este tracker** |

## Specs

- **S1 — El encargo**: *"dale"* (seguir con lo último de Engram: P3 del plan de compras e inventario).
- **S2 — Qué cambia con el FIFO**: el **costo del consumo** de la producción pasa a ser FIFO (lo que se pagó de verdad por lo que salió) y la **valoración del stock** pasa a ser FIFO. **El precio de venta no se toca**: las recetas siguen costeando a `purchasePrice` (último pagado) y los productos siguen igual. El FIFO alimenta **el informe de costo real y la valorización**.
- **S3 — El libro de movimientos**: **todos** los movimientos de stock (compra, consumo, merma, ajuste) en una lectura unificada, con filtros por **tipo**, **insumo** y **rango de fechas**. Es una **lectura sobre las filas que ya existen** (compras, consumos, mermas, ajustes), no una tabla nueva que pueda mentir: no hay dos verdades del stock.
- **S4 — Merma de insumo**: cantidad, **motivo** (roto, derrame, vencido, otro) y nota opcional. La merma **sale de la bodega**: toma del FIFO como un consumo y por lo tanto tiene **costo real**. Sólo del dueño.
- **S5 — Merma de lote de producción**: el dueño da de baja **unidades de un lote** (se echaron a perder o vencieron). Las unidades salen del lote (no se pueden vender) y el lote queda con **costo real perdido** en el informe; **los insumos NO vuelven al stock** (ya se usaron en el horneado: devolverlos sería inventar compras). Sólo del dueño.
- **S6 — Ajuste por conteo físico (inventario general)**: una pantalla donde el dueño cuenta **todos** los insumos de una vez (o los que quiera) y el sistema calcula la **diferencia** de cada uno contra el stock del sistema y registra un **ajuste** por insumo. Motivo: "Conteo físico". Sólo del dueño.
- **S7 — El FIFO por lotes de compra**: cada compra deja un **remanente** (`ingredient_purchases.remainingQuantity`); el consumo y la merma toman **del lote más viejo al más nuevo**; el costo que se guarda es el **promedio ponderado** de los lotes tomados (`ingredient_consumptions.unitCost`). Un ajuste **negativo** (el sistema tenía más que el conteo) también toma del FIFO; uno **positivo** (sobró material) **no entra a la cola FIFO**: se valúa al precio actual y se consume el último.
- **S8 — El backfill de la historia**: al aplicar la migración, las compras y los consumos viejos **se reparten FIFO**: cada consumo viejo recibe su costo real y cada compra vieja su remanente. Sin esto la bodega parecería vacía y el costo real de la historia sería cero.
- **S9 — Contrato de API**:

  | Método | Ruta | Body | Respuesta | Estados |
  |---|---|---|---|---|
  | GET | `/inventory/movements` | – (`type`, `ingredientId`, `from`, `to`) | `200 MovementView[]` | 401, 403 |
  | POST | `/inventory/waste` | `{ingredientId, quantity, reason, notes?}` | `201 WasteView` | 400, 401, **403**, 404 |
  | POST | `/inventory/counts` | `{countedAt?, notes?, lines: [{ingredientId, countedQuantity}]}` | `201 CountView` | 400, 401, **403**, 404 |
  | GET | `/inventory/counts` | – | `200 CountView[]` | 401, 403 |
  | POST | `/production/batches/:id/waste` | `{quantity, reason, notes?}` | `201 BatchWasteView` | 400, 401, **403**, 404 |
  | GET | `/production/costs` | – | `200 CostReportRow[]` | 401, 403 |
  | GET | `/inventory` | – | `200 InventoryView` (+ `fifoValue` por insumo y `totalFifoValue`) | 401, 403 |

  ```ts
  interface MovementView {
    id: string;
    type: 'PURCHASE' | 'CONSUMPTION' | 'WASTE' | 'ADJUSTMENT';
    ingredientId: string;
    ingredientName: string;
    /** Con signo: entra al stock o sale de él. En unidades de uso. */
    quantity: number;
    /** El costo por unidad de uso de este movimiento. */
    unitCost: number;
    /** El dinero del movimiento. */
    totalCost: number;
    occurredAt: string;
    /** Qué lo origina: "Compra", "Producción", "Merma: roto", "Conteo físico". */
    description: string;
    /** La fila que lo produce: la compra, el lote, la merma o el ajuste. */
    referenceId: string | null;
  }
  interface WasteView {
    id: string; ingredientId: string; ingredientName: string;
    quantity: number; unitCost: number; totalCost: number;
    reason: string; notes: string | null; createdById: string; createdAt: string;
  }
  interface CountView {
    id: string; countedAt: string; notes: string | null; createdById: string; createdAt: string;
    lines: CountLineView[];
    totalDifference: number;
  }
  interface CountLineView {
    id: string; ingredientId: string; ingredientName: string;
    /** Lo que contó el dueño. */
    countedQuantity: number;
    /** Lo que decía el sistema. */
    systemQuantity: number;
    /** Contado − sistema (con signo). */
    difference: number;
    unitCost: number; totalCost: number;
  }
  interface BatchWasteView {
    id: string; batchId: string; productName: string;
    quantity: number; reason: string; notes: string | null;
    /** El costo real de las unidades dadas de baja (FIFO de sus insumos). */
    realCost: number; createdById: string; createdAt: string;
  }
  interface CostReportRow {
    productId: string; productName: string;
    batches: number; producedUnits: number; soldUnits: number;
    wastedUnits: number; availableUnits: number;
    /** El costo FIFO de todo lo que se produjo. */
    realCost: number; realCostPerUnit: number;
    /** El costo FIFO de lo vendido. */
    costOfSoldUnits: number;
    /** La plata de lo vendido (el precio snapshot del pedido). */
    revenue: number;
    /** El costo FIFO de lo que se tiró. */
    wasteCost: number;
    /** Lo que realmente quedó: revenue − costOfSoldUnits − wasteCost. */
    realMargin: number;
  }
  ```
- **S10 — La web**: la sección **Inventario** gana el **valor a FIFO** (junto al de último pagado), el botón **Registrar merma**, el **conteo físico** (diálogo con todos los insumos, uno por línea) y el **libro de movimientos** (con filtros por tipo, insumo y fechas). La **producción** gana la **merma de lote** (dar de baja unidades de un lote). Y una pantalla nueva con el **informe de costo real**.
- **S11 — Permisos**: el **equipo** lee el libro de movimientos, el conteo y el informe de costo real; **sólo el dueño** registra mermas, conteos y ajustes.
- **S12 — Reglas del repo**: *specs unitarias con repos mockeados* **más** un **e2e con `curl`** contra el Postgres local; código e identificadores en **inglés**; copy de UI en **español neutral** (sin voseo); **Conventional Commits** sin atribución de IA; **sin merge, sin push, sin deploy**.

## Tasks

| ID | Specs | Qué | Ruta | Commit |
|---|---|---|---|---|
| **T1** | S1-S12 | Tracker de la feature | inline | `a10e69f` |
| **T2** | S7, S8 | Migración: `remainingQuantity`, `unitCost`, tablas de merma, conteo y merma de lote, y el **backfill FIFO** de la historia | inline | `4774944` |
| **T3** | S4, S6, S7 | `InventoryService`: el reparto FIFO, la merma de insumo, el ajuste por conteo y la valoración FIFO | inline | `3a17c67` |
| **T4** | S3, S9 | API: el libro de movimientos, la merma, el conteo y el fin del ajuste | inline | `032c6ee` |
| **T5** | S5 | La merma de lote: las unidades salen del lote y el costo real se pierde | inline | `f3a5f68` (junto con T6) |
| **T6** | S2 | El informe de costo real y el valor FIFO en el inventario | inline | `f3a5f68` (junto con T5) |
| **T7** | S10, S11 | Web: inventario con valor FIFO, merma, conteo físico y libro de movimientos | inline | `37af866` (junto con T8) |
| **T8** | S5, S10 | Web: merma de lote e informe de costo real | inline | `37af866` (junto con T7) |
| **T9** | S1-S12 | Verificación: suite del API, `tsc`, prettier, typecheck + build del web, migración aplicada/revertida/reaplicada con backfill probado, e2e con `curl`, capturas | inline | `53681e4`, `cf84c86`, `deb7540` |
| **T10** | S1-S12 | Cierre: tracker, espejo en Engram y memoria | inline | (este commit) |

## Log

### L1 — 2026-11-21 — el encargo

> "dale"

Contexto: lo último de Engram era **P3** del plan de compras e inventario, con P2 (inventario) cerrada el mismo día.

### L2 — 2026-11-21 — las decisiones que faltaban (preguntadas y respondidas por el usuario)

1. **Alcance del FIFO**: *"Costo real + valoración"* — el consumo de la producción se costea FIFO **y** el stock del inventario se valora a FIFO. El precio de venta no se toca.
2. **Libro de movimientos**: *"Todos los movimientos"* — compra, consumo, merma y ajuste, con filtro por tipo y por insumo.
3. **Conteo físico**: *"Inventario general"* — el dueño cuenta todos los insumos de una vez y el sistema ajusta la diferencia de cada uno.
4. **Merma**: *"Insumos y lotes"* — además de los insumos, se puede dar de baja un lote de producción.

### L3 — 2026-11-21 — decisiones que ya venían de antes (no se vuelven a preguntar)

- La **merma y el ajuste son sólo del dueño**; las compras y el registro de producción son del equipo.
- El **precio de venta no cambia** con el FIFO (las recetas siguen costeando a último pagado).
- Sin merge, sin push, sin deploy: siguen siendo decisiones del usuario.

### L4 — 2026-11-21 — diseño

1. **El stock es una cola de lotes**: cada compra deja un **lote** (`ingredient_purchases.remainingQuantity`) y el consumo, la merma y un ajuste negativo toman **del lote más viejo al más nuevo** (`takeFromLots`, con `FOR UPDATE` sobre los lotes). El costo que se guarda es el **promedio ponderado** de los lotes tomados (`ingredient_consumptions.unitCost`).
2. **El libro de movimientos es una lectura, no una tabla**: el ledger (`GET /inventory/movements`) une las compras, los consumos, las mermas y los ajustes que ya existen. No hay dos verdades del stock que puedan discrepar, y no hizo falta backfill para el ledger.
3. **El backfill de la historia** (en la migración, en PL/pgSQL): las compras y los consumos viejos se reparten FIFO; cada consumo viejo recibe su costo real y cada compra vieja su remanente. **Probado de verdad**: con una historia de 2 lotes y 1 consumo, el consumo tomó del lote más viejo (0.0002) y su remanente quedó en 1500 de 3000.
4. **Un ajuste positivo** (el conteo encontró material de más) **no entra a la cola FIFO**: se valúa al precio de hoy y es lo último que sale de la bodega. Un ajuste **negativo** sí toma del FIFO, como un consumo.
5. **La merma de lote no devuelve los insumos**: ya estaban horneados. Lo que se registra es la **pérdida**: las unidades salen del lote (`available` baja) y el `realCost` de esas unidades es el costo FIFO de sus insumos.
6. **El informe de costo real** (`GET /production/costs`) es **por producto**: unidades producidas, vendidas, desperdiciadas y disponibles; el costo FIFO de todo lo producido, el de lo vendido, la plata de lo vendido (el precio snapshot del pedido), el costo de lo desperdiciado y el **margen real** (ingresos − costo de lo vendido − costo de lo desperdiciado).
7. **El precio de venta no se toca**: las recetas siguen costeando a `purchasePrice` (último pagado); el FIFO sólo alimenta el costo real y la valoración. En el panel el inventario muestra **las dos** valoraciones (FIFO como titular, último pagado debajo).
8. **Las cantidades se escriben en la unidad de compra** (2 kg) en los diálogos de la web (merma, conteo, mínimo) y el backend convierte a unidades de uso.

### L5 — 2026-11-21 — entregado

- **API** (`4774944`, `3a17c67`, `032c6ee`, `f3a5f68`): migración `1700000023000-WasteCountsFifo` (columnas `remainingQuantity` y `unitCost`, tablas `ingredient_wastes`, `inventory_counts`, `ingredient_adjustments`, `production_batch_wastes`, y el backfill FIFO en PL/pgSQL); `InventoryService` con `takeFromLots` (el reparto FIFO), `waste()`, `count()`, `listCounts()`, `movements()`, `fifoValueOf()` y `batchRealCosts()`; `InventoryController` con `GET /inventory/movements`, `GET|POST /inventory/counts` y `POST /inventory/waste` (los dos últimos, sólo del dueño); `ProductionService.writeOffBatch()` y `costReport()` con sus rutas (`POST /production/batches/:id/waste` sólo del dueño, `GET /production/costs`); la compra deja su lote entero en la bodega; `GET /inventory` gana `fifoValue` por insumo y `totalFifoValue`.
- **Web** (`37af866`, `deb7540`): `lib/inventory.ts` y `lib/production.ts` con los tipos y las llamadas nuevas; `hooks/use-inventory.ts` (`useMovements`, `useCreateWaste`, `useCounts`, `useCreateCount`) y `hooks/use-production.ts` (`useWriteOffBatch`, `useCostReport`); en Inventario: el **valor a FIFO**, los botones **Registrar merma** y **Conteo físico** (sólo el dueño), los diálogos de merma y de conteo, y el **libro de movimientos** con filtros por tipo, insumo y días; en el diálogo de producción, la acción **dar de baja unidades**; y la pantalla nueva **Costo real** (`/admin/costs`, entrada en el rail).

### L6 — 2026-11-21 — verificación observada

- **Suite del API**: **57 suites / 705 tests** en verde (antes 57/687). `tsc --noEmit` en 0. `prettier --check` en verde sobre los archivos de la feature.
- **Web**: `npm run typecheck` y `npm run build` en 0.
- **Migración**: aplicada, **revertida** y **reaplicada** contra el Postgres local, con el **backfill probado de verdad**: se insertó un consumo de 1500 g contra dos lotes (3000 g a 0.0002 y 2000 g a 0.002) y, tras aplicar, el consumo llevaba `unitCost` 0.0002 (el lote más viejo) y el remanente de ese lote quedó en 1500 mientras el otro seguía en 2000. Al revertir, las columnas y las tablas desaparecieron sin tocar los datos; al reaplicar, los mismos números volvieron a salir.
- **e2e contra la API real** (`pedidos-api/.atl/e2e-merma-fifo.mjs`, **42 comprobaciones en verde**): dos compras a precios distintos dejan dos lotes y el `fifoValue` es la suma de los dos a sus propios precios; un lote de producción toma del **lote más viejo** (costo 0.005, no el 0.01 del lote nuevo ni el 0.02 del precio del día) y el `fifoValue` baja exactamente lo consumido al precio de ese lote; el libro muestra compras, consumo (con cantidad negativa), merma y ajuste, y se filtra por tipo y por insumo; la merma baja el stock, el empleado recibe 403 y una merma mayor que el stock es 400; el conteo devuelve la diferencia, corrige el stock y aparece en el libro como ajuste; la baja de un lote baja su `available`, trae un `realCost` mayor que cero y el empleado recibe 403; el informe de costo real trae la fila del producto con `producedUnits`, `wastedUnits`, `realCost` y `realCostPerUnit`; y la base local quedó como estaba (mismas filas en 15 tablas).
- **Capturas**: la pantalla de Inventario con el valor FIFO, los dos botones del dueño y el libro de movimientos con sus signos, y la pantalla de Costo real.
- **Lo que el e2e no cubrió** (queda para el futuro): el filtro por rango de fechas del libro (cubierto por spec unitaria) y el ajuste positivo por conteo (cubierto por spec unitaria).

### L7 — 2026-11-21 — lo que sigue

- El plan de compras e inventario queda **cerrado** (P1 compras, P2 inventario, P3 merma, ajustes y FIFO).
- Sin merge, sin push, sin deploy: siguen siendo decisiones del usuario.
