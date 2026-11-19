# Feature: produccion-lotes

> **Estado al abrir**: trackeando, rama `feat/produccion-lotes` (apilada sobre `feat/catalogo-permanente` → `feat/operacion-del-negocio` → `feat/buyer-account` → `feat/secure-auth`, todas sin mergear). Cubre **F3** del plan `ecommerce-pasteleria-plan` de Engram.

La producción deja de ser invisible: los tortas y quesillos se elaboran por **lotes** (cantidad, fecha de elaboración y fecha de vencimiento), cada lote tiene su stock, el **catálogo muestra qué hay disponible y qué caduca**, y el pedido reserva stock de verdad.

## Por qué

El catálogo permanente (F4) dejó al producto como una entrada de la carta sin stock: el negocio marcaba "agotado" a mano y el comprador podía pedir lo que no había. En una pastelería real lo que se vende es **producción concreta**: "hice doce tortas, vencen el viernes". Sin eso no hay e-commerce que no prometa de más, ni forma de saber qué hay que producir mañana ni qué se está por tirar.

La producción por lotes también es lo que hace que los insumos (F5) tengan sentido: el costo de un lote sale de la receta, y el insumo que se consume es el que se elaboró.

## Specs

- **S1 — El encargo**: *"deberiamos manejar modulos de insumos, produccion (fechas de vencmientos de tortas, queques,etc)"* + *"la pantalla de pedidos pasa a ser un e-commerce donde se ve todo el catalogo de produccion"*. El plan de Engram lo acota: *"producción por lotes (`producedAt`, `expiresAt`), stock por lote, el catálogo muestra qué hay disponible hoy y qué caduca"*.
- **S2 — La producción se registra por lotes**: cada lote es una producción concreta de un producto: **cantidad**, **fecha de elaboración** (`producedAt`) y **fecha de vencimiento** (`expiresAt`). El negocio lo registra desde el panel.
- **S3 — El vencimiento**: un lote **caduca**: un lote vencido no se vende. La fecha de vencimiento se **escribe** al registrar el lote o, si no se escribe, **sale de la vida útil de la receta**.
- **S4 — El stock vive en el lote**: cada lote tiene unidades disponibles. La disponibilidad de un producto es la suma de lo disponible de sus lotes **que no vencieron**.
- **S5 — El control de stock es opt-in por producto**: un producto **con control de stock** se vende con lo que hay en sus lotes; uno **sin control de stock** se sigue vendiendo como hoy (catálogo permanente, sólo visibilidad). El negocio enciende el control por producto.
- **S6 — El catálogo muestra lo que hay**: el catálogo público dice **cuántas unidades disponibles** y **cuándo caduca lo próximo**. Con control de stock y cero unidades, el producto aparece **agotado** y no se puede pedir.
- **S7 — El pedido reserva stock**: al pedir se reservan las unidades, **primero del lote que vence antes** (lo que se va a tirar sale primero). Si no hay stock suficiente, el backend **rechaza el pedido con 400** y **no queda nada reservado**.
- **S8 — La reserva es visible**: el negocio ve, por lote, lo producido, lo reservado, lo entregado y lo disponible.
- **S9 — Los permisos**: registrar y modificar lotes es del **personal** (dueño o empleado); el `BUYER` no ve ni toca la producción; el catálogo público **no** expone costos ni lotes.
- **S10 — El panel de producción**: el negocio registra un lote (producto, cantidad, fecha de elaboración y vencimiento) y ve los lotes de cada producto con su estado.
- **S11 — Sin merge, sin push, sin deploy**: *"el sistema esta en produccion es mas un ambiente de 'staging' que aun nadie lo esta usando, por ende no hay premura de hacer deploy"* → esta entrega **no** se mergea, **no** se pushea y **no** se despliega.
- **S12 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, specs unitarias con repos mockeados **más** un e2e con `curl` contra el Postgres local, mensajes al usuario en español **neutral sin voseo**, código e identificadores en inglés, newline final en todos los archivos.
- **S13 — Git**: sin atribución de IA, Conventional Commits, merges `--no-ff` con mensaje `Merge branch '<rama>'`.

## Decisiones de diseño (derivadas de S1-S10)

- **D1 — El lote es una entidad con dueño y negocio**: `production_batches` (id, `businessId`, `productId`, `quantity`, `producedAt`, `expiresAt`, `createdById`, `createdAt`), con índices por producto y por vencimiento. El negocio se copia del producto: el lote es de la pastelería, no del empleado que lo elaboró.
- **D2 — La reserva vive aparte**: `order_batch_allocations` (id, `orderId`, `batchId`, `quantity`, `delivered`). Un pedido puede tocar **varios** lotes (pide 5 y hay 3 en un lote y 2 en otro): una fila por lote tocado.
- **D3 — La disponibilidad se calcula, no se guarda**: disponible de un lote = `quantity − Σ reservas` (reservadas o entregadas). No hay columna que pueda quedar vieja: es la regla de "una sola verdad" del catálogo (L5 de `catalogo-permanente`).
- **D4 — El control de stock es opt-in**: `products.stockTracked` (boolean, default `false`). Así el catálogo que ya existe sigue funcionando y cada producto decide si tiene stock o no (una torta sí; un paquete de servilletas no).
- **D5 — La vida útil vive en la receta**: `recipes.shelfLifeDays` (int, nullable). Si el lote se registra sin vencimiento, sale de la receta (`producedAt + shelfLifeDays` días); si la receta tampoco la define, el backend exige el vencimiento (400).
- **D6 — Primero lo que vence antes**: al reservar, el lote elegido es el de **vencimiento más próximo** entre los que tienen unidades. Es lo contrario de "lo nuevo primero" a propósito: lo que está por caducar sale primero.
- **D7 — La reserva es todo o nada**: si no alcanza el stock, el pedido se rechaza con 400 y **no** se reserva ni una unidad.
- **D8 — El agotado es automático**: con control de stock y cero unidades disponibles, el producto queda agotado (`soldOut: true`) y el pedido se rechaza con 400 "No hay stock suficiente". El `visibility` manual (`SOLD_OUT`) sigue valiendo y manda.
- **D9 — Lo entregado se marca**: cuando el pedido pasa a `ENTREGADO`, sus reservas quedan entregadas (sirven para el panel; la disponibilidad no cambia, porque esas unidades ya no estaban disponibles).
- **D10 — El lote se borra, pero no si está reservado**: `DELETE /production/batches/:id` da 409 si el lote tiene reservas: corregir un lote mal cargado se hace borrándolo y registrándolo de nuevo, nunca sobre un stock ya comprometido.
- **D11 — No hay cancelación de pedidos**: la reserva no se libera, porque hoy no existe el estado "cancelado". Queda anotado como pendiente de producto (D12 del log).
- **D12 — El panel manda, el backend calcula**: el frontend nunca suma stock: pide la disponibilidad al backend y la muestra. Igual que el precio (el backend lo derivaba de la receta).

## Contrato de API

### Columnas

**`production_batches`** (migración `ProductionBatches`):

| Columna | Tipo | Detalle |
|---|---|---|
| `id` | uuid PK | |
| `businessId` | uuid NOT NULL | el negocio del producto |
| `productId` | uuid NOT NULL | FK a `products` |
| `quantity` | int NOT NULL | unidades elaboradas, `> 0` |
| `producedAt` | timestamptz NOT NULL | fecha de elaboración |
| `expiresAt` | timestamptz NOT NULL | fecha de vencimiento |
| `createdById` | uuid NOT NULL | quién registró el lote |
| `createdAt` | timestamptz NOT NULL | |

Índices: `IDX_production_batches_productId`, `IDX_production_batches_expiresAt`.

**`order_batch_allocations`** (misma migración):

| Columna | Tipo | Detalle |
|---|---|---|
| `id` | uuid PK | |
| `orderId` | uuid NOT NULL | FK a `orders` |
| `batchId` | uuid NOT NULL | FK a `production_batches` |
| `quantity` | int NOT NULL | unidades reservadas en ese lote |
| `delivered` | boolean NOT NULL default `false` | el pedido ya se entregó |

**`products`** (misma migración): se agrega `stockTracked` boolean NOT NULL default `false`.

**`recipes`** (misma migración): se agrega `shelfLifeDays` int NULL (la vida útil en días).

### Rutas

| Método | Ruta | Cuerpo / query | Respuesta | Reglas |
|---|---|---|---|---|
| POST | `/production/batches` | `{productId, quantity, producedAt?, expiresAt?}` | `201 Batch` | staff: si no viene `expiresAt`, sale de la vida útil de la receta; si tampoco la hay, **400** |
| GET | `/production/batches` | `?productId=` (opcional) | `200 Batch[]` | staff: los lotes del negocio, el más próximo a vencer primero |
| DELETE | `/production/batches/:id` | – | `204` | staff: **409** si el lote tiene reservas |
| PATCH | `/products/:id/stock` | `{stockTracked: boolean}` | `200 PanelProduct` | staff: enciende o apaga el control de stock del producto |

**El pedido** (`POST /orders`): si el producto tiene control de stock, reserva unidades (primero del lote que vence antes) y **400 "No hay stock suficiente"** si no alcanza; si no tiene control de stock, se comporta como hoy.

### Formas

**Lote** (`Batch`, sólo staff):

```json
{
  "id": "…", "productId": "…", "productName": "Torta de chocolate",
  "quantity": 12, "producedAt": "2026-11-19T08:00:00.000Z",
  "expiresAt": "2026-11-22T08:00:00.000Z",
  "reserved": 3, "delivered": 2, "available": 7,
  "state": "DISPONIBLE", "createdAt": "…"
}
```

`state` es `DISPONIBLE` | `AGOTADO` | `VENCIDO` (vencido = `expiresAt` ya pasó).

**Producto del catálogo público** (`CatalogProduct`): se agrega `available` (number | null: `null` si el producto no tiene control de stock) y `nextExpiry` (string | null: ISO del lote que vence antes con unidades).

**Producto del panel** (`PanelProduct`): se agrega `stockTracked` (boolean), `available` (number | null) y `nextExpiry` (string | null).

## Tareas

- [x] **T1** — Tracker + rama `feat/produccion-lotes` + espejo Engram — Spec: S1-S13 — route: inline — commit: `4d320aa`
- [x] **T2** — Migración `ProductionBatches`: `production_batches`, `order_batch_allocations`, `products.stockTracked`, `recipes.shelfLifeDays` + las entidades y su registro en `app.module.ts` y `data-source.ts` — Spec: S2, S4 — route: inline — commit: `bb54759`
- [x] **T3** — API de producción: `POST/GET/DELETE /production/batches`, `PATCH /products/:id/stock`, la vida útil de la receta en su DTO — Spec: S2, S3, S9, S10 — route: inline — commit: `9037b8f`
- [x] **T4** — La disponibilidad y la reserva: el catálogo público y el panel dicen qué hay y qué caduca, y el pedido reserva stock primero lo que vence antes — Spec: S4, S5, S6, S7, S8 — route: inline — commit: `e928cd5`
- [ ] **T5** — Frontend: el panel registra y muestra los lotes, el catálogo público dice lo que hay disponible y cuándo caduca, la publicación del producto deja encender el control de stock — Spec: S6, S10 — route: subagente — commit: pendiente
- [ ] **T6** — Verificación: suite completa, `tsc --noEmit` del API, typecheck y build del web, migración aplicada contra el Postgres local y e2e con `curl` (lote con vencimiento, disponibilidad en el catálogo, pedido que reserva, pedido sin stock rechazado, lote que caduca, `BUYER` sin acceso) — Spec: S12 — route: inline — commit: pendiente
- [ ] **T7** — Cierre: este tracker cerrado y espejo Engram actualizado — Spec: S11, S13 — route: inline — commit: pendiente

## Log

### L1 — 2026-11-19 — pedido del usuario (verbatim)

> "vamos con F3"

> "ahora si arranca en modo yolo"

El encargo de F3 viene de la dirección que el usuario dio en palabras el 2026-11-18 (registrada en Engram como `pedidos-panaderia/ecommerce-pasteleria-direccion`):

> "deberiamos manejar modulos de insumos, produccion (fechas de vencmientos de tortas, queques,etc)"

> "la pantalla de pedidos pasa a ser un e-commerce donde se ve todo el catalogo de produccion"

> "lo que se quiere es pasar a un modelo de negocio eccomerce para pasterelria ya no un sistema de pedidos para un curso de pasteleria"

### L2 — 2026-11-19 — modo YOLO

El usuario encendió el modo YOLO para esta sesión: las decisiones de implementación que están dentro del plan se toman sin consulta previa y se registran acá como decisiones de diseño (D1-D12). Lo que **sigue** siendo del usuario: el merge, el push y el deploy (S11).

### L3 — 2026-11-19 — decisiones que el plan no fijaba, y cómo se resolvieron

El plan de Engram definía F3 en una línea ("lotes, `producedAt`, `expiresAt`, stock por lote, el catálogo muestra qué hay disponible y qué caduca") y dejaba cuatro decisiones sin responder. Resueltas así, y cada una es reversible:

1. **¿El stock es universal u opt-in?** → **opt-in por producto** (`products.stockTracked`). Universal habría dejado sin stock a todo el catálogo que ya existe, incluidos productos que no son de producción (servilletas, cajas): es un cambio de comportamiento que nadie pidió.
2. **¿De dónde sale el vencimiento?** → **de la receta** (`recipes.shelfLifeDays`) cuando el lote no lo trae escrito, y **escrito a mano** cuando el lote sí lo trae. Ninguna de las dos es la única: el panadero conoce la vida útil de su torta, y la receta la escribe una vez.
3. **¿El pedido reserva o sólo consulta?** → **reserva**, FIFO por vencimiento más próximo. Sin reserva el catálogo promete de más, que es justo lo que F3 viene a arreglar.
4. **¿Se puede cancelar un pedido?** → **hoy no existe el estado cancelado**, así que la reserva no se libera. Es una limitación real, anotada en D11, y el código queda preparado para una ruta de liberación.

### L4 — 2026-11-19 — la entrega del backend, task por task

| Tarea | Commit | Qué entró |
|---|---|---|
| T1 | `4d320aa` | tracker + rama `feat/produccion-lotes` |
| T2 | `bb54759` | migración `ProductionBatches`, las dos entidades, `products.stockTracked` y `recipes.shelfLifeDays`, y el registro de las entidades en `app.module.ts` y `data-source.ts` |
| T3 | `9037b8f` | módulo `production` (servicio, controlador, DTO), `PATCH /products/:id/stock`, la vida útil de la receta en su DTO, el cableado de los módulos |
| T4 | `e928cd5` | la disponibilidad en el catálogo público y en el panel, la reserva de stock al pedir y sus specs |

**El RED se vio**: los specs de `production` y de `stock` se escribieron primero y fallaron con `Cannot find module './stock.service'` antes de que existiera la implementación. Recién ahí se escribió el código.

**Frontera de slice**: cada work unit va en su propio commit (262, ~560, ~470 y ~330 líneas authored). La rama completa arrastra las cuatro entregas anteriores (~20.700 líneas desde `origin/main`).

### L5 — 2026-11-19 — el e2e contra el Postgres local (API)

**Migración**: `ProductionBatches1700000015000` aplicada contra `127.0.0.1:5433/pedidos`. `production_batches` quedó con `businessId`, `productId`, `quantity`, `producedAt`/`expiresAt` (`timestamptz`), `createdById` y los tres índices; `order_batch_allocations` con `orderId`, `batchId`, `quantity`, `delivered`; `products.stockTracked` NOT NULL default `false`; `recipes.shelfLifeDays` int nullable.

**Suite**: API **43 suites / 527 tests** en verde (la suite anterior era de 41/508: se agregaron las de `production`, las de `stock` y los casos nuevos de `products` y `orders`).

**e2e con `curl` contra la API real** (dueño, comprador registrado y verificado):

| Prueba | Resultado |
|---|---|
| `POST /recipes` con `shelfLifeDays: 3` | **201** con `shelfLifeDays: 3` |
| `POST /products` | **201**, `stockTracked: false` y `available: null` (sin control de stock no se dice nada del stock) |
| `GET /products/catalog` sin control de stock | **200** con `available: null` y `nextExpiry: null` |
| `PATCH /products/:id/stock` con `{"stockTracked":true}` | **200**, `stockTracked: true` y `available: 0` (todavía no hay lotes: el producto aparece agotado) |
| `POST /production/batches` sin vencimiento | **201**, `expiresAt` = hoy + 3 días (la vida útil de la receta) |
| `GET /products/catalog` | **200** con `available: 5` y `nextExpiry` del lote |
| `GET /production/batches?productId=` | **200** con el lote: `reserved: 0`, `available: 5`, `state: DISPONIBLE` |
| `POST /orders` (comprador verificado) de 2 unidades | **201** y el catálogo pasa a `available: 3` |
| `POST /orders` de 4 unidades | **400** "No hay stock suficiente" |
| `GET /production/batches` | **200**, el lote con `reserved: 2` y `available: 3` |
| `DELETE /production/batches/:id` del lote reservado | **409** "El lote tiene pedidos reservados: no se puede borrar" |
| `GET /production/batches` como `BUYER` | **403** |
| dos lotes (vence 20/11 y 20/12) y un pedido de 3 | el pedido tomó **3 del lote que vence antes** (`reserved: 3` en el del 20/11) |
| `POST /production/batches` de un producto cuya receta no tiene vida útil, sin vencimiento | **400** "Indica la fecha de vencimiento o define la vida útil en la receta" |
| `POST /production/batches` con `quantity: 0` | **400** |
| pedido `PENDIENTE → LISTO → ENTREGADO` | la reserva pasa de `delivered: false` a `delivered: true` en la base, y el lote muestra `delivered: 2`, `reserved: 0` |

Los datos de prueba se borraron al terminar; la base local quedó como se la encontró (2 recetas, 1 insumo, 8 usuarios, 0 productos y 0 pedidos).

### L6 — 2026-11-19 — dos cosas que el e2e enseñó

1. **`POST /auth/verify-email` exige sesión**: el enlace de confirmación viaja por correo, así que sólo el dueño de la cuenta lo puede confirmar. Un script de e2e que lo llame sin cookie recibe 401.
2. **El correo se guarda en minúsculas**: la consulta de e2e tiene que comparar con `lower(email)`, o no encuentra al comprador que acaba de registrarse.
