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

- [x] **T1** — Tracker + rama `feat/insumos-inventario` + espejo Engram — Spec: S1-S13 — route: inline — commit: `483f851`
- [x] **T2** — Migración `Inventory`: `ingredient_purchases`, `ingredient_consumptions`, `ingredients.stockTracked` + las entidades y su registro en `app.module.ts` y `data-source.ts` + el archivo compartido `costing.ts` — Spec: S2, S4 — route: inline — commit: `91e5d08`
- [x] **T3** — API del inventario: registrar compra (actualiza el precio del insumo, recalcula las recetas y reprecia sus productos), listar compras y el stock en la lista de insumos — Spec: S2, S3, S4, S7, S8, S10, S11 — route: inline — commit: `61880a9`
- [x] **T4** — El consumo en la producción: registrar un lote consume los insumos de la receta; sin stock no hay lote; borrar el lote devuelve los insumos — Spec: S5, S6, S9 — route: inline — commit: `43e9937` (+ `beca451`, el bug que encontró el e2e)
- [x] **T5** — Frontend: el panel de insumos muestra el stock y las compras, registra una compra y enciende o apaga el control de stock — Spec: S10, S11 — route: subagente — commit: `2999057`
- [x] **T6** — Verificación: suite completa, `tsc --noEmit` del API, typecheck y build del web, migración aplicada (y revertida) contra el Postgres local y e2e con `curl` (compra que actualiza el precio y reprecia el producto, stock que baja al producir, producción sin stock rechazada, lote borrado que devuelve los insumos, `BUYER` sin acceso) — Spec: S13 — route: inline — commit: `chore(odd): verify the inventory delivery`
- [x] **T7** — Cierre: este tracker cerrado y espejo Engram actualizado — Spec: S12, S13 — route: inline — commit: `chore(odd): close the ingredient inventory feature`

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

### L5 — 2026-11-19 — la entrega del backend, task por task

| Tarea | Commit | Qué entró |
|---|---|---|
| T1 | `483f851` | tracker + rama `feat/insumos-inventario` |
| T2 | `91e5d08` | migración `Inventory`, las dos entidades, `ingredients.stockTracked`, el registro de las entidades y el archivo compartido `recipes/costing.ts` (la fórmula del costo y la del repricing, sacadas del servicio de recetas) |
| T3 | `61880a9` | `InventoryService` (compras, stock, consumo y reprecio), `CreatePurchaseDto`, `POST/GET /ingredients/:id/purchases`, el stock en la lista de insumos, los specs del inventario |
| T4 | `43e9937` | la producción consume los insumos de la receta, dentro de la transacción del lote; el `ProductionModule` importa el `InventoryModule` |
| fix | `beca451` | el bug que encontró el e2e (L6) |

**El RED se vio en T4**: los specs de producción se escribieron primero y la suite no arrancó (`Expected 5 arguments, but got 3`) hasta que el servicio consumió los insumos. En T3 el spec se escribió después de la implementación: la cobertura está, el ciclo RED no.

### L6 — 2026-11-19 — el bug que encontró el e2e (y que ningún test de unidad veía)

El e2e hizo `PATCH /ingredients/:id {"stockTracked": true}` y el insumo siguió con `stockTracked: false`. La causa: **`stockTracked` no estaba en el `UpdateIngredientDto`**, y el `ValidationPipe` de la app usa `whitelist: true`: el campo desconocido se descarta en silencio y la API respondía **200** con el insumo sin tocar. El control de stock no se podía encender por la API, y sin él no había consumo ni stock: la feature entera quedaba dormida.

Lo corrigió `beca451` (el DTO, el servicio y su spec). La lección es la misma de la entrega anterior (L5 de `catalogo-permanente`, el `price` del producto): **un campo que el cliente manda y el DTO no declara se pierde en silencio**; hay que probarlo contra la API real, no sólo contra los specs.

### L7 — 2026-11-19 — el e2e contra el Postgres local (API)

**Migración**: `Inventory1700000016000` aplicada contra `127.0.0.1:5433/pedidos`: `ingredient_purchases` (cantidad y precio en unidades de uso, `purchasedAt`, `supplier`, `createdById`) e `ingredient_consumptions` (`batchId` e `ingredientId` con `ON DELETE CASCADE`, cantidad), e `ingredients.stockTracked` NOT NULL default `false`.

**Suite**: API **44 suites / 543 tests** en verde (la anterior era de 43/529).

**e2e con `curl` contra la API real** (dueño y comprador registrado):

| Prueba | Resultado |
|---|---|
| `POST /ingredients` | **201**, `stockTracked: false` y `available: null` (sin control de stock no se dice nada del stock) |
| `POST /ingredients/:id/purchases` de 3 KG a 6.50 | **201**: `quantity: 3000` y `unitPrice: 0.0065` (unidades de uso) y `purchaseQuantity: 3` y `purchaseUnitPrice: 6.5` (unidades de compra) |
| `GET /ingredients/:id` | `purchasePrice: 6.5` — **el precio del insumo es el último pagado** |
| `PATCH /ingredients/:id` con `{"stockTracked":true}` | **200** con `stockTracked: true` y `available: 3000` (lo comprado) |
| `POST /recipes` de 500 g | `totalCost: 4.485`, `suggestedPrice: 8.97`, y el producto con `price: 8.97` |
| `POST /production/batches` de 12 unidades (se necesitan 6000 g y hay 3000) | **400** "No hay stock de Harina: faltan 3000 G" |
| `POST /ingredients/:id/purchases` de 10 KG más | **201**, el stock sube a 13000 |
| `POST /production/batches` de 12 unidades | **201** (ahora alcanza) |
| `GET /ingredients/:id` | `available: 7000` (13000 − 6000) |
| `GET /ingredients/:id/purchases` | **200** con las dos compras, la más reciente primero, con su proveedor |
| `DELETE /production/batches/:id` | **204** y el stock vuelve a **13000**: los insumos vuelven con el lote |
| `GET /ingredients` y `POST /ingredients/:id/purchases` como `BUYER` | **403** en las dos |
| compra a 6.50 con la receta ya escrita | la receta pasa de `totalCost: 3.45` a **4.485** y el panel del producto de `price: 6.9` a **8.97**: el costo fluye |

Los datos de prueba se borraron al terminar; la base local quedó como se la encontró.

### L8 — 2026-11-19 — riesgos y pendientes que deja esta entrega

- **Riesgo item 1 (datos)**: la migración agrega dos tablas y una columna; su `down` **sí** se probó (revertir y reaplicar deja el esquema igual). El `down` de las migraciones anteriores al repo sigue sin probarse.
- **Riesgo item 3 (contrato compartido)**: `GET /ingredients` cambia de forma (agrega `stockTracked` y `available`), `PATCH /ingredients/:id` acepta `stockTracked`, y hay dos rutas nuevas. El precio de un insumo ahora **mueve** el costo de las recetas y el precio de los productos: un cliente que edite el precio tiene que aceptarlo.
- **Riesgo item 4 (concurrencia)**: dos lotes registrados al mismo tiempo podrían consumir el mismo stock. Los insumos se toman con `FOR UPDATE` dentro de la transacción del lote, así que sólo uno gana y el otro recibe el 400.
- **El stock es un fondo común, no un FIFO por compra**: no se sabe cuánto se pagó por lo que se consumió, sólo el precio actual del insumo. Si la pastelería necesita el costo real de lo consumido (o un promedio ponderado), es un paso más.
- **La compra reprecia en el momento**: si la misma compra se registra dos veces, el precio se recalcula dos veces (idempotente en el resultado, no en la operación).
- **La merma no existe**: no hay "baja de stock" (material que se tira, se estropea o se pierde). Sólo las compras y el consumo mueven el stock.
- **Sin merge, sin push, sin deploy** (S12): la producción sigue con el login viejo por DNI y sin inventario.

### L9 — 2026-11-19 — el frontend (T5) y la higiene del historial

El frontend lo escribió un subagente (10 archivos: los tipos y las llamadas en `lib/ingredients.ts`, los tres hooks de compras y de control de stock, el diálogo de compras, la card de compra móvil, el botón de control de stock, la columna de stock del panel y la etiqueta "Último precio pagado"). El padre revisó el diff completo: todo quedó dentro de `pedidos-web/src/**` y sin dependencias nuevas.

**Un mistake del padre que hubo que deshacer**: dos commits del parent (`fix(api): the stock control…` y `fix(api): the ingredients are locked…`) se tragaron archivos del subagente, porque el parent usó `git add -A` mientras el subagente escribía. El historial se recompuso (`git reset --soft` + commits con rutas explícitas) para que cada commit diga lo que tiene: la API de las correcciones, el frontend, y el tracker. **La lección**: con un escritor en paralelo, `git add -A` es una trampa; hay que stagear rutas explícitas.

**Lo que el subagente dejó dicho y el padre verificó**: el backend no aceptaba `stockTracked` en el `PATCH /ingredients/:id` cuando el subagente empezó (L6), y el hook compara la respuesta del backend con lo que se pidió para avisar si el control no se movió.

### L10 — 2026-11-19 — verificación (T6)

**Suite y compilación**: API **44 suites / 546 tests** en verde; `npx tsc --noEmit` del API en 0; `npm run build` del API en verde; `npm run typecheck` y `npm run build` del web en verde (sólo el aviso de chunk >500 kB, preexistente).

**Migración**: `Inventory1700000016000` aplicada, **revertida** y aplicada otra vez contra el Postgres local: el `down` borra las dos tablas y la columna, y la segunda aplicación deja el esquema igual.

**El e2e del API** está en L7. Lo que **no** se pudo probar: el frontend no tiene runner de pruebas (`pedidos-web` no tiene vitest ni jest, y añadir uno estaba fuera del alcance), así que su verificación fue typecheck + build + revisión del diff; la UI no se abrió en un navegador contra la API real.

**Differential check**: no se corrió contra el commit base. Los cambios de contrato son **aditivos** (`stockTracked` y `available` en el insumo, dos rutas nuevas) salvo por uno que sí cambia el comportamiento: **el precio de un insumo ahora mueve el costo de las recetas y el precio de los productos**. Es el objetivo de la feature (S7), y por eso el e2e lo comprobó en vivo.

### L11 — 2026-11-19 — estado al cerrar

**CERRADA**. Commits: `483f851` (tracker), `91e5d08` (migración, entidades y `costing.ts`), `61880a9` (API del inventario), `43e9937` (el consumo en la producción), `dbf143f` (el control de stock del insumo y el costo que corre con una corrección manual), `2999057` (web), más el cierre. Rama `feat/insumos-inventario`, apilada sobre `feat/produccion-lotes` → `feat/catalogo-permanente` → `feat/operacion-del-negocio` → `feat/buyer-account` → `feat/secure-auth`.

**Qué quedó funcionando**:

- El negocio registra compras al proveedor y el **precio del insumo pasa a ser el último pagado**.
- El **costo corre**: las recetas que usan el insumo se recalculan y sus productos se reprecian, tanto con una compra como con una corrección a mano.
- El **stock es real** (lo comprado menos lo consumido), opt-in por insumo, y la producción lo consume: sin stock no hay lote, con el mensaje que dice qué falta.
- Borrar un lote devuelve los insumos; el panel muestra el stock, las compras y el control de stock.

**Sin merge, sin push, sin deploy** (S12): la producción sigue con el login viejo por DNI y sin inventario.

**Lo que sigue del plan de Engram** (`ecommerce-pasteleria-plan`): el **carrito y checkout** y la **ficha del producto** (foto y descripción) de F4, que no se pidieron; y **F6** (integraciones: Yape y Delivey), que con las decisiones tomadas quedan manuales. Quedan abiertas: la **cancelación de pedidos** (que libere las unidades reservadas y los insumos consumidos), la **baja de merma** y el **FIFO por precio de compra** (el stock es un fondo común: no se sabe cuánto se pagó por lo que se consumió), y el **precio** (hoy sale de la receta, sin ajuste manual por producto).
