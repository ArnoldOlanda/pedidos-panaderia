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
- [ ] **T2** — API: esquema y migración — `suppliers`, `purchase_orders`, `purchaseOrderId` y `supplierId` en `ingredient_purchases`, y el backfill que deja **toda** compra con cabecera — Spec: S2, S3, S7 — route: subagente
- [ ] **T3** — API: servicio de compras (cabecera + líneas + reprecio) y endpoints `/purchases` — Spec: S2, S8-S11 — route: subagente
- [ ] **T4** — API: catálogo de proveedores y endpoints `/suppliers` — Spec: S3, S11 — route: subagente
- [ ] **T5** — API: specs del servicio, del controller y de la migración (RED primero) — Spec: S2, S3, S8-S11 — route: subagente
- [ ] **T6** — Web: tipos, `lib` y hooks de compras y proveedores — Spec: S11 — route: subagente
- [ ] **T7** — Web: la sección Compras (lista, diálogo de compra, proveedores) en el panel — Spec: S12 — route: subagente
- [ ] **T8** — Verificación: suite del API, `tsc`, typecheck + build del web, migración aplicada **y revertida** y reaplicada, e2e con `curl` y capturas — Spec: S2-S11 — route: inline
- [ ] **T9** — Cierre: tracker cerrado, espejo Engram, memoria de continuidad — Spec: S14 — route: inline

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
