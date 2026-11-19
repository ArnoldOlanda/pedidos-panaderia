# Feature: insumos-inventario

> **Estado al abrir**: trackeando, rama `feat/insumos-inventario` (apilada sobre `feat/produccion-lotes` → `feat/catalogo-permanente` → `feat/operacion-del-negocio` → `feat/buyer-account` → `feat/secure-auth`, todas sin mergear). Cubre **F5** del plan `ecommerce-pasteleria-plan` de Engram.

Los insumos dejan de ser una lista con un precio escrito a mano: el negocio **compra** al proveedor, el stock es **real** (lo comprado menos lo consumido) y el **costo fluye** a la receta y al precio del producto.

## Por qué

Hoy `ingredients.purchasePrice` es un número que alguien escribe a mano, y editarlo **no recalcula nada**: la receta sigue con su costo viejo y el producto sigue con su precio viejo. El insumo es, en la práctica, una nota con un número.

Con stock real, el negocio compra harina, el stock de la harina baja, la producción consume lo que usa, y el costo del pan sale de lo que se pagó — no de un número que alguien escribe en un formulario.

## Specs

- **S1 — El encargo**: *"deberiamos manejar modulos de insumos, produccion (fechas de vencmientos de tortas, queques,etc)"*. El plan lo acota: *"F5 — Insumos con inventario: compras a proveedor, stock real de insumos, costo que fluye a la receta y al precio sugerido (hoy `purchasePrice` es manual)"*, y *"Se apoya en F3"*.
- **S2 — Las compras se registran**: el negocio registra una compra al proveedor: **qué insumo**, **cuánto** (en su unidad de compra), **a qué precio** (por su unidad de compra), **cuándo** y **a quién** (el proveedor, opcional).
- **S3 — La compra actualiza el precio del insumo**: el precio del insumo pasa a ser **el último pagado**. El staff lo puede corregir a mano después (sigue siendo editable), pero la compra es la fuente de la verdad del costo.
- **S4 — El stock es real**: el stock de un insumo es **lo comprado menos lo consumido**. Se **calcula**, no se guarda: una columna de stock es una columna que termina mintiendo.
- **S5 — Producir consume insumos**: registrar un lote de producción consume los insumos de la receta (la cantidad de la receta × las unidades del lote). El consumo queda registrado: sin registro, el stock no puede volver atrás.
- **S6 — Sin stock no hay lote**: si a un insumo le falta stock, el lote **no se crea** y el pedido de producción se rechaza con un mensaje que dice **qué insumo** y **cuánto falta**. No se consume nada a medias.
- **S7 — El costo fluye a la receta y al precio**: cuando el precio de un insumo cambia, las recetas que lo usan **se recalculan** (costo de insumos, IGV, mano de obra, costo final) y los **productos de esas recetas se reprecian**. El catálogo y el panel cuentan la misma historia.
- **S8 — El control de stock es opt-in por insumo**: un insumo con control de stock tiene stock real y se consume al producir; uno sin control se usa como hoy (su precio cuenta, su stock no).
- **S9 — Borrar un lote devuelve los insumos**: el consumo se borra con el lote, así que el stock vuelve. Un lote mal registrado se corrige sin dejar el inventario desbalanceado.
- **S10 — El panel de insumos**: el negocio ve el stock de cada insumo, sus compras (fecha, proveedor, cantidad, precio) y registra una compra nueva.
- **S11 — Los permisos**: registrar compras es del **personal** (dueño o empleado); el `BUYER` no ve ni toca el inventario.
- **S12 — Sin merge, sin push, sin deploy**: *"el sistema esta en produccion es mas un ambiente de 'staging' que aun nadie lo esta usando, por ende no hay premura de hacer deploy"* → esta entrega **no** se mergea, **no** se pushea y **no** se despliega.
- **S13 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, specs unitarias con repos mockeados **más** un e2e con `curl` contra el Postgres local, mensajes al usuario en español **neutral sin voseo**, código e identificadores en inglés, newline final en todos los archivos. Conventional Commits, merges `--no-ff`, sin atribución de IA.

## Decisiones de diseño (derivadas de S1-S11)

- **D1 — Dos tablas, no un contador**: `ingredient_purchases` (lo que se compró) y `ingredient_consumptions` (lo que consumió cada lote). El stock no es una columna: es `Σ compras − Σ consumos`.
- **D2 — Todo en unidades de uso**: las compras se registran en la **unidad de compra** del insumo ("3 KG a S/ 6.50 el KG") y el backend las guarda en **unidades de uso** (3000 g a 0.00217 el g). Así el stock y el consumo de la receta hablan el mismo idioma.
- **D3 — El control de stock es opt-in** (`ingredients.stockTracked`, default `false`): sin él, el insumo tiene precio pero no stock, y la producción no consume nada de él. Igual que el control de stock del producto (D4 de `catalogo-permanente`).
- **D4 — El precio del insumo es el último pagado**: la compra escribe `ingredients.purchasePrice` (por su unidad de compra, que es como lo lee el panel). El `PATCH /ingredients/:id` lo puede corregir a mano.
- **D5 — El costo fluye en cadena**: compra → `ingredient.purchasePrice` → costo de las recetas que lo usan → `recipes.totalCost`/`suggestedPrice` → `products.price` (el mismo camino que ya usa `repriceByRecipe`).
- **D6 — La fórmula del costo vive en un archivo compartido**: `src/modules/recipes/costing.ts` (funciones puras: `calculateCost`, `applyPriceToProducts`). La usan las recetas y el inventario: **una** fórmula, dos módulos que la llaman.
- **D7 — El consumo es un pool, no un FIFO por compra**: el stock de un insumo es un fondo común: lo que se consume sale de lo comprado, sin adjudicarlo por precio. El costo de lo consumido se calcula con el **precio actual** del insumo (el último pagado), que es lo que el modelo de precio ya usaba.
- **D8 — Producir y consumir son una transacción**: el lote y sus consumos se escriben juntos o no se escriben. Si a un insumo le falta stock, no hay lote y no hay consumo (S6).
- **D9 — Borrar un lote devuelve los insumos**: `ingredient_consumptions.batchId` tiene `ON DELETE CASCADE`: el consumo se va con el lote y el stock vuelve solo (S9).
- **D10 — El módulo `inventory` no importa a nadie**: usa repos (`Ingredient`, `Recipe`, `RecipeIngredient`, `Product`) y las funciones puras compartidas. Así el grafo de módulos no tiene ciclos: `products → production → inventory` y `recipes → products`.
- **D11 — La compra se registra con las unidades del insumo**: el DTO pide la cantidad y el precio en la **unidad de compra**; el backend convierte con `conversionFactor` (el mismo factor que ya usa el cálculo del costo).
- **D12 — Las compras no se borran**: son el historial del costo. Si el insumo se elimina, sus compras se van con él (`ON DELETE CASCADE`): el insumo ya no existe, su historial tampoco tiene a quién pertenecer.

## Contrato de API

### Columnas

**`ingredient_purchases`** (migración `Inventory`):

| Columna | Tipo | Detalle |
|---|---|---|
| `id` | uuid PK | |
| `ingredientId` | uuid NOT NULL | FK a `ingredients`, `ON DELETE CASCADE` |
| `quantity` | float NOT NULL | unidades **de uso** compradas |
| `unitPrice` | float NOT NULL | precio por unidad **de uso** pagado |
| `purchasedAt` | timestamptz NOT NULL | cuando se compró |
| `supplier` | varchar(150) NULL | el proveedor, opcional |
| `createdById` | uuid NOT NULL | quién la registró |
| `createdAt` | timestamptz NOT NULL | |

Índice `IDX_ingredient_purchases_ingredientId`.

**`ingredient_consumptions`** (misma migración):

| Columna | Tipo | Detalle |
|---|---|---|
| `id` | uuid PK | |
| `batchId` | uuid NOT NULL | FK a `production_batches`, `ON DELETE CASCADE` |
| `ingredientId` | uuid NOT NULL | FK a `ingredients`, `ON DELETE CASCADE` |
| `quantity` | float NOT NULL | unidades **de uso** consumidas |

Índices `IDX_ingredient_consumptions_batchId` e `IDX_ingredient_consumptions_ingredientId`.

**`ingredients`** (misma migración): se agrega `stockTracked` boolean NOT NULL default `false`.

### Rutas

| Método | Ruta | Cuerpo / query | Respuesta | Reglas |
|---|---|---|---|---|
| POST | `/ingredients/:id/purchases` | `{quantity, unitPrice, purchasedAt?, supplier?}` | `201 Purchase` | staff: la cantidad y el precio en la **unidad de compra** del insumo; actualiza el precio del insumo y reprecia las recetas y los productos que lo usan |
| GET | `/ingredients/:id/purchases` | – | `200 Purchase[]` | staff: las compras del insumo, la más reciente primero |
| GET | `/ingredients` | – | `200 Ingredient[]` | staff: **agrega** `stockTracked` y `available` (`null` = sin control de stock) |

### Formas

**Compra** (`Purchase`):

```json
{
  "id": "…", "ingredientId": "…", "ingredientName": "Harina",
  "quantity": 3000, "unitPrice": 0.0021666666666666666,
  "purchasedAt": "2026-11-19T00:00:00.000Z", "supplier": "Molinos del Sur",
  "createdById": "…", "createdAt": "…"
}
```

**Insumo** (en `GET /ingredients`): `stockTracked: boolean` y `available: number | null` (unidades de uso; `null` = sin control de stock).

## Tareas

- [ ] **T1** — Tracker + rama `feat/insumos-inventario` + espejo Engram — Spec: S1-S13 — route: inline — commit: pendiente
- [ ] **T2** — Migración `Inventory`: `ingredient_purchases`, `ingredient_consumptions`, `ingredients.stockTracked` + las entidades y su registro en `app.module.ts` y `data-source.ts` + el archivo compartido `costing.ts` — Spec: S2, S4 — route: inline — commit: pendiente
- [ ] **T3** — API del inventario: registrar compra (actualiza el precio del insumo, recalcula las recetas y reprecia sus productos), listar compras y el stock en la lista de insumos — Spec: S2, S3, S4, S7, S8, S10, S11 — route: inline — commit: pendiente
- [ ] **T4** — El consumo en la producción: registrar un lote consume los insumos de la receta; sin stock no hay lote; borrar el lote devuelve los insumos — Spec: S5, S6, S9 — route: inline — commit: pendiente
- [ ] **T5** — Frontend: el panel de insumos muestra el stock y las compras, registra una compra y enciende o apaga el control de stock — Spec: S10, S11 — route: subagente — commit: pendiente
- [ ] **T6** — Verificación: suite completa, `tsc --noEmit` del API, typecheck y build del web, migración aplicada (y revertida) contra el Postgres local y e2e con `curl` (compra que actualiza el precio y reprecia el producto, stock que baja al producir, producción sin stock rechazada, lote borrado que devuelve los insumos, `BUYER` sin acceso) — Spec: S13 — route: inline — commit: pendiente
- [ ] **T7** — Cierre: este tracker cerrado y espejo Engram actualizado — Spec: S12, S13 — route: inline — commit: pendiente

## Log

### L1 — 2026-11-19 — pedido del usuario (verbatim)

> "vamos con f5"

> "ahora si arranca en modo yolo"

El encargo de F5 viene de la dirección que el usuario dio en palabras el 2026-11-18 (Engram: `pedidos-panaderia/ecommerce-pasteleria-direccion`):

> "deberiamos manejar modulos de insumos, produccion (fechas de vencmientos de tortas, queques,etc)"

> "lo que se quiere es pasar a un modelo de negocio eccomerce para pasterelria ya no un sistema de pedidos para un curso de pasteleria"

### L2 — 2026-11-19 — el hueco que F5 viene a tapar

Antes de escribir una línea se comprobó el comportamiento actual: **editar el precio de un insumo no recalcula nada**. `IngredientsService.update` escribe `purchasePrice` y nada más: las recetas conservan su `totalCost` viejo y los productos su `price` viejo. O sea, hoy el "costo de insumos" de la receta es una foto del momento en que se escribió la receta, no el costo de hoy. F5 no sólo agrega stock: **hace que el costo fluya**, que es la mitad de su promesa ("costo que fluye a la receta y al precio sugerido (hoy `purchasePrice` es manual)").

### L3 — 2026-11-19 — decisiones que el plan no fijaba, y cómo se resolvieron

El plan definía F5 en una línea. Cuatro decisiones sin responder, resueltas así (todas reversibles):

1. **¿El stock es universal u opt-in?** → **opt-in por insumo** (`ingredients.stockTracked`): no todos los insumos se cuentan (una pizca de sal no se pesa), y encender el control sin una compra inicial dejaría la producción bloqueada.
2. **¿El consumo sale por precio (FIFO de compras) o de un pool?** → **pool**: el stock de un insumo es lo comprado menos lo consumido, sin adjudicar por precio. El costo de lo consumido se calcula con el precio actual del insumo (el último pagado), que es el modelo de precio que el sistema ya tenía.
3. **¿El consumo es automático al producir o manual?** → **automático al registrar el lote**: es lo que hace que el stock sea real, y es lo que el plan quiere al decir que F5 "se apoya en F3".
4. **¿La compra reprecia los productos al instante?** → **sí**: la compra escribe el precio del insumo, las recetas que lo usan se recalculan y sus productos se reprecian en la misma operación. Si se hiciera después, el catálogo mostraría un precio viejo entre la compra y el recalculo.

### L4 — 2026-11-19 — el grafo de módulos (por qué existe `inventory`)

`recipes → products → production` ya estaba en el repo. F5 mete `inventory` en medio, y lo natural sería que el inventario recalcule las recetas (llamar a `RecipesService`) y que la producción consuma del inventario (llamar a `InventoryService`): eso cerraba un **ciclo** (`inventory → recipes → products → production → inventory`).

Se evitó de dos maneras, y las dos están en las decisiones:

- **El inventario no llama a las recetas**: recalcula con las repos (`Recipe`, `RecipeIngredient`, `Product`) y con las **funciones puras compartidas** de `costing.ts` (la fórmula del costo y la del repricing viven en un archivo, no en dos servicios).
- **La fórmula vive en un archivo, no en un servicio**: `src/modules/recipes/costing.ts` es un módulo de datos, no de Nest: importarlo no crea una dependencia de módulos.

El resultado: `inventory` no importa a nadie y el grafo queda acíclico.
