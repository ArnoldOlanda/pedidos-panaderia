# Feature: categorias-productos

Categorías de productos: tabla propia, CRUD en el panel con alta rápida desde el formulario del producto, y
catálogo público con filtro por categoría y agrupación en secciones. Rama `feat/categorias-productos`, apilada
sobre `feat/mail-provider-mailtrap`. Sin merge, sin push, sin deploy (decisión del usuario: staging).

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
| T0 | S15 | Tracker + espejo Engram + lista de tareas + rama | `chore(odd): track the categories feature` |
| T1 | S3, S9, S10 | Inline (parent): API — entidad, migración `1700000025000-AddProductCategories`, módulo `categories` (list/create/update/remove) y sus specs | `feat(api): add the product categories catalog` |
| T2 | S1, S11, S12 | Inline (parent): API — `categoryId` en alta y ficha del producto, `category` en las respuestas, filtro `?categoria=` y specs | `feat(api): classify the products by category` |
| T3 | S4, S8 | Inline (parent): Web — `lib/categories.ts`, hooks, pantalla `/admin/categorias`, ruta, nav y `check-entry-routes` | `feat(web): manage the product categories from the panel` |
| T4 | S4, S14 | Inline (parent): Web — selector de categoría con alta rápida en el formulario de publicación y en la ficha, columna en la tabla del panel | `feat(web): pick a category when a product is published` |
| T5 | S5, S13 | Inline (parent): Web — filtro por categoría en la URL, agrupación en secciones y badge en la ficha del producto | `feat(web): filter and group the catalog by category` |
| T6 | S6 | Inline (parent): Web/API — semilla idempotente con las categorías genéricas | `feat(seed): add the generic product categories` |
| T7 | S15 | Inline (parent): cierre — suite completa, typecheck, build, migración aplicada/revertida/reaplicada, e2e y cierre del tracker | `chore(odd): close the categories feature` |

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
