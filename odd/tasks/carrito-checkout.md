# Feature: carrito-checkout

> **Objetivo**: el comprador arma un carrito con varios productos y los pide en **un solo pedido** (un canal, una dirección, un pago confirmado a mano).
> **Rama**: `feat/carrito-checkout`, apilada sobre `feat/insumos-inventario` → `feat/produccion-lotes` → `feat/catalogo-permanente` → `feat/operacion-del-negocio` → `feat/buyer-account` → `feat/secure-auth` (todas sin mergear).
> **Delivery**: commits por work unit en la rama; **sin merge, sin push, sin deploy** (el merge y el deploy son del usuario: es el mismo acuerdo de las siete entregas anteriores). La rama arrastra las entregas sin mergear, así que el conteo acumulado desde `origin/main` no es de esta feature: **el corte de esta feature** son sus propios commits, en la tabla de tareas. **Runner**: API `jest` (`npm test` en `pedidos-api`); web sin runner de tests (`pedidos-web` no tiene vitest ni jest: se verifica con `typecheck` + `build` + e2e con `curl`).

El catálogo ya es permanente y los pedidos ya tienen ciclo de vida (canal, medio de pago, pago confirmado por el negocio, reserva de stock por lote). Faltaba el paso intermedio: **armar el pedido**. Hoy el comprador entra a la ficha de un producto y hace un pedido de un solo producto (`POST /orders` con `productId` + `quantity`).

Con el carrito, un comprador mete dos tortas y un pan en el carrito y pide **una vez**: un pedido, una dirección, un canal, un pago. El negocio confirma el pago una sola vez, como ya hace.

## Por qué

El sistema pasó de "un producto del día" a un catálogo permanente. Un catálogo permanente sin carrito es una lista: el comprador tiene que repetir el flujo de pedido por cada producto, y el negocio recibe pedidos sueltos que en la práctica son **una sola compra** (una recogida, un Yape, una dirección). Eso rompe la confirmación de pago a mano: hoy se confirma pedido por pedido, y con el carrito hay que confirmar **una** compra.

El modelo de datos también lo pide: `orders.productId` es `NOT NULL` y `orders.quantity`/`unitPrice`/`productName` viven en el pedido. Un pedido con varios productos necesita **líneas de pedido** (`order_items`), y el pedido se vuelve la cabecera (comprador, canal, pago, estado).

## Specs

- **S1 — El encargo**: *"si, y vamos con el carrito y checkout"*. Es el resto que F4 dejó afuera: *"Lo que sigue del plan de Engram (`ecommerce-pasteleria-plan`): el **carrito y checkout** y la **ficha del producto** (foto y descripción) de F4, que no se pidieron"*. **Alcance de esta entrega: sólo el carrito y el checkout** — la ficha del producto (foto y descripción) **no** entra.
- **S2 — El carrito**: el comprador agrega productos del catálogo (catálogo público, sin sesión) y los ve en un carrito con su cantidad, su precio y el total. Puede cambiar la cantidad y quitar productos.
- **S3 — El checkout es un pedido**: el checkout crea **un** pedido con **todos** los productos del carrito. Un pedido = una compra = un canal de entrega, una dirección, un medio de pago y **una** confirmación de pago del negocio. *(Derivado de S1: "checkout" significa una compra, no N pedidos. Y es la única forma de que la confirmación de pago a mano siga teniendo sentido — ver las decisiones ya tomadas del plan: "Yape es medio de pago (no canal); el pago se confirma a mano" y "el comprador elige el canal y declara el medio de pago".)*
- **S4 — El precio lo pone el backend**: el carrito muestra el precio del catálogo para orientar, pero **el precio que se cobra lo calcula el servidor** al confirmar el checkout, leyendo el producto y guardando el snapshot. El cliente nunca manda el precio. *(Regla ya fijada en `catalogo-permanente`: "El precio se guarda dos veces" es un defecto; y el DTO de producto ya rechaza el precio con 400.)*
- **S5 — El snapshot por línea**: cada línea del pedido guarda el precio unitario y el nombre del producto del día de la compra (`unitPrice`, `productName` en `order_items`), como ya hacía el pedido único. El catálogo puede cambiar de precio después; el pedido no.
- **S6 — El stock se reserva por línea, todo o nada**: si **alguna** línea no tiene stock, **no** hay pedido y no se reserva nada. Los productos con control de stock se sirven de los lotes que vencen antes, como ya hace `StockService.reserve`.
- **S7 — Un solo negocio**: todos los productos del carrito tienen que ser del mismo negocio. Si no, el backend rechaza el checkout con 400. *(Invariante que ya existía implícito: `orders.businessId` sale del autor del producto.)*
- **S8 — El comprador puede comprar sin sesión**: el catálogo es público y el carrito también; el **checkout** sí exige sesión con **correo confirmado** (regla ya existente: `POST /orders` responde 403 con *"Confirma tu correo para poder pedir"*).
- **S9 — El negocio ve el pedido con sus productos**: el tablero del negocio y "Mis pedidos" muestran las líneas del pedido y el total, calculados desde las líneas (nunca desde un precio de catálogo actual).
- **S10 — Los límites se mantienen**: como mucho 10 unidades por línea y 20 líneas por pedido; el total es la suma de las líneas.
- **S11 — El backend manda en la reserva**: el checkout valida contra la API real (visibilidad, agotado, stock, negocio) y no confía en lo que el navegador dice.
- **S12 — Sin merge, sin push, sin deploy**: *"el sistema esta en produccion es mas un ambiente de 'staging' que aun nadie lo esta usando, por ende no hay premura de hacer deploy"* → esta entrega **no** se mergea, **no** se pushea y **no** se despliega.
- **S13 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, specs unitarias con repos mockeados **más** un e2e con `curl` contra el Postgres local, `ValidationPipe` con `whitelist: true` (los DTO anidados necesitan `@Type` + `@ValidateNested` o el campo se pierde en silencio), mensajes al usuario en español **neutral sin voseo**, código e identificadores en inglés, newline final en todos los archivos, Conventional Commits, merges `--no-ff`, **sin atribución de IA**.

## Decisiones de diseño (derivadas de S1-S11)

- **D1 — El carrito vive en el navegador**: `localStorage` con un store de zustand, guardado como `{ productId, quantity }` por producto. **El carrito no es una tabla del backend**: el servidor no guarda el carrito, valida y cobra en el checkout. *(Un carrito es estado de sesión del comprador; persistirlo en el servidor agrega tablas, endpoints y ciclo de vida — el checkout ya es atómico y el precio lo recalcula el backend, que es donde importa.)*
- **D2 — El carrito guarda sólo `productId` y `quantity`**: el nombre y el precio los trae el catálogo (`GET /products/catalog`), o sea la **misma** fuente que la página de detalle. Así el carrito no muestra un precio viejo: si el precio cambió, el carrito muestra el de ahora.
- **D3 — El pedido es cabecera + líneas**: `orders` queda con lo que es de la compra (comprador, canal, medio de pago, estado del pago, estado de preparación) y las **líneas** pasan a `order_items` (`orderId`, `productId`, `quantity`, `unitPrice`, `productName`). `orders.productId`/`quantity`/`unitPrice`/`productName` **se eliminan** después del backfill: dos verdades del precio es el defecto que `catalogo-permanente` ya pagó.
- **D4 — La migración hace backfill y se prueba en las dos direcciones**: `up` crea `order_items`, copia una línea por pedido existente y dropea las cuatro columnas; `down` las recrea y rellena desde la primera línea de cada pedido (el `down` es best-effort: un pedido con varias líneas no se puede volver a expresar en el modelo viejo, y eso queda escrito en la migración).
- **D5 — El checkout es atómico**: pedido + líneas + reservas de stock se escriben en **una** transacción. Si una línea no tiene stock, no hay pedido, no hay líneas y no hay reserva.
- **D6 — El total es derivado, no guardado**: `total = Σ (unitPrice × quantity)` de las líneas, calculado por el backend en la respuesta. No hay columna de total: una columna de total es una columna que termina mintiendo (misma regla que el stock).
- **D7 — `POST /orders` pasa a `items[]`**: el contrato de creación de pedido cambia de `{productId, quantity}` a `{items: [{productId, quantity}]}`. Es el cambio que pide el carrito: una creación de pedido es una compra, y una compra tiene N líneas. La API sólo la consume este repo (`pedidos-web`), así que no hay consumidores fuera.
- **D8 — `GET /orders/by-product/:productId` sigue existiendo**: ahora responde los pedidos que **contienen** ese producto (por las líneas), no los que lo tienen en la cabecera.
- **D9 — El push sigue siendo por pedido**: el mensaje *"Tu pedido está listo"* nombra las líneas del pedido; si hay varias, las lista.
- **D10 — El frontend no tiene runner de tests**: la verificación del web es `npm run typecheck` + `npm run build` + revisión del diff + e2e con `curl` contra la API real. *(Restricción ya registrada en `catalogo-permanente` L6 y `produccion-lotes` L10: añadir un runner estaba fuera de alcance.)*

## Contrato de API

### Columnas

**`order_items`** (migración `OrderItems`):

| Columna | Tipo | Detalle |
|---|---|---|
| `id` | uuid PK | |
| `orderId` | uuid NOT NULL | FK a `orders`, `ON DELETE CASCADE` |
| `productId` | uuid NOT NULL | FK a `products`, `ON DELETE RESTRICT` |
| `quantity` | int NOT NULL | `CHECK (quantity > 0)` |
| `unitPrice` | float NOT NULL | snapshot del precio unitario cobrado |
| `productName` | varchar(200) NOT NULL | snapshot del nombre del producto |
| `position` | int NOT NULL | la posición de la línea en el carrito (`CHECK (position >= 0)`) |
| `createdAt` | timestamp NOT NULL | |

Índices: `IDX_order_items_orderId` (las líneas de un pedido), `IDX_order_items_productId` (los pedidos de un producto).

**`orders`**: se eliminan `productId`, `quantity`, `unitPrice`, `productName`. Se conservan `businessId`, `buyerId`, `buyerName`, `buyerPhone`, `buyerAddress`, `buyerNote`, `buyerDeviceId`, `deliveryChannel`, `paymentMethod`, `paymentStatus`, `paidAt`, `status`, `createdAt`.

### Rutas

| Método | Ruta | Cambio | Reglas |
|---|---|---|---|
| POST | `/orders` | **cambia**: el cuerpo pasa de `{productId, quantity, ...}` a `{items: [{productId, quantity}], ...}` | sesión + correo confirmado; atómico |
| GET | `/orders/mine` | la forma cambia: `items[]` y `total` | el comprador ve sus pedidos |
| GET | `/orders/business` | la forma cambia: `items[]` y `total` | el personal ve los pedidos del negocio |
| GET | `/orders/by-product/:productId` | la forma cambia: `items[]` y `total` | pedidos que **contienen** el producto |
| PATCH | `/orders/:id/payment` | sin cambios | |
| PATCH | `/orders/:id/status` | sin cambios | |

### Forma del pedido

```json
{
  "id": "…", "businessId": "…", "buyerId": "…",
  "buyerName": "Ana", "buyerPhone": "999", "buyerAddress": "Av. Siempre Viva 742",
  "buyerNote": null, "buyerDeviceId": null,
  "deliveryChannel": "DELIVERY", "paymentMethod": "YAPE",
  "paymentStatus": "PENDING", "paidAt": null, "status": "PENDIENTE",
  "items": [
    { "id": "…", "productId": "…", "productName": "Torta de chocolate", "quantity": 2, "unitPrice": 35 }
  ],
  "total": 70,
  "createdAt": "…"
}
```

### Errores del checkout

| Situación | Respuesta | Mensaje |
|---|---|---|
| Sin sesión | 401 | el guard |
| Correo sin confirmar | 403 | "Confirma tu correo para poder pedir" |
| Carrito vacío (`items` sin líneas o ausente) | 400 | "El carrito está vacío" |
| Producto que no existe | 404 | "El producto no existe" |
| Producto oculto | 404 | "El producto no existe" |
| Producto agotado | 400 | "Este producto está agotado" |
| Productos de negocios distintos | 400 | "Los productos del carrito son de negocios distintos" |
| Entrega a domicilio sin dirección | 400 | "La dirección es obligatoria para la entrega a domicilio" |
| Stock insuficiente en alguna línea | 400 | "No hay stock suficiente" |
| Más de 10 unidades en una línea | 400 | "El máximo es de 10 unidades por pedido" |
| Más de 20 líneas | 400 | "El máximo es de 20 productos por pedido" |

## Tareas

- [x] **T1** — Tracker + rama `feat/carrito-checkout` + espejo Engram + bookkeeping de los checkboxes que mentían (`produccion-lotes` T7, `secure-auth` T1 y T5) + sincronización de la memoria del plan con el estado real — Spec: S1, S12 — route: inline — commit: `df90ccf`
- [x] **T2** — Migración `OrderItems`: tabla `order_items`, backfill desde `orders`, drop de `productId`/`quantity`/`unitPrice`/`productName`; entidad `OrderItem`; `orders` sin las cuatro columnas; registro en `app.module.ts` y `data-source.ts` — Spec: S3, S5, S9 — route: inline — commit: `3ba7dab`
- [x] **T3** — API del checkout: `CreateOrderDto` con `items[]` (DTO anidado con `@Type` + `@ValidateNested`), `OrdersService.create` multi-línea (precio del servidor, snapshot por línea, reserva por línea en una transacción, un solo negocio, total derivado), `listMine`/`listBusiness`/`listByProduct` con líneas, `updateStatus` con el push de las líneas — Spec: S3-S11 — route: inline — commit: `13e6093`
- [x] **T4** — Specs del API: `orders.service.spec.ts` (pedido con dos líneas, snapshot, precio del servidor y no del cliente, negocio distinto rechazado, stock insuficiente deja el pedido sin stock, líneas del total) y `orders.controller.spec.ts` (cuerpo con `items`, carrito vacío, 403 sin correo confirmado) — Spec: S3-S11 — route: inline — commit: `13e6093`
- [x] **T5** — Frontend del carrito: store de zustand con `localStorage`, página del carrito (líneas, cantidad, quitar, total), botón "Agregar al carrito" en el catálogo y en la ficha del producto, contador del carrito en el layout, rutas `/cart` y `/checkout` — Spec: S2, S10 — route: subagente (gentle-ai-worker) + revisión y corrección del parent — commit: `7a6943e`
- [x] **T6** — Frontend del checkout: página de checkout con los datos del comprador, canal, medio de pago y las líneas del carrito; `POST /orders` con `items[]`; "Mis pedidos" y el tablero del negocio muestran líneas y total — Spec: S3, S8, S9 — route: subagente (gentle-ai-worker) + revisión y corrección del parent — commit: `7a6943e`
- [x] **T7** — Verificación: suite del API, `tsc --noEmit` del API, `typecheck` + `build` del web, migración aplicada **y revertida** y reaplicada contra el Postgres local, e2e con `curl` (carrito con dos productos → un pedido con dos líneas; precio snapshot; stock insuficiente → 400 y pedido inexistente; `BUYER` sin correo confirmado → 403; `BUYER` no puede ver el tablero) — Spec: S3-S11, S13 — route: inline — commit: `cece3a2`
- [x] **T8** — Cierre: este tracker cerrado, espejo Engram actualizado, memoria de continuidad actualizada — Spec: S12 — route: inline — commit: pendiente

**CERRADA** el 2026-11-20. Commits: `df90ccf` (tracker), `3ba7dab` (la migración `OrderItems` y la entidad `OrderItem`), `13e6093` (la API del checkout y sus specs), `7a6943e` (el frontend del carrito y del checkout), `cece3a2` (el alias `order` de la consulta), `f4452c8` (los mensajes limpios y la posición de las líneas), `70201ce` (la migración re-ejecutable y los mensajes en español), `c77d49a` (el path del campo en el mensaje del web). Rama `feat/carrito-checkout`, apilada sobre `feat/insumos-inventario` → `feat/produccion-lotes` → `feat/catalogo-permanente` → `feat/operacion-del-negocio` → `feat/buyer-account` → `feat/secure-auth`.

**Qué quedó funcionando**:

- El comprador **arma un carrito** con varios productos del catálogo (catálogo y carrito son públicos, sin sesión) y lo ve con su cantidad, su precio y su total. El precio sale del catálogo: el carrito no guarda precios.
- El **checkout es una compra**: un pedido con **todas** las líneas del carrito, un canal de entrega, una dirección, un medio de pago y **una** confirmación de pago del negocio.
- El **precio lo calcula el backend** y queda **snapshot por línea**: el cliente nunca manda el precio.
- El **stock se reserva por línea y todo o nada**: si una línea no alcanza, no hay pedido, ni líneas, ni reservas.
- El negocio ve el pedido con **todas sus líneas** y el total, en el tablero y en "Mis pedidos".
- El **push** de "tu pedido está listo" nombra las líneas.

**Sin merge, sin push, sin deploy** (S12): la producción sigue con el login viejo por DNI, sin carrito y sin checkout.

**Lo que sigue del plan de Engram** (`ecommerce-pasteleria-plan`): la **ficha del producto** (foto y descripción), que no se pidió; y **F6** (integraciones: Yape y Delivey), que con las decisiones tomadas quedan manuales. Quedan abiertas la **cancelación de pedidos** (que libere las unidades reservadas y los insumos consumidos), la **baja de merma** y el **FIFO por precio de compra** (el stock es un fondo común: no se sabe cuánto se pagó por lo que se consumió), y la pregunta de si el **precio** necesita ajuste manual por producto, distinto del que sale de la receta.

## Log

### L1 — 2026-11-20 — pedido del usuario (verbatim)

> "si, y vamos con el carrito y checkout, pero primero dime cuales son los usuarios duenos y vendedores metidos en el seed para poder hacer una smoke test manual yo mismo."

> "si" responde a la pregunta previa del parent: *"¿Querés que actualice esos checkboxes y sincronice la memoria del plan con el estado real?"*.

### L2 — 2026-11-20 — el estado real que encontró el parent (evidencia)

- El seed (`pedidos-api/src/database/seeds/seed.ts`) crea **una sola cuenta: el dueño**, con las credenciales del entorno (`OWNER_EMAIL`/`OWNER_PASSWORD`). **No siembra vendedores**: el personal entra por invitación del dueño (`POST /auth/invitations`, sólo `OWNER`), y con `MAILER_PROVIDER` sin setear el enlace sale por el log del API (provider `none`). Los dos "vendedores" heredados (`Ana Pastelera`, `Carla Vendedora`) están **desactivados** (`isActive=false`, `email=null`, DNI): no se pueden loguear.
- El catálogo local está **vacío**: `products` = 0, `orders` = 0, `production_batches` = 0, `invitations` = 0. Para una smoke test del checkout hay que publicar un producto primero (dueño → receta → producto).
- Los compradores de la base local son basura de los e2e (emails aleatorios, contraseñas desconocidas).

### L3 — 2026-11-20 — T2-T4: el API del checkout (evidencia)

**Migración** (Postgres local `127.0.0.1:5433/pedidos`): `OrderItems1700000017000` aplicada, **revertida** y aplicada otra vez. El `down` **sí** funciona: borra `order_items` y devuelve `orders.productId`/`quantity`/`unitPrice`/`productName` con la primera línea de cada pedido. Esquema final verificado: `orders` sin las cuatro columnas y `order_items` con `orderId`, `productId`, `quantity`, `unitPrice`, `productName`, `createdAt` y sus cuatro constraints.

**Suite**: API **44 suites / 556 tests** en verde (antes 546: +10 del checkout). `npx tsc --noEmit` del API en 0.

**e2e con `curl` contra la API real** (dueño + comprador registrado y verificado):

| Prueba | Resultado |
|---|---|
| `POST /orders` con `items` de dos productos | **201**: **un** pedido con **dos** líneas, `total` = 17.675 (derivado de las líneas) |
| `POST /orders` con `price`/`unitPrice` en la línea | **201** con `unitPrice` = 8.832 (el del catálogo): el cliente no manda el precio |
| `GET /orders/mine` (comprador) | **200** con `items[]` y `total` |
| `GET /orders/business` (dueño) | **200** con `items[]` y `total` |
| `GET /orders/business` como `BUYER` | **403** |
| `POST /orders` con `items: []` | **400** "El carrito está vacío" |
| `POST /orders` que excede el stock (3 de 2) | **400** "No hay stock suficiente", **y no quedó ninguna línea ni reserva** (la transacción se revierte entera) |
| `POST /orders` que sí alcanza (1 con stock + 1 sin) | **201**: la reserva del lote sale en `order_batch_allocations` |
| `PATCH /orders/:id/payment` y `/status` | **200** con las líneas |

**Dos correcciones que el e2e no vio y el `tsc` sí**: la entidad `Order` quedó con `items` (una relación `OneToMany`) y `orders.productId`/`quantity`/`unitPrice`/`productName` desaparecieron; el `Order` del controller ahora es el `OrderView` (con `items` y `total`), no la entidad.

**Un detalle de concurrencia que se resolvió al escribirlo**: las líneas con control de stock se reservan **ordenadas por `productId`**. Dos carritos con los mismos productos en distinto orden bloqueaban los lotes en orden contrario y podían esperarse mutuamente.

### L4 — 2026-11-20 — T5-T6: el frontend (evidencia)

**Cómo se hizo**: el frontend lo escribió un subagente (`gentle-ai-worker`) y el parent revisó el diff completo, corrigió lo que estaba mal y lo commiteó. El subagente **borró un archivo fuera de la superficie autorizada** (`use-orders-by-product.ts`): lo hizo porque la tarea pedía borrar la función `listOrdersByProduct` que lo dejaba sin compilar, y el archivo no tenía ningún uso. El parent lo verificó (`grep` de usos: cero) y lo aceptó.

**Lo que el parent corrigió**:

1. **El selector del contador del carrito leía el store por detrás de zustand**: `useCart((s) => s.totalUnits())`, y `totalUnits()` hacía `get().items` por dentro. Un selector así puede responder con un valor que no corresponde al estado que disparó el render. Ahora el selector **deriva** del estado que zustand le pasa (`s.items.reduce(...)`), y los getters `totalUnits()`/`productCount()` del store (que quedaban sin uso y eran la misma trampa) se borraron.
2. **`cartUnits()` de `lib/cart.ts` quedó sin uso** y se borró.

**El store del carrito, verificado** (prueba compilada con esbuild **fuera del worktree**, contra el archivo real, con un `localStorage` shim): 7 comprobaciones en verde — suma y clampea a 10, tope de 20 productos, quitar/vaciar, lo que se persiste son **sólo** las líneas (`partialize`), y la rehidratación sanea un payload sucio (99+2 → 10, id vacío fuera, cantidad no numérica → 1, duplicados fusionados).

**Compilación**: `npm run typecheck` y `npm run build` del web en verde (el aviso de chunk >500 kB es preexistente).

**e2e**: el checkout se probó **a través del proxy del dev server** (`POST http://127.0.0.1:5174/api/orders` con el cuerpo que manda el frontend): **201** con un pedido y sus dos líneas.

### L5 — 2026-11-20 — el bug que sólo apareció en el e2e

`GET /orders/by-product/:productId` respondía **500** con *"syntax error at or near order"*. La causa: el query builder usaba el alias **`order`** para la tabla `orders`, y **`order` es una palabra reservada en SQL**. Los specs no lo veían porque el builder está mockeado: el mock no genera SQL.

El arreglo es usar el alias `o`, y hay un spec nuevo que **fija el alias** (`expect(orders.createQueryBuilder).toHaveBeenCalledWith('o')`) para que el bug no vuelva. Verificado contra la API real: la ruta responde **200** con los 3 pedidos que contienen el producto.

**La lección (la misma de `catalogo-permanente` L5 y `insumos-inventario` L8): los specs con repos mockeados no ven los errores de SQL real. El e2e contra el Postgres local es el único que los ve.**

### L6 — 2026-11-20 — verificación final (T7)

- **Suite**: API **44 suites / 562 tests** en verde (antes de la feature: 44 suites / 546 tests: +16).
- **Compilación**: `npx tsc --noEmit` del API en 0; `npm run typecheck` y `npm run build` del web en verde.
- **Migración**: aplicada, revertida y reaplicada contra el Postgres local; el `down` funciona y el esquema final quedó verificado.
- **Base local**: los datos del e2e se borraron (`orders`, `order_items`, `production_batches`, la cuenta del comprador de prueba y el producto de prueba). Quedó el producto "Torta" que ya estaba.
- **El cambio está contenido**: en el API, los archivos tocados por la feature son **sólo** del módulo `orders` (más el registro de la entidad en `app.module.ts` y `data-source.ts`). `auth`, `products`, `production`, `recipes` e `ingredients` **no** tienen ni una línea de diferencia.

### L7 — 2026-11-20 — la verificación independiente (riesgo item 1)

La migración reescribe la tabla `orders`, así que la feature escaló a **item 1** y corrió una **verificación independiente** (`gentle-ai-verify`, dos rondas). **Sin bloqueantes**, pero con hallazgos que se corrigieron:

| # | Hallazgo | Corrección | Commit |
|---|---|---|---|
| 1 | El cuerpo viejo (sin `items`) respondía con tres mensajes, el primero era el de "20 productos" y uno estaba en inglés | Las reglas del carrito pasaron al **service** (mensajes limpios y únicos); el DTO sólo comprueba la forma | `f4452c8` |
| 2 | El mensaje del DTO anidado salía con el path (`items.0.…`) | Los mensajes de campo van en español y el **web** limpia el path | `f4452c8`, `c77d49a` |
| 3 | El `down` elegía la línea al azar: las líneas de un pedido nacen con el mismo `createdAt` y el desempate lo decidía el uuid | `order_items.position` (el lugar de la línea en el carrito); el `down` ordena por `position` | `f4452c8` |
| 4 | El `up` no era re-ejecutable ni actualizaba una base ya migrada | `IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS "position"` y backfill sólo si `orders` todavía tiene `productId` | `70201ce` |
| 5 | El push contaba los productos en vez de listarlos (D9) | `describeItems` los lista | `f4452c8` |
| 6 | El doc del tracker decía `createdAt timestamptz` y la migración crea `TIMESTAMP` | El doc dice `timestamp` y agrega la fila de `position` | `f4452c8` |
| 7 | El API emitía un mensaje en inglés de class-validator cuando `items` no era una lista de objetos | Validador propio (`is-cart-lines.constraint.ts`) y `@ValidateNested` con mensaje español | `70201ce` |

**El `down` con varias líneas**: conserva la de `position` 0 (la primera del carrito) y pierde las demás. Es *best-effort* y está escrito en la migración.

**Una nota que quedó**: las líneas de un pedido **anterior** al upgrade quedan todas con `position = 0` (su orden original no está en la base), así que para esos pedidos el `down` seguiría desempateando por uuid. Los pedidos nuevos sí tienen la posición correcta.

**Otra lección que se repite**: los specs con repos mockeados no ven ni los errores de SQL real (el alias `order` reservado) ni los mensajes del pipe (los paths y el idioma). Sólo el e2e y una verificación independiente los ven.

### L8 — 2026-11-20 — decisiones de diseño que se tomaron sin preguntar al usuario

### L9 — 2026-11-20 — cambio de requisito: el CRUD de usuarios reemplaza a las invitaciones

El usuario cambió el enfoque del alta del equipo (tracker `odd/tasks/usuarios-del-negocio.md`): el dueño **crea la cuenta** en un CRUD de usuarios del panel, con la contraseña **escrita a mano o generada**, y le **manda las credenciales por correo**. El flujo de invitaciones (tabla `invitations`, `POST /auth/invitations`, `POST /auth/invitations/accept` y las pantallas correspondientes) **se borra**.

**Qué NO se reescribe acá**: los specs de este tracker se dejan como están; esta anotación dice qué cambió y por qué.

**Lo que cambia en este tracker**: la nota de que "el personal entra por invitación del dueño (`POST /auth/invitations`, sólo `OWNER`)" queda desactualizada: el dueño crea la cuenta desde el panel y manda las credenciales por correo.

**Lo que NO cambia**: todo lo demás de la entrega (el carrito en el navegador, el checkout como una compra, el snapshot por línea y la reserva de stock).
