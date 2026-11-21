# Feature: compras

> **Objetivo**: que una compra sea **un documento**: una cabecera con N líneas de insumos, fecha, proveedor y total. Hoy hay que abrir N diálogos para registrar una visita al proveedor.
> **Rama**: `feat/compras`, apilada sobre `feat/usuarios-del-negocio` → `feat/vistas-publica-admin` → … → `feat/secure-auth` (todas sin mergear).
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las once entregas anteriores).
> **Runner**: API `jest`; el web **no tiene runner de tests** (typecheck + build + capturas + e2e con `curl`).

## Por qué

El módulo de insumos (F5) ya tiene el stock real: una compra por insumo, un consumo por lote de producción, y el stock computado como *compras − consumos*. Lo que le falta es el **documento**: una compra de verdad es una visita al proveedor con ocho cosas y una factura, y hoy eso son ocho diálogos, sin fecha de compra ni total, y sin ninguna pantalla donde se vea lo que se compró.

El plan completo que el usuario pidió ("un módulo de compras e inventario") tiene tres fases. **Esta es la primera**:

| Fase | Qué es | Estado |
|---|---|---|
| **P1 — Compras** | la cabecera de compra con N líneas, el catálogo de proveedores y la pantalla de compras | **este tracker** |
| **P2 — Inventario** | pantalla de inventario con stock mínimo, alertas, valor del stock y "qué hay que comprar"; y el fin del interruptor de control de stock de los insumos | pendiente |
| **P3 — Merma y ajustes** | libro de movimientos, merma, ajuste por conteo físico y el costo FIFO por precio de compra | pendiente |

## Specs

- **S1 — El encargo**: *"para los insumos, deberiamos manejar o tener un modulo de compras e inventario, primero definamos un plan antes de implementar esto nuevo que te estoy pidiendo"*.
- **S2 — La compra es un documento**: *"Cabecera con N líneas"*. Una compra tiene fecha, proveedor (opcional), notas (opcional), N líneas de insumos y un total. **La compra suelta por insumo se mantiene**: el diálogo que ya existe en la fila del insumo sigue ahí, y ahora crea también su cabecera de una línea.
- **S3 — Los proveedores son un catálogo**: *"Catálogo de proveedores"*. Nombre único (sin distinguir mayúsculas), teléfono y notas opcionales. Se pueden editar. **No se borran si tienen compras registradas** (409 con un mensaje claro): la historia de lo comprado no se rompe.
- **S4 — Quién puede comprar**: las compras y el registro de producción son del **equipo** (dueño y empleado), igual que el resto del catálogo base. *(La merma y el ajuste por conteo, que son de P3, son **sólo del dueño**: *"1-solo dueno"*.)*
- **S5 — El precio se corrige a mano**: *"2-se mantiene la correccion manual"*. Editar el precio de un insumo a mano sigue siendo válido y reprecia sus recetas y sus productos, como hoy. El panel muestra el **último pagado** al lado del precio actual cuando los dos difieren.
- **S6 — El stock inicial lo carga el dueño**: *"3-yo lo cargo con compras normales"*. No hay carga inicial ni atajo: el stock arranca en cero y sube con las compras de siempre.
- **S7 — El stock no cambia de regla**: P1 no toca cómo se calcula el stock (sigue siendo *Σ compras − Σ consumos*) ni el interruptor `ingredients.stockTracked` (que se borra en P2).
- **S8 — La compra es una transacción**: o se registra la cabecera, sus líneas, el precio nuevo de los insumos y el reprecio de las recetas y productos, o no queda nada.
- **S9 — Validación de la compra**: la cantidad y el precio se mandan en la **unidad de compra** (lo que el negocio piensa: "3 KG a S/ 6.50 el KG") y el backend los convierte a unidades de uso. La cantidad es mayor que cero, el precio no es negativo, **el mismo insumo no puede repetirse en la misma compra** (400 con un mensaje claro) y un insumo que no existe es 404.
- **S10 — El reprecio ocurre una vez**: la compra escribe el precio de cada insumo y, al final, reprecia las recetas que los usan y los productos de esas recetas. El costo de la receta sigue saliendo del **precio actual** del insumo (no del FIFO: eso es P3).
- **S11 — Contrato de API**:

  | Método | Ruta | Body | Respuesta | Estados |
  |---|---|---|---|---|
  | GET | `/purchases` | – | `200 PurchaseOrderView[]` (de la más reciente a la más antigua; acepta `from`, `to`, `supplierId`) | 401, 403 |
  | GET | `/purchases/:id` | – | `200 PurchaseOrderView` | 401, 403, 404 |
  | POST | `/purchases` | `{purchasedAt?, supplierId?, supplierName?, notes?, lines: [{ingredientId, quantity, unitPrice}]}` | `201 PurchaseOrderView` | 400, 401, 403, 404, 409 |
  | GET | `/suppliers` | – | `200 SupplierView[]` | 401, 403 |
  | POST | `/suppliers` | `{name, phone?, notes?}` | `201 SupplierView` | 400, 401, 403, **409 (nombre repetido)** |
  | PATCH | `/suppliers/:id` | `{name?, phone?, notes?}` | `200 SupplierView` | 400, 401, 403, 404, 409 |
  | DELETE | `/suppliers/:id` | – | `204` | 401, 403, 404, **409 (tiene compras)** |

  ```ts
  interface PurchaseOrderView {
    id: string;
    purchasedAt: string;
    supplierId: string | null;
    supplierName: string | null;
    notes: string | null;
    lines: PurchaseLineView[];
    total: number;
    createdById: string;
    createdByName: string;
    createdAt: string;
  }
  interface PurchaseLineView {
    id: string;               // la fila de ingredient_purchases
    ingredientId: string;
    ingredientName: string;
    quantity: number;         // en unidades de uso
    unitPrice: number;        // por unidad de uso
    purchaseQuantity: number; // en unidad de compra
    purchaseUnitPrice: number;
    lineTotal: number;        // purchaseQuantity × purchaseUnitPrice
  }
  interface SupplierView {
    id: string;
    name: string;
    phone: string | null;
    notes: string | null;
    purchasesCount: number;
    lastPurchaseAt: string | null;
    totalSpent: number;
    createdAt: string;
  }
  ```
- **S12 — La UI**: en el panel, una sección **Compras** (en el rail, con el equipo) con la lista de compras (fecha, proveedor, nº de líneas, total, quién) y el botón **Registrar compra** (fecha, proveedor, N líneas con insumo/cantidad/precio y el total al pie). Los **proveedores** se administran en la misma sección (una pestaña o una tarjeta aparte): alta, edición y la lista con cuántas compras y cuánto se gastó. El diálogo de compras que vive en la fila del insumo **se mantiene** y crea su cabecera de una línea.
- **S13 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, `ValidationPipe` con `whitelist: true`, specs unitarias con repos mockeados **más** un e2e con `curl` contra el Postgres local, mensajes al usuario en español **neutral sin voseo**, código e identificadores en inglés, newline final, Conventional Commits, **sin atribución de IA**.
- **S14 — Sin merge, sin push, sin deploy**: el merge y el deploy son del usuario.

## Tareas

- [x] **T1** — Tracker + rama `feat/compras` + espejo Engram — Spec: S1 — route: inline
- [x] **T2** — API: esquema y migración — `suppliers`, `purchase_orders`, `purchaseOrderId` y `supplierId` en `ingredient_purchases`, y el backfill que deja **toda** compra con cabecera — Spec: S2, S3, S7 — route: subagente — commit: `464c104`
- [x] **T3** — API: servicio de compras (cabecera + líneas + reprecio) y endpoints `/purchases` — Spec: S2, S8-S11 — route: subagente — commit: `464c104`
- [x] **T4** — API: catálogo de proveedores y endpoints `/suppliers` — Spec: S3, S11 — route: subagente — commit: `464c104`
- [x] **T5** — API: specs del servicio, del controller y de la migración (RED primero) — Spec: S2, S3, S8-S11 — route: subagente — commit: `464c104`
- [x] **T6** — Web: tipos, `lib` y hooks de compras y proveedores — Spec: S11 — route: subagente — commit: `ddef1bf`
- [x] **T7** — Web: la sección Compras (lista, diálogo de compra, proveedores) en el panel — Spec: S12 — route: subagente — commit: `ddef1bf`
- [x] **T8** — Verificación: suite del API, `tsc`, typecheck + build del web, migración aplicada **y revertida** y reaplicada, e2e con `curl` y capturas — Spec: S2-S11 — route: inline
- [x] **T9** — Cierre: tracker cerrado, espejo Engram, memoria de continuidad — Spec: S14 — route: inline

## Log

### L1 — 2026-11-21 — pedido del usuario (verbatim)

> "para los insumos, deberiamos manejar o tener un modulo de compras e inventario, primero definamos un plan antes de implementar esto nuevo que te estoy pidiendo"

### L2 — 2026-11-21 — las decisiones del usuario

1. **Los insumos también se controlan siempre** (como los productos): se borra `ingredients.stockTracked`. Es de **P2**, porque tiene una consecuencia que hay que ver venir: **la producción se bloquea** si un insumo de la receta no tiene compras.
2. **La compra es una cabecera con N líneas** (y la compra suelta por insumo se mantiene).
3. **Los proveedores son un catálogo.**
4. **La merma y el ajuste por conteo son sólo del dueño** (*"1-solo dueno"*); las compras y el registro de producción son del equipo.
5. **La corrección manual del precio se mantiene** (*"2-se mantiene la correccion manual"*): el panel muestra el último pagado al lado del precio actual cuando difieren.
6. **El stock inicial lo carga el dueño con compras normales** (*"3-yo lo cargo con compras normales"*): no hay carga inicial.

### L3 — 2026-11-21 — el estado real que encontró el plan

- F5 ya dejó: `ingredient_purchases` (una compra de **un** insumo), `ingredient_consumptions` (lo que tomó cada lote), el stock computado (*Σ compras − Σ consumos*) y el flujo del precio (compra → `ingredients.purchasePrice` → recetas → productos).
- Lo que faltaba: la compra como documento, el historial de compras, el catálogo de proveedores, la pantalla de inventario, la merma y el ajuste.
- `ingredients.stockTracked` es opt-in **desde F5**, con una razón que sigue en pie: "no todos los insumos se pesan (una pizca de sal no), y encender el conteo sin una compra inicial dejaría la producción bloqueada". Con la decisión 1 del usuario, esa razón se resuelve con la compra inicial a la que el usuario dice que va a cargar.

### L4 — 2026-11-21 — decisiones de diseño que se tomaron al escribir las specs

1. **El modelo de datos**: `purchase_orders` es la cabecera y `ingredient_purchases` es la **línea** (le agregan `purchaseOrderId` y `supplierId`). No se duplica la historia: la fila de compra sigue siendo la que suma al stock y la que consume el cálculo del stock.
2. **La migración hace el backfill**: cada compra que ya existe recibe su cabecera de una línea. Así **toda** compra tiene cabecera y la pantalla de compras muestra la historia entera, sin filas sueltas. El `down` borra las tablas nuevas y la columna.
3. **El proveedor es texto libre con Entity**: `supplierId` apunta al catálogo y `supplier` (el texto que ya existe) queda como **snapshot** del nombre, por si el proveedor se borra o se renombra.
4. **Borrar un proveedor con compras se rechaza (409)**: la historia de lo comprado no se rompe ni se vuelve huérfana.
5. **El total es derivado** de las líneas (como el total del pedido): no es una columna que pueda quedar vieja. El **precio de la línea sí es snapshot**: es lo que se pagó ese día.
6. **La compra suelta por insumo sigue**: el diálogo de la fila del insumo llama al mismo servicio con una línea, así que también crea su cabecera. No hay dos caminos de registro.
7. **Las compras y el registro de producción son del equipo** (`canManageCatalog`, que es dueño y empleado). La merma y el ajuste (P3) serán sólo del dueño, con su propio `@Roles('OWNER')`.

### L5 — 2026-11-21 — qué se entregó

**API** (commit `464c104`):

- **Migración `1700000021000-Purchases`**: tablas `suppliers` (nombre único por `lower(name)`) y `purchase_orders` (día, proveedor, nombre del proveedor como snapshot, notas, autor); `ingredient_purchases` gana `purchaseOrderId` (NOT NULL después del backfill) y `supplierId`. El **backfill** le da a cada compra vieja su cabecera de una línea con una columna temporal (`tmpPurchaseId`) y un `UPDATE ... FROM` con CTE: el enlace es exacto y no depende de fechas ni autores repetidos. El `down` borra las tablas y las columnas.
- **`PurchasesService`**: `POST /purchases` escribe cabecera, líneas, precio nuevo de los insumos y reprecio de recetas y productos **en una transacción**; `GET /purchases` (con `from`, `to`, `supplierId`) y `GET /purchases/:id`.
- **`SuppliersService`**: `GET/POST /suppliers`, `PATCH/DELETE /suppliers/:id`. Nombre único sin distinguir mayúsculas (409), y **no se borra un proveedor con compras** (409): la historia no se rompe. `phone` y `notes` aceptan `null` para limpiarlos.
- **Una sola puerta**: `POST /ingredients/:id/purchases` (la ruta vieja, con su body y su respuesta de siempre) ahora pasa por `PurchasesService.registerPurchase` y **también crea su cabecera**. `InventoryService.registerPurchase` se borró (escribía líneas sin cabecera, imposible con `purchaseOrderId` NOT NULL).
- **El precio sigue fluyendo**: la compra escribe `ingredients.purchasePrice` y reprecia las recetas que lo usan y los productos de esas recetas, dentro de la misma transacción.
- `src/common/lima-day.ts`: los días de Lima compartidos por las dos tablas (extracción, no copia; el spec de pedidos sigue verde).

**Web** (commit `ddef1bf`, subagente + revisión del parent):

- `lib/purchases.ts` con los tipos de S11 y las llamadas; `hooks/use-purchases.ts` con las factorías de claves y las mutaciones (la de compra invalida también los insumos y los productos, porque el precio se movió).
- La sección **Compras** en el panel (`/admin/purchases`, entrada en el rail con `canManageCatalog`): la lista de compras (fecha, proveedor, nº de líneas, total, quién) con el diálogo del detalle, el formulario de una compra con N líneas y el total al pie, y el catálogo de proveedores con sus compras y su gasto.
- Las acciones de fila son **iconos con tooltip**, como el resto del panel.

### L6 — 2026-11-21 — verificación observada

- **RED primero** (del subagente): con las specs escritas y la implementación retirada, las 5 suites nuevas no corren (`TS2307`); y una **mutación** quitando el guard del insumo repetido, el total derivado y el 409 del borrado, hace fallar exactamente 4 tests.
- **Suite del API**: **54 suites / 652 tests** en verde. `tsc --noEmit` en 0. `prettier --check` en verde sobre los archivos nuevos.
- **Web**: `npm run typecheck` y `npm run build` en 0.
- **Migración**: aplicada, revertida y reaplicada contra el Postgres local, **con el backfill probado de verdad**: se insertó una compra vieja (sin cabecera), se revirtió la migración (la compra conservó sus datos), se reaplicó (la compra recibió su cabecera con el snapshot del proveedor y el autor correctos) y se limpió.
- **e2e contra la API real** (`pedidos-api/.atl/e2e-compras.mjs`, 22 comprobaciones): alta de dos insumos de prueba y de un proveedor, **compra de dos líneas** (201, con el total derivado de 27.90, las líneas en las dos unidades y ordenadas por nombre de insumo), proveedor repetido → **409**, insumo repetido → **400**, insumo inexistente → **404**, compra sin líneas → **400**, la lista y el detalle, el precio del insumo igual al último pagado, el proveedor contando 1 compra y S/ 27.90 gastados, y el borrado de un proveedor con compras → **409**. La base local quedó como estaba.
- **Differential check**: `POST /ingredients/:id/purchases` y `GET /ingredients/:id/purchases` responden **exactamente** la misma forma de antes (los mismos 11 campos), verificado contra la API real y pineado con `toEqual` en el spec.
- **Capturas**: la sección Compras con la compra y el proveedor, el diálogo de registro con dos líneas, y el detalle de la compra con las unidades y el total.

### L7 — 2026-11-21 — decisiones que tomaton los subagentes y notas

1. **`POST /purchases` nunca devuelve 409**: no hay regla de conflicto en el encargo (el insumo repetido es 400). El 409 de S11 para esa ruta queda sin uso.
2. **Un nombre de proveedor escrito a mano que coincide con el catálogo (sin distinguir mayúsculas) enlaza la compra a ese proveedor**; si no coincide, queda como texto libre. Así las compras del diálogo del insumo también cuentan en el catálogo.
3. **Las líneas de una compra se devuelven ordenadas por nombre de insumo**: las líneas se escriben juntas y no tienen orden propio, y una lista que se mueve en cada lectura es una lista que nadie puede leer.
4. **El backfill no crea proveedores a partir de los textos viejos**: el `supplierId` queda en null y el nombre viejo queda como snapshot. Crear catálogo basura no lo pedía el encargo.
5. **El total es invariante al factor de conversión**: `lineTotal = (cantidad ÷ factor) × (precio × factor) = cantidad × precio`, así que cambiar la unidad de compra de un insumo no mueve el dinero de la historia (sólo cambia cómo se muestra la cantidad, que es lo correcto).
6. **`ingredient_purchases.purchaseOrderId` es NOT NULL**: el único punto de escritura es `PurchasesService`. Una escritura futura de líneas por otro camino rompería el INSERT.

### L8 — 2026-11-21 — lo que sigue

- **P2 (inventario)**: la pantalla de inventario con el stock de todos los insumos, el **stock mínimo**, las alertas, el valor del stock y la lista de "qué hay que comprar" (que prellena la compra); y el fin del interruptor `ingredients.stockTracked` (decisión del usuario: **todo insumo se controla siempre**, lo que **bloquea la producción** si un insumo de la receta no tiene compras).
- **P3 (merma, ajustes y FIFO)**: el libro de movimientos, la merma, el ajuste por conteo físico (**sólo del dueño**) y el costo FIFO por precio de compra (que **no** cambia el precio de venta: alimenta el informe de costo real y la valorización).
- Sin merge, sin push, sin deploy: siguen siendo decisiones del usuario.
