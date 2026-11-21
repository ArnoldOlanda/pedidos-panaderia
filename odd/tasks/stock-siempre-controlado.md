# Feature: stock-siempre-controlado

> **Objetivo**: que **todo** producto se venda desde sus lotes de producción: se elimina el interruptor de "control de stock" por producto.
> **Rama**: `feat/usuarios-del-negocio` (apilada sobre `feat/vistas-publica-admin` → … → `feat/secure-auth`, todas sin mergear).
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las diez entregas anteriores).

## Por qué

El catálogo tenía un interruptor por producto: con el control apagado, el producto se vendía sin unidades (como en la versión anterior del sistema); con el control encendido, se vendía desde los lotes de producción. El negocio está **migrando** al sistema nuevo: lo que no se va a migrar es la forma de vender sin stock. Un producto es lo que el negocio produjo, y lo que no se produjo no se vende.

El interruptor era, además, una trampa: un producto sin lotes de producción quedaba "sin control de stock" y se podía vender sin límite; al prendérselo, de golpe pasaba a estar agotado.

## Specs

- **S1 — El encargo**: *"los productos siempre debden controlar stock, estamos migrando de la version anterior al sistema pero no queremos retrocompatibilidad"*.
- **S2 — Sin interruptor**: no existe la forma de vender un producto sin stock. La columna `products.stockTracked` **se borra** (migración `1700000020000`), el endpoint `PATCH /products/:id/stock` desaparece y el botón del panel se va.
- **S3 — El stock es siempre un número**: `available` es `number` y nunca `null`. `null` significaba "no controlado"; ahora un producto sin lotes tiene **cero** unidades, que es otra cosa.
- **S4 — Agotado es agotado**: un producto con cero unidades sale agotado en el catálogo público y no se puede pedir (ya era así para los productos con control; ahora es para todos).
- **S5 — El checkout reserva siempre**: toda línea del pedido reserva unidades del lote que vence primero; si no alcanzan, el pedido se rechaza con *"No hay stock suficiente"* y no se reserva ni una unidad.
- **S6 — Los insumos no se tocan**: el interruptor de los **insumos** es otra cosa (decide si una compra se cuenta y si la producción la consume). Sigue igual.
- **S7 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator`, specs unitarias con repos mockeados **más** un e2e con `curl` contra el Postgres local, mensajes en español **neutral sin voseo**, código en inglés, Conventional Commits, **sin atribución de IA**.
- **S8 — Sin merge, sin push, sin deploy**: el merge y el deploy son del usuario.

## Tareas

- [x] **T1** — API: quitar `stockTracked` del producto (entidad, migración `1700000020000`, service, controller, DTO) — Spec: S2, S3 — route: inline
- [x] **T2** — API: el checkout reserva unidades de toda línea, sin el filtro por el flag — Spec: S5 — route: inline
- [x] **T3** — API: specs (RED primero) del service, del controller, del checkout y de la migración — Spec: S2-S5 — route: inline
- [x] **T4** — Web: fuera el interruptor del catálogo (tabla, tarjeta, hook, tipos y la vista pública) — Spec: S2, S3 — route: subagente (`gentle-ai-worker`) + revisión del parent
- [x] **T5** — Verificación: suite del API, `tsc`, typecheck y build del web, migración ida y vuelta, e2e con `curl` y capturas — Spec: S2-S5 — route: inline

## Log

### L1 — 2026-11-21 — pedido del usuario (verbatim)

> "los productos siempre debden controlar stock, estamos migrando de la version anterior al sistema pero no queremos retrocompatibilidad"

### L2 — 2026-11-21 — qué se entregó

**API** (commit `feat(api)`):

- `products.stockTracked` **desaparece**: la entidad ya no lo declara y la migración `1700000020000-DropProductStockTracked` dropea la columna (el `down` la vuelve a poner, para que el revert sea simétrico).
- `PATCH /products/:id/stock` responde **404** y `UpdateProductStockDto` se borra.
- `available` es siempre un **número**: `available = stock?.available ?? 0`, y `soldOut` es `true` cuando la visibilidad es `SOLD_OUT` **o** no quedan unidades.
- El checkout reserva unidades de **toda** línea: se quitó el filtro `stockTracked` (el orden por `productId` se mantiene: es lo que evita el deadlock entre dos carritos).

**Web** (commit `feat(web)`, subagente + revisión del parent):

- Se borra `components/products/product-stock-actions.tsx`, el hook `useUpdateProductStock` y la llamada `PATCH /products/:id/stock`.
- La columna **Stock** del panel y la fila **Stock** de la tarjeta muestran siempre las unidades (nunca *"Sin control de stock"*).
- `PanelProduct` pierde `stockTracked`; `Product.available` pasa de `number | null` a `number`.
- La vista pública no cambia lo que ve el comprador: *"Quedan N"*, la insignia **Agotado** y el botón de agregar al carrito deshabilitado siguen igual.

### L3 — 2026-11-21 — verificación observada

- **RED primero**: 7 tests en rojo (el service, el controller, el checkout y la spec de la migración) antes de tocar la implementación.
- **Suite del API**: **49 suites / 610 tests** en verde; `tsc --noEmit` del API en 0.
- **Web**: `npm run typecheck` y `npm run build` en 0.
- **Migración**: aplicada, revertida (la columna volvió) y reaplicada (la columna no está) contra el Postgres local.
- **e2e con `curl`** contra la API real:

| Prueba | Resultado |
|---|---|
| `GET /products/catalog` sin lotes | `available: 0`, `soldOut: true` |
| `GET /products` (panel del dueño) | sin `stockTracked`, `available: 0` |
| `PATCH /products/:id/stock` | **404** |
| `POST /production/batches` (5 unidades, vence en 7 días) | **201** |
| `POST /orders` (2 unidades) | **201**, y el catálogo pasó a `available: 3` |
| `POST /orders` (10 unidades, hay 3) | **400** "No hay stock suficiente", sin reservar nada |
| `DELETE /production/batches/:id` | **204**, el catálogo volvió a `available: 0` |

- **Base local**: como se la encontró (0 pedidos, 0 lotes, 0 allocations, el comprador de prueba borrado).
- **Capturas**: el panel muestra "0 unidades" y sin interruptor; la tienda muestra el producto **Agotado**.

### L4 — 2026-11-21 — lo que queda abierto

- **El producto que hay en la base local no se puede pedir** hasta que se registre producción (un lote con unidades y vencimiento). Es el comportamiento pedido, no un defecto: lo que no se produjo no se vende.
- El **interruptor de los insumos** sigue existiendo (S6): decide si una compra se cuenta y si la producción la consume. No se pidió tocarlo.
- La migración **descarta el dato** del flag (era un booleano): al desplegar, los productos quedan con el control siempre activo.
