# Feature: proveedores-vista-independiente

> **Objetivo**: que el CRUD de proveedores tenga **su propia vista** en el panel, con su entrada en el sidebar, y que desde el modal de **«Registrar compra»** se pueda crear un proveedor al vuelo con un botón **«+»**, quedándolo **seleccionado automáticamente**. El modal de alta/edición es **uno solo**, compartido por el CRUD y el alta rápida.
> **Rama**: `feat/proveedores-vista`, apilada sobre `feat/panel-inventario` (7 commits adelante de `main`).
> **Estado**: **CERRADA** el 2026-11-25 (typecheck + build del web en verde, y los tres flujos verificados en navegador con Chromium headless contra el stack local).
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las entregas anteriores).
> **Runner**: el web **no tiene runner de tests** (typecheck + build + revisión en navegador); el API **no cambia**.

## Por qué

Hoy `/admin/purchases` mezcla dos cosas que son de dominios distintos: el **documento de compra** y el
**catálogo de proveedores**. El proveedor es la contraparte del negocio — tiene nombre, teléfono, notas, y
acumula gasto y últimas compras — y por lo tanto merece su propia pantalla, con su propia entrada en el menú,
al lado de «Insumos» o «Inventario». Mientras tanto, la persona que está registrando una compra y se da cuenta
de que el proveedor no está en el catálogo tiene que salir de la compra, buscar la pantalla de proveedores,
crear el proveedor y volver. Ese es el hueco que tapa el botón **«+»** dentro del propio modal de compra: el
alta rápida, con el **mismo modal** del CRUD (no una copia) y con la **selección automática** del proveedor
recién creado, para que la compra siga sin interrupciones.

## Specs

- **S1 — El encargo**: *"Movamos el crud de proveedores a una vista independiente, con su menu en el sidebar,
  pero mantengamos la alta rapida desde el modal de regsitrar compra con un boton de + para poder agregar alguno
  desde ahi y seleccionar automaticamente, para ello seria un modal reutilizable entre el crud y el alta rapida,
  define un plan primero"*.
- **S2 — Vista propia del CRUD de proveedores**: una pantalla nueva en `/admin/suppliers` con el CRUD completo
  (alta, edición y borrado con confirmación) del catálogo de proveedores, con su **entrada propia en el sidebar**
  («Proveedores»), con el **mismo permiso** que el resto del catálogo del equipo (`canManageCatalog`) y el mismo
  patrón visual de las demás pantallas de CRUD: **tabla en desktop / cards en mobile**
  (`ResponsiveRecordList`), con las columnas que ya tiene hoy: Nombre, Teléfono, Compras, Gasto total,
  Última compra, Acciones.
- **S3 — La pantalla de compras queda solo con compras**: de `/admin/purchases` salen el bloque **«Proveedores»**
  (tabla/cards) y el botón **«Agregar proveedor»** del encabezado. La pantalla conserva la lista de compras, el
  botón «Registrar compra» y el diálogo de detalle de líneas.
- **S4 — Alta rápida desde «Registrar compra»**: junto al select **«Proveedor (opcional)»** hay un botón **«+»**
  que abre el modal de proveedor en modo **crear**. Al guardar, el proveedor nuevo **queda seleccionado
  automáticamente** en el select: la persona no lo busca a mano.
- **S5 — Un solo modal, reutilizado**: el modal de proveedor es **uno solo** y sirve los tres usos — alta desde
  la vista de proveedores, edición desde la vista de proveedores y alta rápida desde «Registrar compra». No hay
  dos formularios de proveedor que puedan divergir.
- **S6 — El proveedor nuevo entra al catálogo**: el alta rápida crea el proveedor **con ficha en el catálogo**
  (como cualquier alta del CRUD), no como un nombre suelto. El selector lo lista y lo deja elegido.
- **S7 — Se va la opción «Escribir un proveedor»** (decisión del dueño, 2026-11-24: *"Reemplazarla por el «+»"*):
  el modal de compra ya no ofrece escribir un nombre suelto; toda compra con proveedor referencia un proveedor
  del catálogo. La opción «Sin proveedor» sigue existiendo (el proveedor de una compra es opcional).
- **S8 — Sin cambios de API**: todo se resuelve con lo que ya existe: `GET /suppliers`, `POST /suppliers`,
  `PATCH /suppliers/:id`, `DELETE /suppliers/:id` y `POST /purchases`. El backend no se toca, no hay
  migraciones.
- **S9 — Reglas del repo**: copy de UI en **español neutral (sin voseo)**; código e identificadores en inglés;
  **Conventional Commits** sin atribución de IA; **sin merge, sin push, sin deploy**; una pantalla por rebanada y
  ≤400 líneas por commit.
- **S10 — Verificación**: el web no tiene runner de tests, así que el gate es `npm run typecheck` +
  `npm run build` en `pedidos-web`, más la **revisión en navegador** (con `npm run dev`) de los tres flujos:
  alta/edición/borrado en `/admin/suppliers`, el «+» desde «Registrar compra» con la selección automática, y
  el layout mobile (cards + botón «+» accesible).

## Decisiones

| # | Decisión | Valor |
|---|----------|-------|
| D1 | Modal de proveedor | **Uno solo** (`SupplierFormDialog`), en modo `create` o `edit`. La vista de proveedores y el alta rápida lo montan |
| D2 | Qué pasa con «Escribir un proveedor» | **Se quita**: el «+» es la única vía de alta desde el modal de compra (S7) |
| D3 | Dónde vive la alta rápida | **Dentro de `PurchaseFormDialog`**: el botón «+» y el modal montado viven en el propio diálogo, así el flujo no necesita estado elevado en la página |
| D4 | Cómo se selecciona solo | El `POST /suppliers` devuelve el `SupplierView` creado; el alta rápida lo **inserta en la caché** de `supplierKeys.all` y pone su `id` en el select. El `Select` de Radix no renderiza un valor que no está en la lista, así que sin ese paso el proveedor nuevo quedaría en blanco |
| D5 | Dónde viven los componentes | `src/components/suppliers/` (mueven `supplier-actions.tsx` y `supplier-form-dialog.tsx` desde `components/purchases/`, y nace `supplier-card.tsx` para el mobile) |
| D6 | Dónde viven los hooks | **Se quedan** en `src/hooks/use-purchases.ts` (`useSuppliers`, `useCreateSupplier`, `useUpdateSupplier`, `useDeleteSupplier`). Moverlos es churn sin valor para esta feature |
| D7 | Ícono del menú | `Truck` (el que ya usa el botón «Agregar proveedor» del encabezado de compras) |

## Tasks

| ID | Specs | Qué | Ruta | Commit |
|---|---|---|---|---|
| **T1** | S1-S10 | Tracker de la feature y rama `feat/proveedores-vista` desde `feat/panel-inventario` | inline | `34e2a52` |
| **T2** | S5, D5 | `components/suppliers/`: mover `supplier-actions.tsx` y `supplier-form-dialog.tsx`, crear `supplier-card.tsx` | inline | `c77d88a` |
| **T3** | S2 | Página `/admin/suppliers`: lista con `ResponsiveRecordList`, alta, edición y borrado | inline | `998df53` |
| **T4** | S2 | Menú del sidebar: entrada «Proveedores» + ruta `/admin/suppliers` con `canManageCatalog` | inline | `998df53` |
| **T5** | S3 | `/admin/purchases`: fuera el bloque «Proveedores» y el botón «Agregar proveedor» | inline | `6e99af2` |
| **T6** | S4, S6, S7 | Alta rápida en `PurchaseFormDialog`: botón «+», modal reutilizable en modo create, alta → selección automática, y saca «Escribir un proveedor» | inline | `5603be9` + `b9f6ae7` |
| **T7** | S10 | Verificación: `typecheck` + `build` del web y revisión en navegador de los tres flujos | inline | `b9f6ae7` |
| **T8** | S1-S10 | Cierre: tracker actualizado y espejo en Engram | inline | — |

### Orden y rebanadas

El orden importa porque la vista nueva depende de los componentes movidos y el alta rápida depende del modal
compartido:

1. **T2** (movimiento de componentes, sin cambio de comportamiento) → **T3** (la vista nueva) → **T4** (menú y
   ruta: recién acá la vista es alcanzable) → **T5** (la pantalla de compras queda limpia) → **T6** (el alta
   rápida, que usa el modal que T2/T3 dejaron en su sitio) → **T7** (verificación) → **T8** (cierre).

T2+T3+T4+T5 caben en un commit de work unit por debajo de las 400 líneas; T6 va en su propio commit (cambia
comportamiento del modal de compra) y T7/T8 no tocan código.

## Riesgos y deuda declarada

1. **Modales anidados (Radix)**: el «+» abre un `Dialog` dentro del `Dialog` de «Registrar compra». Radix
   soporta el apilado (el contenido externo queda `aria-hidden` e inerte mientras el interno está abierto).
   **Verificado en navegador** (desktop y mobile): el modal anidado abre, el interno se cierra al guardar y el
   foco vuelve al botón «+».
2. **El valor de un `Select` de Radix se vacía si su `option` todavía no se renderizó**: este fue el **defecto
   real** que encontró la revisión en navegador. Radix mantiene el valor elegido en un `<select>` nativo oculto
   y, cuando el valor se cambia a un item que acaba de aparecer en la lista, ese `<select>` todavía no tiene la
   `<option>`: el setter deja el valor vacío, dispara un `change` y el `Select` visible queda en blanco.
   **Arreglo**: la selección del proveedor nuevo espera a que el item esté en la lista (estado `pendingSupplierId`
   + `useEffect`), no se aplica en el mismo commit que inserta el item en la caché. Es una trampa de Radix que
   puede volver a aparecer en cualquier `Select` cuyo item se agregue en runtime.
3. **Sin runner de tests**: la regresión de «el proveedor nuevo queda seleccionado» y de «el modal anidado abre»
   no la atrapa ninguna prueba automática. Queda como deuda transversal del web. La verificación de esta feature
   fue **manual, automatizada en navegador** (Chromium headless), no una prueba que queda en el repo.
4. **El constructor de la lista del select**: el `POST /suppliers` devuelve el `SupplierView` creado (con `id`),
   así que la selección automática tiene con qué trabajar. Si esa respuesta cambiara, el alta rápida dejaría de
   seleccionar.
5. **Sin «Escribir un proveedor»**: se pierde la capacidad de registrar una compra con un proveedor que no está
   en el catálogo. Decisión del dueño (D2); el nombre del proveedor ya no queda suelto en la compra.

## Fuera de alcance

- El **API** (`pedidos-api`): sin endpoints nuevos, sin migraciones, sin cambios de DTO.
- La búsqueda, el orden por columna y la paginación de la lista de proveedores: hoy las listas son cortas y el
  backend no pagina.
- Editar el proveedor desde el modal de compra: el «+» es solo alta.
- Mover los hooks de proveedores a su propio archivo (D6).
- El runner de tests del web.

## Log

- **L1 — 2026-11-24 — Petición original (verbatim)**: *"Movamos el crud de proveedores a una vista independiente,
  con su menu en el sidebar, pero mantengamos la alta rapida desde el modal de regsitrar compra con un boton de +
  para poder agregar alguno desde ahi y seleccionar automaticamente, para ello seria un modal reutilizable entre
  el crud y el alta rapida, define un plan primero"*.
- **L2 — 2026-11-24 — Decisión D2 (verbatim del dueño)**: *"Reemplazarla por el «+»"*. La opción «Escribir un
  proveedor» (nombre suelto, sin ficha en el catálogo) **se quita** del modal de «Registrar compra»: el botón
  «+» es la única vía de alta desde ahí, y toda compra con proveedor referencia un proveedor del catálogo.
  Preguntado antes de escribir el plan, porque cambiaría el alcance de T6.
- **L3 — 2026-11-25 — T2-T4**: los componentes de proveedor se mudan a `src/components/suppliers/` y nace
  `supplier-card.tsx` (la card mobile, con el nombre como `<h3>`, siguiendo la convención de `IngredientCard`).
  La página nueva `/admin/suppliers` (`src/pages/admin/suppliers.tsx`, 311 líneas) replica el patrón de las
  demás pantallas de CRUD: tabla en desktop / cards en mobile, `AlertDialog` con `variant="destructive"` para
  borrar, y el mensaje de «solo para el equipo del negocio» para el que no tiene permiso. El sidebar gana la
  entrada «Proveedores» (ícono `Truck`), entre «Compras» e «Inventario».
- **L4 — 2026-11-25 — T5**: `/admin/purchases` baja de 523 a 268 líneas: fuera el bloque «Proveedores» y el
  botón «Agregar proveedor», y con ellos el estado, los handlers y los imports del CRUD. La pantalla conserva
  el documento de compra y su diálogo.
- **L5 — 2026-11-25 — T6**: el botón «+» vive al lado del `Select` del proveedor, dentro de
  `PurchaseFormDialog`, y abre el **mismo** `SupplierFormDialog` del CRUD en modo `create`. El alta se resuelve
  en el propio diálogo (D3): el `POST /suppliers` inserta el proveedor en la caché de `supplierKeys.all` y el
  `Select` lo deja elegido.
- **L6 — 2026-11-25 — Defecto encontrado en la revisión en navegador y corregido (`b9f6ae7`)**: la primera
  versión de T6 **no seleccionaba** al proveedor nuevo: el `Select` quedaba en «Sin proveedor». No era un
  problema de caché (el item estaba en la lista y en el dropdown) sino del `Select` de Radix: mantiene el valor
  elegido en un `<select>` nativo oculto, y al cambiar el valor a un item que **todavía no se había renderizado**,
  ese `<select>` no tenía la `<option>`; el setter deja el valor vacío y dispara un `change` que devuelve el
  valor vacío al `Select` visible. El arreglo es esperar a que el item esté en la lista (`pendingSupplierId` +
  `useEffect`) antes de seleccionar. **Es una trampa general de Radix, no de esta feature**: cualquier `Select` al
  que se le agregue un item en runtime la va a sufrir.
- **L7 — 2026-11-25 — T7 (verificación)**: `npm run typecheck` y `npm run build` del web en verde. La revisión
  en navegador se hizo con **Chromium headless** contra el stack local (el API ya estaba corriendo en `:3000` y
  el web se levantó con `vite --port 5199` sobre `VITE_API_PROXY_TARGET=http://localhost:3000`), y **no** con un
  runner de tests del repo: el web no tiene. Lo verificado, en desktop (1280×900) y mobile (375×800):
  (1) `/admin/suppliers` carga con la entrada del sidebar, la tabla con sus seis columnas, y el ciclo
  **alta → edición → borrado** funciona; (2) `/admin/purchases` ya **no** tiene el bloque de proveedores ni el
  botón «Agregar proveedor»; (3) el modal «Registrar compra» tiene el botón «+», **no** tiene la opción
  «Escribir un proveedor», el modal anidado abre encima (dos diálogos apilados) y, al guardar, **el proveedor
  nuevo queda seleccionado en el `Select`**; (4) en mobile la vista de proveedores muestra las cards y el botón
  «+» es visible y abre el modal anidado. Los proveedores creados por la verificación se borraron al final: la
  base quedó con el proveedor que ya existía («Mass Ventas»).
- **L8 — 2026-11-25 — T8 (cierre)**: tracker actualizado y espejo en Engram bajo
  `odd/proveedores-vista-independiente/tasks`. La rama queda **sin merge, sin push y sin deploy**: el merge lo
  decide el dueño.
