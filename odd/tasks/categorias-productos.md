# Feature: categorias-productos

Categorías de productos: tabla propia, CRUD en el panel con alta rápida desde el formulario del producto, y
catálogo público con filtro por categoría y agrupación en secciones. Rama `feat/categorias-productos`, apilada
sobre `feat/mail-provider-mailtrap`. Sin merge, sin push, sin deploy (decisión del usuario: staging).

## Status

- Started: 2026-11-27
- Current task: — (T0-T7 hechas; la feature queda cerrada)
- Branch: `feat/categorias-productos` (apilada sobre `feat/mail-provider-mailtrap` @ `d902ce4`)
- Merged: no. Push: no. Deploy: no (staging).
- RDD: off en este clon


## Specs

- **S1** (usuario): *"agreguemos categorias a los productos"*. Los productos se agrupan en categorías: es un
  concepto de primera clase del catálogo, no una etiqueta de texto libre.
- **S2** (usuario): *"actualmente no manejamos catogorias o si?"*. Verificado en el repo: no existe tabla,
  columna, entidad, endpoint ni filtro de categorías. `products.visibility` (VISIBLE/HIDDEN/SOLD_OUT) es estado
  de catálogo, no agrupación.
- **S3** (usuario): *"Una sola categoría por producto"*. `products.categoryId uuid NULL` con FK a
  `product_categories(id)` y `ON DELETE SET NULL`. Un producto tiene como máximo una categoría.
- **S4** (usuario): *"Crud completo, mas su alta rapida como hicimos con proveedores"*. Pantalla propia de
  categorías en el panel (alta, renombre, orden, borrado) **y** alta rápida desde el formulario de publicación
  y desde la ficha del producto, sin obligar a ir a otra pantalla.
- **S5** (usuario): *"Ambos"*. El catálogo público (`/catalog`) tiene filtro por categoría **y** agrupación en
  secciones por categoría.
- **S6** (usuario): *"vamos con una seed generica, como la que propusiste"*. Semilla idempotente con las
  categorías genéricas: `Panadería`, `Tortas`, `Postres`, `Bebidas`.
- **S7** (usuario): *"slug derivable"*. El `slug` se deriva del nombre (`Tortas` → `tortas`) y se usa en la URL
  del filtro. Renombrar la categoría cambia el slug: los enlaces viejos quedan 404 (aceptado por el usuario).
- **S8** (usuario): *"el permiso se mantiene"*. Sin permiso nuevo: se reutiliza `canManageCatalog` y
  `@Roles('OWNER','EMPLOYEE')`, igual que insumos y proveedores. La lectura de las categorías es pública.
- **S9** (diseño, aceptado en el plan): el nombre es único **sin distinguir mayúsculas** (índice sobre
  `lower(name)`); el duplicado se rechaza con **409** y el mensaje `Ya existe una categoría con ese nombre`.
- **S10** (diseño, aceptado en el plan): borrar una categoría **no borra ni bloquea** sus productos: quedan sin
  categoría (`ON DELETE SET NULL`). El panel avisa cuántos productos quedan sin categoría antes de confirmar.
- **S11** (diseño, aceptado en el plan): la API expone `GET /categories` (pública) con `productCount` (productos
  visibles), y `GET /products/catalog`, `GET /products` y `GET /products/:id` incluyen
  `category: { id, name, slug } | null`.
- **S12** (diseño, aceptado en el plan): `POST /products` acepta `categoryId` opcional; `PATCH /products/:id`
  acepta `categoryId` y `null` se lo quita. El rechazo de "no hay cambios" del service tiene que contar la
  categoría como un campo más de la ficha.
- **S13** (diseño, aceptado en el plan): el filtro vive en la URL (`/catalog?categoria=<slug>`) y la sección
  `Sin categoría` va al final de la agrupación, con su propio chip cuando hay productos sin categoría.
- **S14** (diseño, aceptado en el plan): las categorías tienen orden explícito (`position`) para las secciones y
  los chips; el alta rápida crea la categoría y la asigna al producto en la misma operación.
- **S15** (reglas del repo): código y comentarios en inglés, copy en español neutral sin voseo, Conventional
  Commits sin atribución de IA, specs con repos mockeados, specs y docs junto al comportamiento.

## Tasks

| # | Specs | Ruta | Commit |
|---|-------|------|--------|
| T0 | S15 | Tracker + espejo Engram + lista de tareas + rama | `1c48c3f` chore(odd): track the categories feature |
| T1 | S3, S9, S10 | Inline (parent): API — entidad, migración `1700000025000-AddProductCategories`, módulo `categories` (list/create/update/remove) y sus specs | `c4fcfdc` feat(api): add the product categories catalog |
| T2 | S1, S11, S12 | Inline (parent): API — `categoryId` en alta y ficha del producto, `category` en las respuestas y specs | `9710e24` feat(api): classify the products by category |
| T3 | S4, S8 | Inline (parent): Web — `lib/categories.ts`, hooks, pantalla `/admin/categories`, ruta, nav y `check-entry-routes` | `94c29f3` feat(web): manage the product categories from the panel |
| T4 | S4, S14 | Inline (parent): Web — selector de categoría con alta rápida en el formulario de publicación y en la ficha, columna en la tabla del panel | `b146568` feat(web): pick a category when a product is published |
| T5 | S5, S13 | Delegado (`gentle-ai-worker`): Web — filtro por categoría en la URL, agrupación en secciones y badge en la ficha | `b298988` feat(web): filter and group the catalog by category |
| T6 | S6 | Inline (parent): Web/API — semilla idempotente con las categorías genéricas | `e8c02d9` feat(seed): add the generic product categories |
| T7 | S15 | Inline (parent): cierre — suite completa, typecheck, build, migración aplicada/revertida/reaplicada, e2e, diferencial y cierre del tracker | `chore(odd): close the categories feature` |

## Log

### L1 — 2026-11-27 — pedido original

> agreguemos categorias a los productos, acutualmente no manejamos catogorias o si?, arma un plan

### L2 — 2026-11-27 — decisiones de producto (respuestas del usuario)

- Vínculo producto→categoría: **"Una sola categoría por producto"**.
- Administración: **"Crud completo, mas su alta rapida como hicimos con proveedores."**
- Uso público: **"Ambos"** (filtro por categoría + agrupación en secciones).

### L3 — 2026-11-27 — plan presentado y aprobado

Plan de 7 unidades (T0-T7) con modelo de datos, contrato de API, pantalla de categorías, filtro y secciones
públicas, verificación y riesgos. Riesgos declarados: ítem 1 (migración aditiva) e ítem 3 (campo nuevo en
respuestas compartidas con la web).

### L4 — 2026-11-27 — cierre de los detalles abiertos

> vamos con una seed generica, como la que propusiste, slug derivable, el permiso se mantiene

- **S6**: semilla idempotente con `Panadería`, `Tortas`, `Postres`, `Bebidas`.
- **S7**: el slug se deriva del nombre; renombrar cambia el slug y los enlaces viejos quedan 404.
- **S8**: el permiso se mantiene (`canManageCatalog`, `@Roles('OWNER','EMPLOYEE')`); sin permiso nuevo.
- Se acepta también el resto de los detalles propuestos: sección `Sin categoría` al final con su propio chip, y
  orden explícito de categorías.

### L5 — 2026-11-27 — estado inicial de la rama

Rama `feat/categorias-productos` creada desde `feat/mail-provider-mailtrap` (`d902ce4`). El árbol trae un cambio
sin commitear ajeno a esta feature (`pedidos-api/.env.example`, reordenamiento de `TWO_FACTOR_ENCRYPTION_KEY`):
**no se commitea con esta feature**; los commits de esta feature stagean rutas explícitas.

### L6 — 2026-11-27 — T1 y T2: el backend de las categorías

- `product_categories` (nombre único sin distinguir mayúsculas, `slug` único derivado del nombre, `position`)
  y `products.categoryId` nullable con FK `ON DELETE SET NULL`: borrar una categoría deja a sus productos sin
  grupo, sin borrarlos ni bloquearlos.
- `GET /categories` es **público** (el comprador filtra por él) y devuelve `productCount` con **solo** los
  productos visibles: el contador no dice más de lo que el catálogo muestra. El panel cuenta sus productos
  (incluidos los ocultos) con la lista del panel.
- El slug se deriva con `slugifyCategory` (minúsculas, sin acentos, guiones) y es único: dos nombres que se
  escriben igual ("Panadería" y "Panaderia!") reciben sufijos en vez de robarse el enlace.
- `POST /products` acepta `categoryId`; `PATCH /products/:id` lo acepta y `null` lo quita. Una categoría
  inexistente es 404. El rechazo de "no hay cambios" ahora contempla la categoría.
- **Bug encontrado por los specs**: al cambiar la categoría, la respuesta mostraba la categoría vieja (la
  relación en memoria no se refresca al guardar). Ahora se asigna la entidad junto al id.

### L7 — 2026-11-27 — T3 y T4: el panel

- Pantalla propia `/admin/categorias` (alta, renombre, orden, borrado) con el permiso que ya existía
  (`canManageCatalog`, `@Roles('OWNER','EMPLOYEE')`): **no hay permiso nuevo**.
- El borrado avisa cuántos productos quedan sin categoría antes de confirmar.
- El formulario de publicación y la ficha del producto llevan un selector con **alta rápida**: la categoría se
  crea ahí mismo y queda asignada, sin obligar a ir a otra pantalla.

### L8 — 2026-11-27 — T5: el catálogo público (delegado a `gentle-ai-worker`)

- Chips de filtro (`Todos`, una por categoría, `Sin categoría` cuando hace falta) y agrupación en secciones
  con encabezado y conteo. El filtro vive en la URL (`/catalog?categoria=<slug>`), el valor reservado
  `sin-categoria` elige los productos sin grupo y la sección `Sin categoría` va al final.
- La ficha del producto muestra un badge con su categoría que enlaza al catálogo filtrado.
- El nombre del producto en la tarjeta pasó de `h2` a `h3` para que la jerarquía sea `h1` (página) → `h2`
  (sección) → `h3` (producto). También mejora la home, que usa el mismo grid bajo un `h2`.
- **Decisión**: el filtro es **del cliente**, no un parámetro del servidor. El catálogo público es chico y ya
  se carga entero: filtrar en memoria evita dos caminos para la misma regla. La API expone el catálogo
  completo con la categoría de cada producto.

### L9 — 2026-11-27 — T6: la semilla

- `seedGenericCategories` crea `Panadería`, `Tortas`, `Postres` y `Bebidas` **sólo si faltan** (búsqueda por
  `lower(name)`): el seed corre en cada despliegue y no puede pisar una categoría que el dueño renombró.
- Verificado contra el Postgres local: la primera corrida creó las cuatro; la segunda no creó nada.

### L10 — 2026-11-27 — T7: verificación y cierre

- **API**: 65 suites / 827 tests verdes; `tsc --noEmit` limpio.
- **Web**: `typecheck` y `build` limpios; `check-entry-routes` 16/16 (con `/admin/categories`); `check-session`
  en verde.
- **Migración** `1700000025000-AddProductCategories` aplicada contra el Postgres local, **revertida** (tabla y
  columna desaparecidas) y **reaplicada**; la FK quedó con `ON DELETE SET NULL`.
- **e2e contra la API real** (script local en `pedidos-api/.atl/e2e-categorias.sh`, ignorado por git):
  **14/14 comprobaciones en verde** — CRUD de categorías con 409 por nombre repetido, slug que sigue al nombre,
  alta de producto con categoría, categoría en el catálogo público, quitar la categoría y borrar la categoría
  sin que el producto muera.
- **Diferencial** (API de antes de la feature compilada desde `d902ce4` en un scratch, corriendo en el puerto
  3001 contra la misma base): **13/13 en verde**. Los endpoints que comparten el código tocado
  (`GET /products/catalog`, `GET /products`, `GET /products/:id`, `PATCH /products/:id`, `POST /products`)
  responden el mismo código y el mismo cuerpo; lo único que cambia es el campo nuevo `category`.
- La cuenta temporal del e2e y los productos de prueba se borran al terminar: no se tocó la cuenta del dueño.

### L11 — 2026-11-28 — Avisos que quedan abiertos (no bloquean la feature)

- **El comando local `npm run migration:run` está roto, y es previo a esta feature**: el CLI de TypeORM carga
  `src/database/migrations/*.ts` y ese patrón incluye `1700000024000-PushSubscriptionOwner.spec.ts`, que al
  ejecutarse sin Jest tira `ReferenceError: describe is not defined`. El runner del deploy
  (`node dist/database/migrate.js`) no lo sufre porque `tsconfig.build.json` excluye los `*.spec.ts`. La
  verificación de esta feature se hizo con el runner compilado. **No se corrigió**: es un cambio fuera del
  alcance de la feature y toca la configuración compartida del CLI.
- El e2e necesita una sesión del equipo y la contraseña del dueño de la base local no se conoce: el script
  crea una cuenta temporal y la borra al terminar.
- La API no tiene `DELETE /products/:id`: el e2e borra el producto de prueba por SQL.

### L12 — 2026-11-28 — Revisión independiente: un bloqueante encontrado y corregido

La revisión independiente (agente verificador, sobre el rango `d902ce4..HEAD`) no encontró bloqueantes en la
migración, en el contrato de la API ni en el frontend, pero encontró **un bloqueante en la semilla**:

- **La semilla podía tumbar el deploy por colisión de `slug`**. `seedGenericCategories` buscaba la categoría
  sólo por nombre (`lower(name)`) y derivaba el slug sin deduplicar, mientras que el índice `UQ_product_categories_slug`
  es único. Con el dueño renombrando "Panadería" a "Panaderia" (que conserva el slug `panaderia`), la fila ya no
  se encontraba por nombre y la semilla insertaba `{name: 'Panadería', slug: 'panaderia'}`: violación del índice
  único, `seed.ts` salía con `process.exit(1)` y **el Pre-deploy Command caía**. Consecuencia: un rename del
  dueño rompía larelease.
- **Corregido** (`fix(seed): do not take the slug of a renamed category`): la semilla ahora busca por nombre **y
  por slug**, considera que la categoría existe si el slug ya está tomado, coloca las nuevas al final del orden
  (`maxPosition + 1`) y **no propaga el error**: una categoría que no se puede crear se avisa por consola y el
  release sigue. Verificado contra el Postgres local con el escenario real (categoría renombrada → seed → sin
  colisión, sin filas nuevas, exit 0) y con specs que fijan el comportamiento.
- Además, `product.entity.ts` declara ahora `onDelete: 'SET NULL'` e `@Index('IDX_products_categoryId')`: la
  entidad dice lo mismo que la migración (antes sólo lo decía la migración).
- **Nota de producto, sin cambio de comportamiento**: una categoría genérica que el dueño **borra** vuelve a
  aparecer en el release siguiente. Es la misma regla que sigue la semilla con el negocio ("Mi negocio"), que
  también se recrea si falta; la documentación del módulo y este log ahora lo dicen explícitamente en vez de
  prometer que la semilla no vuelve a imponer nada.
- Hallazgos cosméticos que quedan como están (no bloquean): el chip "Sin categoría" desaparece si existe una
  categoría real con ese slug (queda documentado en el código); el nombre accesible del chip concatena el
  contador sin separador; el `Select` puede mostrar el placeholder durante el refetch que sigue al alta rápida
  (se autorrepara); el texto del 400 "no hay cambios" cambió y `odd/tasks/vistas-publica-admin.md:154` sigue
  documentando el texto anterior.

### L13 — 2026-11-28 — Corregido el CLI de migraciones (el aviso de L11)

El aviso de L11 quedó cerrado: `npm run migration:run` (el CLI de TypeORM con ts-node) ya no carga los specs de
la carpeta de migraciones.

- **Causa**: `src/database/data-source.ts` declaraba las migraciones con los globs `migrations/*.ts` y
  `migrations/*.js`, y el CLI carga **todo** lo que encuentra en la carpeta: el spec
  `1700000024000-PushSubscriptionOwner.spec.ts` se ejecutaba fuera de Jest y tiraba `describe is not defined`,
  matando el comando antes de aplicar nada.
- **Arreglo**: `data-source.ts` enumera los archivos de la carpeta y deja fuera los `*.spec.ts`/`*.spec.js`
  (y, cuando una migración existe en las dos formas en la misma carpeta, gana el `.ts`, que es la fuente). Los
  archivos siguen anclados al módulo, así que el CLI bajo ts-node usa `src/database/migrations/*.ts` y el runner
  compilado usa `dist/database/migrations/*.js`.
- **Specs**: `src/database/data-source.spec.ts` fijaba los globs exactos; ahora fija el comportamiento: los
  archivos están anclados al módulo, se carga **toda** migración de la carpeta y **ningún** spec.
- **Verificado contra el Postgres local**: `npm run migration:run` ("No migrations are pending"), `npm run
  migration:revert` (revierte `AddProductCategories1700000025000`: tabla y columna desaparecen), `npm run
  migration:run` (reaplica) y `npm run db:seed` (recrea las cuatro categorías genéricas). El runner del deploy
  (`node dist/database/migrate.js`) sigue funcionando: "schema already up to date". Suite del API: 65 suites /
  832 tests verdes.
