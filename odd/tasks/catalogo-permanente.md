# Feature: catalogo-permanente

> **Estado al abrir**: trackeando, rama `feat/catalogo-permanente` (apilada sobre `feat/operacion-del-negocio` → `feat/buyer-account` → `feat/secure-auth`, todas sin mergear). Cubre **F4** del plan `ecommerce-pasteleria-plan` de Engram y **cambia un requisito ya entregado**: las escrituras del catálogo base las puede hacer el empleado, no sólo el dueño.

El catálogo deja de ser "del día": los productos son **permanentes**, se muestran u ocultan desde el panel de administración, se pueden marcar como **agotados**, y su **precio sale de la receta** (mano de obra + utilidad + costo de insumos) junto con la **ganancia**. En los pedidos ya realizados queda un **snapshot** del precio.

## Por qué

El modelo "producto del día" (`availableDate` + `closesAt` + `closed` + el `AutoCloseService` que cerraba cada cinco minutos) era de un curso de pastelería con un solo producto por día. Una pastelería real tiene un catálogo que no desaparece a medianoche: la torta de chocolate sigue en la carta, y lo que cambia es si está **visible**, si está **agotada** o si la quieren oculta mientras reponen.

Además, el precio no se tipea: sale de la receta, que ya sabe costo de insumos, IGV, mano de obra y utilidad. Lo que faltaba era exponer la **ganancia** (lo que queda después del costo) y que el catálogo no quedara con un precio viejo cuando cambiaba la receta.

## Specs

- **S1 — El encargo**: *"la recete puede ser editada por cualquier empleado o dueno con acceso"* + *"sobre las descipciones abiertas, el precio del producto se calcula como ya esta implementado en base mano de obre utilidad y costo de insumos, y aparte calculando tambien la ganacia"* + *"el catalogo es 'permanente' se puede mostrar u ocutlar productos desde el panel de administracion cuando se quiera o mostrarse como agotado"* + *"los productos los puede crear cualquier empleado o dueno"*.
- **S2 — Escrituras del catálogo abiertas al personal**: *"Todo el catálogo base y los productos"* → **recetas, insumos y productos** los puede crear, editar y borrar cualquier empleado o dueño. Esto **cambia** lo entregado en `odd/tasks/operacion-del-negocio.md` (S8, donde las escrituras eran sólo del dueño) y lo entregado en `odd/tasks/secure-auth.md` (T10). El dueño conserva lo exclusivo: la gestión del equipo (`canManageStaff`) y las invitaciones.
- **S3 — El precio sale de la receta**: el precio de venta se calcula con lo que ya hace `RecipesService.calculate`: costo de insumos + IGV + mano de obra + utilidad. El producto **no** tiene un precio escrito a mano: se deriva de su receta.
- **S4 — La ganancia se calcula y se muestra**: además del precio de venta, el producto expone la **ganancia** (precio de venta − costo de producción) y su **margen** (utilidad). El panel de administración muestra costo, precio y ganancia de cada producto.
- **S5 — El precio del catálogo se actualiza solo**: cuando cambia la receta, el producto refleja el precio nuevo. El precio **de un pedido ya realizado no cambia**: el pedido guarda un **snapshot** del precio y del nombre del producto.
- **S6 — El catálogo es permanente**: se elimina el cierre diario: `availableDate`, `closesAt` y `closed` desaparecen, y con ellos el `AutoCloseService` y su cron. Un producto está **visible** o **agotado**; un producto **agotado** se sigue viendo en el catálogo pero no se puede pedir, y el **oculto** no aparece en el catálogo público (sí en el panel).
- **S7 — El panel de administración maneja la visibilidad**: desde el panel, cualquier empleado o dueño puede **mostrar**, **ocultar** o **marcar agotado** un producto.
- **S8 — El comprador no puede pedir lo agotado**: el backend rechaza el pedido de un producto agotado u oculto, y el frontend no muestra el botón de pedir en ese caso.
- **S9 — Sin merge, sin push, sin deploy**: *"el sistema esta en produccion es mas un ambiente de 'staging' que aun nadie lo esta usando, por ende no hay premura de hacer deploy"* → esta entrega **no** se mergea, **no** se pushea y **no** se despliega.
- **S10 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, specs unitarias con repos mockeados **más** un e2e con `curl` contra el Postgres local, mensajes al usuario en español **neutral sin voseo**, código e identificadores en inglés, newline final en todos los archivos.
- **S11 — Git**: sin atribución de IA, Conventional Commits, merges `--no-ff` con mensaje `Merge branch '<rama>'`.

## Decisiones de diseño (derivadas de S1-S8)

- **D1 — El precio se deriva, no se escribe**: `products.price` se elimina como columna editable y el producto expone `price` calculado desde `recipe.suggestedPrice`. El DTO de creación deja de aceptar `price`.
- **D2 — La ganancia**: `profit = recipe.suggestedPrice - recipe.totalCost` y `margin = recipe.utilidad` (el porcentaje que ya se guarda). Con `utilidad` al 100%, la ganancia es el 100% del costo: el margen que el dueño define.
- **D3 — El snapshot del pedido**: `orders.unitPrice` (el precio unitario cobrado) y `orders.productName` (el nombre del producto al pedir). El total del pedido se calcula con el snapshot, no con el precio actual del catálogo: *"en los pedidos se mantiene una snapshot para no perder el precio ofrecido ya a un pedido realizado"*.
- **D4 — `visibility` reemplaza `closed`**: enum `VISIBLE` | `HIDDEN` | `SOLD_OUT`. `VISIBLE` es el estado normal; `HIDDEN` saca el producto del catálogo público; `SOLD_OUT` lo deja visible pero no se puede pedir. El nombre es explícito porque "oculto" y "agotado" son cosas distintas en una pastelería.
- **D5 — El `AutoCloseService` desaparece**: sin `closesAt` no hay nada que cerrar. Se borra el servicio, su spec y el `SchedulerModule` (que sólo lo contenía), y `ScheduleModule.forRoot()` sale de `app.module.ts`.
- **D6 — El panel de administración es el tablero del catálogo**: `GET /products` (staff) lista el catálogo del negocio con costo, precio, ganancia y visibilidad de cada producto; `PATCH /products/:id/visibility` cambia la visibilidad. El catálogo público (`GET /products/catalog`) lista sólo los `VISIBLE` y los `SOLD_OUT` (marcados como agotados, no se pueden pedir).
- **D7 — El producto conserva su autor**: `createdById` sigue siendo quién lo publicó, y el panel muestra ese nombre. Un empleado puede ver y editar los productos de los demás: es el catálogo del negocio.
- **D8 — Los cambios de rol se registran como cambio de requisito**: `canManageCatalog` pasa a ser de todo el personal (dueño y empleado) y `canViewCatalog` queda redundante → **se elimina** `canViewCatalog` y el que queda es `canManageCatalog`. El `BUYER` sigue sin ver el catálogo. Los trackers anteriores se anotan con el cambio.
- **D9 — El backend manda**: la visibilidad la cambia el backend (`PATCH /products/:id/visibility`), no el frontend con un `PUT` de la entidad entera: así no se puede pisar el precio o el autor por el camino.

## Contrato de API

### Columnas

**`products`** (migración `PermanentCatalog`):

| Cambio | Detalle |
|---|---|
| se elimina | `availableDate`, `closesAt`, `closed` |
| se agrega | `visibility` enum `VISIBLE` \| `HIDDEN` \| `SOLD_OUT`, NOT NULL, default `VISIBLE` |
| se conserva | `price` (float) — pasa a ser **calculado**: el backend lo escribe al crear el producto y lo **actualiza** cuando cambia la receta de origen |

**`orders`** (misma migración):

| Cambio | Detalle |
|---|---|
| se agrega | `unitPrice` float NOT NULL — el precio unitario cobrado (snapshot) |
| se agrega | `productName` varchar(200) NOT NULL — el nombre del producto al pedir (snapshot) |
| backfill | `unitPrice` ← `products.price` del producto del pedido; `productName` ← `products.name` |

### Rutas

| Método | Ruta | Cuerpo / query | Respuesta | Reglas |
|---|---|---|---|---|
| GET | `/products/catalog` | – | `200 CatalogProduct[]` | público: `VISIBLE` y `SOLD_OUT`, con `soldOut: boolean` |
| GET | `/products/:id` | – | `200 CatalogProduct` | público: un `HIDDEN` responde **404** |
| GET | `/products` | – | `200 PanelProduct[]` | staff: **todo** el catálogo del negocio, con costo, precio, ganancia y visibilidad |
| POST | `/products` | `{recipeId, name}` | `201 PanelProduct` | staff: el precio sale de la receta; **no** se acepta `price` |
| PATCH | `/products/:id/visibility` | `{visibility: 'VISIBLE'\|'HIDDEN'\|'SOLD_OUT'}` | `200 PanelProduct` | staff |
| PATCH | `/products/:id` | `{name}` | `200 PanelProduct` | staff: renombrar (no cambia el precio) |

**Los paths viejos**: `GET /products/today`, `GET /products/today/all` y `GET /products/mine/today` **se eliminan** (eran del catálogo del día). `GET /products/:id` conserva su path pero cambia de forma.

### Forma del producto

**Público** (`CatalogProduct`):

```json
{
  "id": "…", "name": "Torta de chocolate", "price": 35,
  "soldOut": false, "createdAt": "…"
}
```

**Del panel** (`PanelProduct`):

```json
{
  "id": "…", "name": "Torta de chocolate", "recipeId": "…",
  "recipeName": "Torta de chocolate 1kg",
  "cost": 17.5, "price": 35, "profit": 17.5, "margin": 100,
  "visibility": "VISIBLE", "soldOut": false,
  "createdById": "…", "createdByName": "Empleado E2E", "createdAt": "…"
}
```

**El pedido** (en `/orders`, `/orders/mine` y `/orders/business`):

```json
{
  "id": "…", "productId": "…",
  "unitPrice": 35, "productName": "Torta de chocolate",
  "quantity": 2, "status": "PENDIENTE", "…": "…"
}
```

El total del pedido se calcula **con `unitPrice`**, nunca con `product.price`.

### Permisos (`GET /auth/me` → `permissions`)

| Permiso | OWNER | EMPLOYEE | BUYER | Cambio |
|---|---|---|---|---|
| `canManageCatalog` | sí | **sí** | no | **cambia**: era sólo del dueño |
| `canViewCatalog` | — | — | — | **se elimina** (redundante con el anterior) |
| `canManageOrders` | sí | sí | no | igual |
| `canPublishProducts` | sí | sí | no | igual |
| `canManageStaff` | sí | no | no | igual (exclusivo del dueño) |

## Tareas

- [ ] **T1** — Tracker + rama `feat/catalogo-permanente` + espejo Engram + anotación del cambio de requisito en `odd/tasks/operacion-del-negocio.md` y `odd/tasks/secure-auth.md` — Spec: S1-S11 — route: inline — commit: `chore(odd): track the permanent catalog feature`
- [ ] **T2** — Migración `PermanentCatalog`: `products` sin `availableDate`/`closesAt`/`closed` + `visibility`; `orders` con `unitPrice` y `productName` (con backfill) — Spec: S5, S6 — route: inline — commit: `feat(api): the permanent catalog schema`
- [ ] **T3** — API del catálogo: el precio del producto se deriva de la receta (`products.price` se recalcula al guardar la receta de origen), se expone costo/precio/ganancia/margen, `GET /products` (panel), `GET /products/catalog` (público, sólo `VISIBLE` y `SOLD_OUT`), `PATCH /products/:id/visibility`, `PATCH /products/:id` (renombrar), `POST /products` sin `price` — Spec: S3, S4, S5, S6, S7 — route: inline + subagente (specs) — commit: `feat(api): the permanent product catalog`
- [ ] **T4** — El snapshot del pedido: `POST /orders` guarda `unitPrice` y `productName`, y rechaza el pedido de un producto `HIDDEN` o `SOLD_OUT` — Spec: S5, S8 — route: inline + subagente (specs) — commit: `feat(api): the price snapshot on the order`
- [ ] **T5** — Se elimina el cierre diario: se borran `AutoCloseService`, su spec y el `SchedulerModule`, y `ScheduleModule.forRoot()` sale de `app.module.ts` — Spec: S6 — route: inline — commit: `chore(api): remove the daily close of the products`
- [ ] **T6** — Los permisos del catálogo: `canManageCatalog` pasa a ser de todo el personal y `canViewCatalog` se elimina; las escrituras de recetas e insumos (`POST`/`PATCH`/`DELETE`) pasan a `@Roles('OWNER','EMPLOYEE')`, y la recipes service deja de exigir que el que edita sea el creador — Spec: S2 — route: inline + subagente (specs) — commit: `feat(api): let the staff write the catalog`
- [ ] **T7** — Frontend del catálogo: el catálogo público muestra los productos permanentes (con los agotados marcados y sin botón de pedir), el detalle del producto pierde la fecha de cierre, y el panel de administración permite mostrar/ocultar/marcar agotado, con costo, precio y ganancia — Spec: S3, S4, S6, S7, S8 — route: subagente — commit: `feat(web): the permanent catalog and its panel`
- [ ] **T8** — Frontend del pedido: el formulario de publicación ya no pide precio ni fecha de cierre (el precio sale de la receta y se muestra con la ganancia), y "Mis pedidos" y el tablero calculan el total con `unitPrice` — Spec: S3, S5 — route: subagente — commit: `feat(web): the product price comes from the recipe`
- [ ] **T9** — Verificación: suite completa, `tsc --noEmit` del API, typecheck y build del web, migración aplicada contra el Postgres local y e2e con `curl` (publicar producto, ver precio y ganancia, ocultar y agotar, rechazo del pedido agotado, snapshot del precio, empleado escribiendo recetas e insumos, `BUYER` sin acceso al catálogo) — Spec: S10 — route: inline — commit: `chore(odd): verify the permanent catalog delivery`
- [ ] **T10** — Cierre: trackers anteriores anotados con el cambio de requisito, este tracker cerrado y espejo Engram actualizado — Spec: S9, S11 — route: inline — commit: `chore(odd): close the permanent catalog feature`

## Log

### L1 — 2026-11-18 — pedido del usuario (verbatim)

> "la recete puede ser editada por cualquier empleado o dueno con acceso, sobre las descipciones abiertas, el precio del producto se calcula como ya esta implementado en base mano de obre utilidad y costo de insumos, y aparte calculando tambien la ganacia, el catalogo es 'permanente' se puede mostrar u ocutlar productos desde el panel de administracion cuando se quiera o mostrarse como agotado, los productos los puede crear cualquier empleado o dueno"

### L2 — 2026-11-18 — decisiones de producto (verbatim)

> Cierre diario: "Se elimina el cierre diario"
> Precio: "se actualiza en el catalogo, pero en los pedidos se mantiene una snapshot para no perder el precio ofrecido ya a un pedido realizado."
> Alcance de escritura: "Todo el catálogo base y los productos"

### L3 — 2026-11-18 — el cambio de requisito, en palabras

Lo entregado en `odd/tasks/operacion-del-negocio.md` (S8) decía que **las escrituras del catálogo base son sólo del dueño**. El usuario lo corrige: las recetas las edita cualquier empleado o dueño con acceso, y con la segunda respuesta el alcance llega a **todo el catálogo base y los productos**.

Consecuencias de este cambio, que hay que registrar en los trackers anteriores:

1. `canManageCatalog` pasa a ser de todo el personal (dueño y empleado).
2. `canViewCatalog` queda redundante y **se elimina** del contrato de `/auth/me`.
3. Las escrituras de recetas e insumos pasan a `@Roles('OWNER','EMPLOYEE')`.
4. `RecipesService.update` y `remove` dejan de exigir `recipe.createdById === quien edita`: cualquier empleado del negocio edita cualquier receta.
5. `T10` de `odd/tasks/secure-auth.md` y `S8` de `odd/tasks/operacion-del-negocio.md` quedan anotados con el cambio (no se reescriben: la anotación dice qué cambió y por qué).

Lo que **no** cambia: la gestión del equipo (`canManageStaff`) y las invitaciones siguen siendo exclusivas del dueño, y el `BUYER` sigue sin ver el catálogo base.
