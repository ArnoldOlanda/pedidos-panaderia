# Feature: operacion-del-negocio

> **Estado al abrir**: trackeando, rama `feat/operacion-del-negocio` (apilada sobre `feat/buyer-account`, que sigue sin mergear). Cubre **F1** (tablero del negocio) y **F2** (ciclo de vida del pedido) del plan `pedidos-pasteleria-plan` de Engram, y cierra **T10** de `odd/tasks/secure-auth.md`.

El negocio necesita **operar sus pedidos**: que cualquier empleado vea todos los pedidos del negocio (no sólo los de los productos que él publicó), que el pedido tenga un **canal de entrega** (delivery / recojo en tienda) y un **medio de pago** declarado por el comprador (Yape / efectivo), y que el **empleado confirme el pago** a mano.

## Por qué

Hoy la gestión de pedidos cuelga del producto: `GET /orders/by-product/:productId` sólo responde al **dueño del producto** y el tablero del frontend es un selector de "mis productos de hoy". En un negocio con empleados, el empleado que atiende el mostrador no ve los pedidos que otro publicó, y el pedido no tiene forma de registrar **cómo** se entrega ni **cómo** se paga. Sin eso, "cobrar y despachar" es trabajo manual fuera de la app.

## Specs

- **S1 — El encargo**: *"los empleados pueden ver los pedidos del negocio, el ciclo de vida del pedido: deberiamos poder aceptar pagos con yape, entrega por delevery y recojo en tienda"*.
- **S2 — Yape es medio de pago, no canal**: *"el canal de entrega seria delivery o recojo en tiendad, yape es un medio de pago asi como efectivo, no te vas a confundir de conceptos."* → el canal de entrega tiene **dos** valores (`DELIVERY`, `PICKUP`); el medio de pago tiene **dos** valores (`YAPE`, `CASH`). Son ejes distintos y no se mezclan.
- **S3 — La confirmación del pago es manual**: *"Confirmación manual del empleado"* → no hay integración con Yape (no existe API pública de comercio para Yape). El comprador declara con qué va a pagar y **el empleado marca el pedido como pagado** cuando lo verifica. El estado `PAGADO` lo pone el negocio.
- **S4 — Delivey es despacho manual**: *"Despacho manual, la app registra el canal"* → no hay integración con la API de Delivey. El canal `DELIVERY` significa "entrega a domicilio" y el local lo despacha como pueda (incluido Delivey); la app sólo registra el canal.
- **S5 — El canal lo elige el comprador**: *"El comprador lo elige al pedir"* → el comprador marca `delivery` o `recojo en tienda` al hacer el pedido. Si pide delivery, la **dirección es obligatoria**; si recoge en tienda, **no hace falta dirección** y el pedido se anota con la dirección vacía. El negocio puede corregir el canal después.
- **S6 — El medio de pago lo declara el comprador**: *"El comprador declara cómo va a pagar"* → el comprador elige `Yape` o `Efectivo` al pedir; el pedido lo guarda y el personal lo confirma.
- **S7 — El tablero es del negocio, no del producto**: los empleados ven **todos** los pedidos del negocio con filtro por estado y por fecha; la autorización deja de colgar del `createdById` del producto y pasa a ser la pertenencia al **negocio** del pedido.
- **S8 — El empleado ve los costos**: *"1- si el empleado puede ver los costos para poner un precio a un producto."* → las **lecturas** de recetas e insumos quedan en `@Roles('OWNER','EMPLOYEE')` (excluyendo explícitamente al `BUYER`), las **escrituras** siguen siendo sólo del dueño, y la UI habilita las pantallas de catálogo al empleado ocultando crear/editar/borrar. Cierra **T10** de `odd/tasks/secure-auth.md`.
- **S9 — Sin despliegue**: *"exceptuando el despliegue ya que si bien el sistema esta en produccion es mas un ambiente de 'staging' que aun nadie lo esta usando, por ende no hay premura de hacer deploy"* → esta entrega **no** se mergea, **no** se pushea y **no** se despliega. Merge y deploy siguen siendo decisiones del usuario.
- **S10 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, specs unitarias con repos mockeados **más** un e2e con `curl` contra el Postgres local (lo único que ve los errores de metadata de TypeORM y de SQL real), mensajes al usuario en español **neutral sin voseo**, código e identificadores en inglés, newline final en todos los archivos.
- **S11 — Git**: sin atribución de IA (ni trailer `Co-Authored-By` ni identidad de autor IA), Conventional Commits, merges `--no-ff` con mensaje `Merge branch '<rama>'`.

## Contrato de API (lo implementa el backend, lo consume el frontend)

### Enum y columnas nuevas en `orders`

| Columna | Tipo | Notas |
|---|---|---|
| `businessId` | uuid NOT NULL, FK `businesses` | el negocio del pedido (backfill desde el creador del producto) |
| `deliveryChannel` | enum `DELIVERY` \| `PICKUP`, NOT NULL, default `DELIVERY` | canal de entrega |
| `paymentMethod` | enum `YAPE` \| `CASH`, NOT NULL, default `CASH` | medio de pago declarado por el comprador |
| `paymentStatus` | enum `PENDING` \| `PAID`, NOT NULL, default `PENDING` | lo cambia el personal |
| `paidAt` | timestamptz NULL | cuándo se confirmó el pago |

`status` sigue siendo el estado de preparación/entrega: `PENDIENTE` → `LISTO` → `ENTREGADO` (`ENTREGADO` significa "entregado" en delivery y "recogido" en tienda).

### Rutas

| Método | Ruta | Cuerpo | Respuesta | Reglas |
|---|---|---|---|---|
| POST | `/orders` | `productId`, `quantity`, `name`, `phone`, `address?`, `note?`, `buyerDeviceId?`, `deliveryChannel?` (`DELIVERY`\|`PICKUP`, default `DELIVERY`), `paymentMethod?` (`YAPE`\|`CASH`, default `CASH`) | `201 Order` | sesión + email verificado; **`DELIVERY` exige `address`**, `PICKUP` la deja vacía |
| GET | `/orders/business` | query `status?`, `paymentStatus?`, `deliveryChannel?`, `from?`, `to?` (ISO date) | `200 Order[]` (más reciente primero, con `product`) | `OWNER`/`EMPLOYEE`, **todo** el negocio, no por producto |
| PATCH | `/orders/:id/payment` | `{paymentStatus: 'PENDING'\|'PAID'}` | `200 Order` | `OWNER`/`EMPLOYEE` del negocio; al marcar `PAID` se sella `paidAt` |
| PATCH | `/orders/:id/status` | `{status: 'LISTO'\|'ENTREGADO'}` | `200 Order` | `OWNER`/`EMPLOYEE` del negocio (ya no sólo el creador del producto) |

`GET /orders/mine` (comprador) y `GET /orders/by-product/:productId` (personal) se mantienen; `by-product` pasa a autorizar por **negocio** en lugar de por creador del producto.

### Forma del pedido en el JSON (frontend)

```json
{
  "id": "…", "productId": "…", "buyerId": "…",
  "buyerName": "…", "buyerPhone": "…", "buyerAddress": "…", "buyerNote": null,
  "quantity": 2, "status": "PENDIENTE",
  "deliveryChannel": "DELIVERY", "paymentMethod": "YAPE", "paymentStatus": "PENDING",
  "paidAt": null, "createdAt": "…",
  "product": { "id": "…", "name": "…", "price": 12, "availableDate": "…", "closesAt": "…", "closed": false }
}
```

### Permisos (`GET /auth/me` → `permissions`)

| Permiso | OWNER | EMPLOYEE | BUYER | Uso |
|---|---|---|---|---|
| `canViewCatalog` | sí | **sí** | no | **nuevo**: leer recetas e insumos (con costos) |
| `canManageCatalog` | sí | no | no | escribir recetas e insumos |
| `canManageOrders` | sí | sí | no | tablero del negocio, estados y pagos |
| `canPublishProducts` | sí | sí | no | publicar productos |

## Tareas

- [x] **T1** — Tracker + rama `feat/operacion-del-negocio` + espejo Engram — Spec: S1-S11 — route: inline — commit: `5a26cfc`
- [x] **T2** — Schema: migración `OrderLifecycle` con `businessId` (backfill), `deliveryChannel`, `paymentMethod`, `paymentStatus`, `paidAt` + índices; entidad `Order` — Spec: S2, S5, S6, S7 — route: inline + subagente (specs) — commit: `c7a5724`
- [x] **T3** — API del pedido: `POST /orders` acepta canal y medio de pago, la dirección es obligatoria sólo con `DELIVERY` — Spec: S5, S6 — route: inline + subagente (specs) — commit: `c7a5724`
- [x] **T4** — Tablero del negocio: `GET /orders/business` con filtros por estado, pago, canal y fechas; la autorización pasa a ser por **negocio** (se va el `403` por `createdById` del producto), también en `by-product` y en `PATCH /orders/:id/status` — Spec: S7 — route: inline + subagente (specs) — commit: `c7a5724`
- [x] **T5** — Pago manual: `PATCH /orders/:id/payment` para que el personal confirme el pago (`PENDING`/`PAID`, con `paidAt`) — Spec: S3, S6 — route: inline + subagente (specs) — commit: `c7a5724`
- [x] **T6** — Cierra T10: las lecturas de recetas e insumos pasan a `@Roles('OWNER','EMPLOYEE')` (el `BUYER` queda fuera), aparece el permiso `canViewCatalog` y la UI habilita las pantallas de catálogo al empleado ocultando crear/editar/borrar — Spec: S8 — route: inline + subagente — commits: `02f3900` (API), `e57a57d` (web)
- [x] **T7** — Frontend del comprador: el formulario de pedido ofrece canal (delivery / recojo en tienda) y medio de pago (Yape / efectivo), la dirección se exige sólo con delivery, y "Mis pedidos" muestra canal y estado de pago — Spec: S5, S6 — route: subagente — commit: `e57a57d`
- [x] **T8** — Frontend del negocio: el tablero pasa a listar **todos** los pedidos del negocio con filtros, con las acciones de marcar listo, entregado y pagado — Spec: S3, S7 — route: subagente — commit: `e57a57d`
- [x] **T9** — Verificación: suite completa, `tsc --noEmit` del API, typecheck y build del web, migración aplicada contra el Postgres local y e2e con `curl` (crear pedido con canal y pago, listado del tablero, confirmación del pago, permisos del `BUYER` y del `EMPLOYEE`) — Spec: S10 — route: inline — commit: `chore(odd): verify the business operation delivery`
- [x] **T10** — Cierre: T10 de `odd/tasks/secure-auth.md` marcado como cerrado con este commit, este tracker cerrado y espejo Engram actualizado — Spec: S9, S11 — route: inline — commit: `chore(odd): close the business operation feature`

## Log

### L1 — 2026-11-18 — pedido del usuario (verbatim)

> "los empleados pueden ver los pedidos del negocio, el ciclo de vida del pedido: deberiamos poder aceptar pagos con yape, entrega por delevery y recojo en tienda"

### L2 — 2026-11-18 — respuestas del usuario a las decisiones de producto

> Yape: "Confirmación manual del empleado"
> Delivey: "Despacho manual, la app registra el canal"
> Canal: "el canal de entrega seria delivery o recojo en tiendad, yape es un medio de pago asi como efectivo, no te vas a confundir de conceptos."
> Quién define el canal: "El comprador lo elige al pedir"
> Forma de pago: "El comprador declara cómo va a pagar"

### L3 — 2026-11-18 — la entrega anterior (verbatim)

> "sigamos con lo ultimo de engram, exceptuando el despliegue ya que si bien el sistema esta en produccion es mas un ambiente de 'staging' que aun nadie lo esta usando, por ende no hay premura de hacer deploy"

**Cómo se lee**: se sigue con el plan de Engram (`ecommerce-pasteleria-plan`, fases F0-F6) **sin** despliegue. F0 (merge + deploy + T10) queda recortado a su parte de código: **T10** entra en esta entrega. Merge y deploy siguen siendo del usuario.

### L4 — 2026-11-18 — decisiones de implementación derivadas de S2-S8

- **D1 — Dos ejes, no uno**: `deliveryChannel` (dónde se entrega) y `paymentMethod` (con qué se paga) son columnas separadas. El error a evitar es meter "Yape" como si fuera una modalidad de entrega.
- **D2 — El canal lo declara el comprador, con la dirección condicional**: `DELIVERY` exige `buyerAddress`; `PICKUP` la deja vacía. La columna `buyerAddress` es `NOT NULL` en el schema, así que el pickup se guarda con `''` (como ya se hace con los pedidos históricos).
- **D3 — El negocio es la frontera de autorización, no el producto**: `orders.businessId` se agrega al schema y la autorización pasa a compararlo con el `businessId` del usuario de la sesión. Es lo que pide S7 y, de paso, prepara la multi-tenancy que el schema ya promises desde `secure-auth`.
- **D4 — `paidAt` lo sella el backend**: el personal marca `PAID` y el servidor guarda la hora; el cliente nunca manda la fecha.
- **D5 — Se conserva la máquina de estados**: `status` sigue siendo `PENDIENTE` → `LISTO` → `ENTREGADO` (sin transiciones inversas) y el push de "tu pedido está listo" sigue disparándose en `LISTO`. `ENTREGADO` significa "entregado o recogido", según el canal.
- **D6 — `canViewCatalog` es un permiso nuevo, no un cambio de `canManageCatalog`**: `canManageCatalog` sigue siendo "escribo el catálogo" (sólo el dueño) y el nuevo `canViewCatalog` es "leo el catálogo con costos" (dueño y empleado). El frontend usa `canViewCatalog` para abrir las pantallas y `canManageCatalog` para mostrar los botones de escritura.
- **D7 — `GET /orders/by-product/:productId` se conserva**: la vista por producto sigue sirviendo (es la que usa el frontend para el detalle), pero su autorización pasa a ser por negocio, para que cualquier empleado del negocio pueda verla.
- **D8 — El tablero nuevo no reemplaza al selector de producto en la UI**: el frontend pasa a listar todos los pedidos del negocio con filtros (estado, pago, canal, fecha), que es lo que pide S7.

### L9 — 2026-11-18 — S8 cambió después del cierre (anotación, no reescritura)

El usuario corrigió la política de escritura del catálogo base el 2026-11-18: *"la recete puede ser editada por cualquier empleado o dueno con acceso"* y, ante la pregunta del alcance, *"Todo el catálogo base y los productos"*.

**Lo que queda como está**: S8 sigue siendo cierto en su mitad de lectura — el empleado **ve** los costos del catálogo base (lecturas en `@Roles('OWNER','EMPLOYEE')`, el `BUYER` fuera) y el dueño conserva la gestión del equipo y las invitaciones.

**Lo que S8 dejó de decir**: que "las escrituras siguen siendo solo del dueño". A partir de la feature `catalogo-permanente` (`odd/tasks/catalogo-permanente.md`, commit de la tarea T6), las escrituras de recetas, insumos y productos las puede hacer cualquier empleado o dueño. Consecuencias: `canManageCatalog` pasa a ser de todo el personal, `canViewCatalog` se elimina del contrato de `/auth/me` (redundante), las escrituras de recetas e insumos pasan a `@Roles('OWNER','EMPLOYEE')` y `RecipesService.update/remove` dejan de exigir que quien edita sea el creador de la receta.

Esta anotación **no reescribe** S8: deja registro de qué cambió, cuándo y por qué.

### L5 — 2026-11-18 — la entrega, task por task

**Cómo se hizo**: el backend (T2-T5) lo escribió el parent y sus specs un subagente; el frontend (T6-web, T7, T8) lo escribió un subagente. El parent revisó los diffs.

| Tarea | Commit | Qué entró |
|---|---|---|
| T1 | `5a26cfc` | tracker + rama `feat/operacion-del-negocio` |
| T2-T5 | `c7a5724` | migración `OrderLifecycle`, entidad, DTOs, `create` con canal y pago, `GET /orders/business`, `PATCH /orders/:id/payment`, autorización por negocio, 40 suites / 469 tests |
| T6 (API) | `02f3900` | lecturas de recetas e insumos en `@Roles('OWNER','EMPLOYEE')`, permiso `canViewCatalog`, asserts de wiring |
| T6 (web), T7, T8 | `e57a57d` | `canViewCatalog` en el frontend, formulario del comprador con canal y medio de pago, "Mis pedidos" con canal y pago, tablero del negocio con filtros y acciones |
| T9 | `chore(odd): verify the business operation delivery` | verificación (abajo) |

**Frontera de slice**: `c7a5724` suma ~995 líneas authored y `e57a57d` ~688. Los dos commits pasan la guía de ~400: son unidades atómicas (el contrato del pedido y el tablero), y partir el contrato de la API lo dejaría inconsistent. La rama completa lleva ~16.300 líneas desde `origin/main` porque apila las entregas 1, 2 y 3 de `secure-auth` más esta: el orden natural de lectura para la revisión es `feat/secure-auth` → `feat/buyer-account` → `feat/operacion-del-negocio`.

### L6 — 2026-11-18 — verificación observada (T9)

**Migración** (Postgres 17 local, `127.0.0.1:5433/pedidos`): aplicada con `npm run migration:run`. `businessId` quedó `NOT NULL` con su FK y los dos índices (`IDX_orders_businessId_createdAt`, `IDX_orders_businessId_paymentStatus`); los pedidos existentes quedaron con `deliveryChannel='DELIVERY'`, `paymentMethod='CASH'`, `paymentStatus='PENDING'`, `paidAt IS NULL`. El backfill no dejó huérfanos (la migración aborta si los hay).

**Suite y compilación**: API **40 suites / 469 tests** en verde; `npx tsc --noEmit` del API en 0; `npm run typecheck` y `npm run build` del web en verde.

**e2e con `curl` contra la API real** (dueño, empleado invitado y aceptado, comprador registrado y verificado, producto de hoy):

| Prueba | Resultado |
|---|---|
| `POST /orders` con `DELIVERY` sin dirección | **400** "La dirección es obligatoria para la entrega a domicilio" |
| `POST /orders` con `PICKUP` sin dirección | **201**, `deliveryChannel=PICKUP`, `buyerAddress=""`, `paymentMethod=YAPE`, `paymentStatus=PENDING` |
| `POST /orders` con `DELIVERY` y dirección | **201**, `buyerAddress` con la dirección |
| `POST /orders` con canal inválido | **400** "El canal de entrega debe ser DELIVERY o PICKUP" |
| `GET /orders/business` (empleado) | **200** con los pedidos **de todo el negocio**, incluidos los de otros autores |
| `GET /orders/business?deliveryChannel=PICKUP` | **200** filtrado |
| `GET /orders/business?paymentStatus=PAID` | **200** vacío antes de confirmar, con el pedido pagado después |
| `GET /orders/business?from=&to=` (hoy) | **200** con los pedidos del día |
| `GET /orders/business` como `BUYER` | **403** |
| `PATCH /orders/:id/payment` (empleado) | **200**, `paymentStatus=PAID` con `paidAt` sellado |
| `PATCH /orders/:id/status` (empleado, pedido de otro autor) | **200** en `LISTO` y en `ENTREGADO` |
| `GET /orders/mine` (comprador) | **200** con canal, medio de pago y estado de pago |
| `GET /recipes`, `/ingredients`, `/ingredients/units` como `EMPLOYEE` | **200** (el empleado lee los costos) |
| los mismos tres como `BUYER` | **403** (el comprador no ve los costos) |
| `POST /recipes`, `POST /ingredients` como `EMPLOYEE` | **403** (las escrituras siguen siendo del dueño) |
| `GET /auth/me` | el `EMPLOYEE` recibe `canViewCatalog: true` y `canManageCatalog: false` |

Los datos de prueba (dueño de prueba, empleado, comprador, producto y pedidos) se borraron al terminar; la base local quedó con el pedido histórico que ya estaba.

### L7 — 2026-11-18 — riesgos y pendientes que deja esta entrega

- **Riesgo item 1 (datos)**: la migración reescribe `orders` (columnas nuevas + backfill de `businessId`). La migración **aborta** si algún pedido queda sin negocio, y el `down` es best-effort: no se probó el rollback.
- **Riesgo item 3 (contrato compartido)**: `POST /orders` cambió de forma (`address` pasó a opcional, `deliveryChannel` y `paymentMethod` son nuevos) y `GET /auth/me` devolvió un permiso nuevo. El frontend y el backend se actualizaron en la misma rama; **nadie más consume esta API fuera del repo**.
- **Riesgo item 6**: los errores en inglés del service (`not a member of this business`, `order already delivered`) siguen en inglés; no los cotiza ninguna spec y el usuario no los ve (el backend responde con el status, y el frontend muestra su propio copy).
- **Inconsistencia menor a la vista**: el backend exige que sólo el **creador** de una receta la edite (`only the creator can edit this recipe`), pero la UI muestra el botón de edición a todo `OWNER`. Con un único dueño por negocio es equivalente; con dos dueños, el botón aparecería donde el API responde 403.
- **Pendiente de housekeeping** (de entregas anteriores, no de esta): jobs de retención para `auth_audit_log`, `two_factor_challenges` y `email_verifications`, y decidir si activar el 2FA revoca las sesiones abiertas.
- **No se corrió differential check contra el commit base**: las firmas de `listByProduct`/`updateStatus` cambiaron y sus llamadores se adaptaron en el mismo diff. La cobertura viene de la suite completa (469 tests) y del e2e, no de una comparación con el árbol previo.

### L8 — 2026-11-18 — estado al cerrar

**CERRADA**. Commits: `5a26cfc` (tracker), `c7a5724` (API: esquema + ciclo de vida + tablero + pago), `02f3900` (API: el empleado lee los costos), `e57a57d` (web: canal, medio de pago, tablero), `c2b11b2` (verificación), `chore(odd): close the business operation feature` (este cierre). Rama `feat/operacion-del-negocio`, apilada sobre `feat/buyer-account` → `feat/secure-auth`.

**Sin merge, sin push, sin deploy** (S9): la producción sigue con el login viejo por DNI y sin esta entrega.

**Lo que sigue del plan de Engram** (`ecommerce-pasteleria-plan`): **F3** (producción por lotes y vencimientos), **F4** (catálogo permanente y carrito/checkout), **F5** (insumos con inventario y costo que fluye a la receta), **F6** (integraciones externas: Yape y Delivey, que con las decisiones de L2 quedan como despacho y confirmación manuales). Las decisiones abiertas del plan que **siguen sin tomar** son: el precio del producto (¿lo define el producto y la receta sólo informa el costo?), el catálogo permanente vs. del día, y quién puede crear productos.

### L10 — 2026-11-20 — cambio de requisito: el CRUD de usuarios reemplaza a las invitaciones

El usuario cambió el enfoque del alta del equipo (tracker `odd/tasks/usuarios-del-negocio.md`): el dueño **crea la cuenta** en un CRUD de usuarios del panel, con la contraseña **escrita a mano o generada**, y le **manda las credenciales por correo**. El flujo de invitaciones (tabla `invitations`, `POST /auth/invitations`, `POST /auth/invitations/accept` y las pantallas correspondientes) **se borra**.

**Qué NO se reescribe acá**: los specs de este tracker se dejan como están; esta anotación dice qué cambió y por qué.

**Lo que cambia en este tracker**: la gestión del equipo deja de ser por invitación y pasa a ser el CRUD de usuarios del dueño.

**Lo que NO cambia**: la lectura de los costos por el empleado y el resto de F1 y F2.
