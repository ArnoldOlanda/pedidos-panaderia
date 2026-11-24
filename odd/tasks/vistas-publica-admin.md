# Feature: vistas-publica-admin

> **Objetivo**: partir la UI en **dos vistas** con layouts propios: la **vista pública** (web/ecommerce, sin sidebar, con carrito y checkout, para el comprador en estado invitado o autenticado) y la **vista administrativa** (con sidebar de iconos, para dueño y empleados). La vista pública se rediseña con la skill `design-taste-frontend` (taste), tratada como **place** (panadería).
> **Rama**: `feat/vistas-publica-admin`, apilada sobre `feat/carrito-checkout` → `feat/insumos-inventario` → `feat/produccion-lotes` → `feat/catalogo-permanente` → `feat/operacion-del-negocio` → `feat/buyer-account` → `feat/secure-auth` (todas sin mergear).
> **Delivery**: commits por work unit en la rama; **sin merge, sin push, sin deploy** (acuerdo vigente en las ocho entregas anteriores: el merge y el deploy son del usuario).
> **Runner**: API `jest` (`npm test` en `pedidos-api`); el web **no tiene runner de tests** (verificación con `typecheck` + `build` + revisión visual con capturas + e2e con `curl`).

## Por qué

Hoy hay **un solo layout** (`pedidos-web/src/components/layout.tsx`, 296 líneas) que mezcla las dos vistas: header con carrito + botón de ingreso, y debajo un `aside` con la navegación del negocio (recetas, insumos, productos, pedidos, invitaciones). El comprador invitado ve el sidebar del panel; el dueño ve el catálogo público con la misma barra.

El catálogo **ya no es del día**: `catalogo-permanente` (F4) lo dejó permanente (visible / oculto / agotado) y `carrito-checkout` le agregó carrito y checkout. Lo que falta es que la app **separable en dos experiencias** y que la pública tenga la calidad de un e-commerce de pastelería de verdad, no una grilla de cards con borde.

taste (`design-taste-frontend`) define el estándar de esa vista: para una pastelería es **kind `place`** → fotografías reales que lideran, suelos planos, sin shaders ni loops ni efectos, copy llano, un botón por sección, bordes iguales, micro-interacciones de hover discretas. Hoy la app no tiene ni una foto de producto, y taste no se puede cumplir sin eso.

## Specs

- **S1 — El encargo**: *"necesitamos dividir la ui entre 2 layouts, o bueno dos secciones, una vista publica (web,ecommerce, sin sidebar, con el carrito y checkout) para los compradores donde tienen 2 estados: guest y autenticated, usemos la skill taste para generar esta vista, aqui tambien tendria su seccion de login y regsitro; la otra vista es la administrativa aqui si va el sidebar con iconos, y como dijimos ya no se habla de publicar productos cada dia, si no tener un catalogo que se muestra en la vista publica. define un plan planificar primero que hacer."*
- **S2 — taste en la vista pública, adaptada al React**: la skill se aplica **adaptando su sistema** al stack del repo (React 19 + Vite + Tailwind v4 + shadcn/Radix), no copiando su kit estático. Se toman: el tratamiento `place` (fotografía real, suelo plano, sin efectos ni shaders ni loops, sin captions bajo las imágenes), las reglas de copy (h1 con la categoría y el comprador, un dato duro en la primera pantalla, botones verbo + objeto), la capa de motion (card enlazada levanta 2 px, la foto hace zoom 1.02–1.03 dentro de su marco, el botón sube y baja), los bordes de contenido iguales y un solo sistema (un botón, una card, una escala de radios, un look de enlace).
- **S3 — Los dos estados del comprador**: la vista pública muestra **invitado** (navega, arma carrito, ve el checkout que le pide cuenta) y **autenticado** (además: "Mis pedidos", cuenta, salir). El header público cambia entre los dos estados; no hay sidebar en ninguno.
- **S4 — Carrito y checkout en la vista pública**: el carrito y el checkout quedan dentro del layout público, con su estética nueva. El checkout **pide cuenta**: el API exige sesión y correo confirmado, y el invitado que confirma es llevado a iniciar sesión o registrarse (sin cambiar el contrato del API).
- **S5 — Login y registro como sección pública**: login, registro, verificación de correo, recuperación y restablecimiento de contraseña, invitación y 2FA viven en la vista pública, con su propia estética y sus propios enlaces de ida y vuelta.
- **S6 — La vista administrativa con sidebar de iconos**: el panel tiene su propio layout con un **sidebar de iconos** (no el de texto actual), que colapsa a iconos en pantallas angostas, con la navegación del negocio: Pedidos, Catálogo (productos), Recetas, Insumos, Invitaciones. El estado activo se marca con `aria-current`; los permisos siguen mandando (`canManageCatalog`, `canPublishProducts`, `canManageOrders`, `canManageStaff`).
- **S7 — Prefijo `/admin`**: lo administrativo vive bajo `/admin/...`; lo público conserva sus rutas actuales (`/catalog`, `/catalog/:id`, `/cart`, `/checkout`, `/login`, `/register`, `/orders`, `/sessions`, `/two-factor`, …). Las rutas viejas `/vendor/*` **redirigen** a `/admin/*` para que ningún enlace guardado quede muerto. Un `BUYER` que entre a `/admin` es expulsado a la vista pública con un mensaje.
- **S8 — Nada de "publicar productos cada día"**: la(copy) del panel deja de hablar de publicación diaria: se habla del **catálogo** del negocio. El botón "Publicar producto" pasa a "Agregar al catálogo", la pantalla se titula "Catálogo" y la visibilidad (visible / oculto / agotado) queda como el mecanismo real. **No cambia el modelo de datos**: los productos ya son permanentes desde `catalogo-permanente`.
- **S9 — La ficha del producto (foto y descripción)**: para que taste se cumpla, el producto lleva **`imageUrl`** y **`description`**. Se editan desde el panel (ficha del producto) y se muestran en la vista pública (foto en la card, foto grande y descripción en el detalle). Sin foto, la card muestra un marcador de marca; con foto, la foto manda.
- **S10 — De dónde salen las fotos**: el producto guarda una **URL de imagen** (`imageUrl`), no un archivo subido. El panel ofrece un **selector de fotos de arranque** (un set de fotografías de pastelería bajo licencia, servidas desde `pedidos-web/public/photos/`) y admite pegar cualquier URL propia. El crédito de licencia va **en una sola línea del footer**, como manda taste.
- **S11 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, `ValidationPipe` con `whitelist: true`, specs unitarias con repos mockeados **más** un e2e con `curl` contra el Postgres local, mensajes al usuario en español **neutral sin voseo**, código e identificadores en inglés, newline final en todos los archivos, Conventional Commits, merges `--no-ff`, **sin atribución de IA**.
- **S12 — Sin merge, sin push, sin deploy**: el merge y el deploy siguen siendo del usuario.
- **S13 — Reglas de taste que se respetan y las que no**: se respetan las nueve reglas de casa (sin caption bajo las imágenes, todo visual renderiza, una sección por pantalla, bordes iguales, motion de hover, fotos reales, iconos reales, sin efectos en un place, y las reglas de contactos: sólo calle y distrito, sin número, sin coordenadas, sin teléfono con formato real). **No** se adoptan: los shaders, las escenas, los loops y los grounds con efecto (son de `tech`), ni el sistema HTML/CSS propio del kit (el sistema del repo es shadcn + Tailwind v4).

## Decisiones de diseño

- **D1 — taste adaptado, no embebido**: la vista pública se construye con los componentes del repo y los tokens de `src/index.css`; de taste se toma el **tratamiento y las reglas**, no su CSS. Duplicar el sistema (shadcn + kit) traería dos fuentes de verdad para botones, cards y tipografía.
- **D2 — El layout público se construye desde cero**: `layout.tsx` actual se **parte** en `public-layout.tsx` y `admin-layout.tsx`. Nada queda en un layout "híbrido": el público no tiene `aside`, el admin no tiene carrito.
- **D3 — La home pública es el catálogo**: `/` muestra la landing pública (hero con fotografía + reja del catálogo permanente). El catálogo permanente **no** es una pantalla aparte de marketing: es el catálogo real, con los agotados marcados y sin botón de pedir.
- **D4 — El catálogo público conserva sus rutas**: no se renombra `/catalog` a `/catalogo` ni `/cart` a `/carrito`: los paths públicos ya son contrato con el comprador (enlaces guardados, push, emails de verificación).
- **D5 — `/admin` con redirección**: `/vendor/*` → `/admin/*` con `<Navigate replace>`, para no romper los enlaces de la app ni los que la gente ya tiene guardados.
- **D6 — El sidebar del admin es de iconos con etiqueta**: ícono + texto en desktop, ícono solo (con `aria-label` y `title`) cuando colapsa, con tooltips. Los tokens `--sidebar*` ya existen en `src/index.css`: el sidebar se construye sobre esa capa semántica, sin CSS nuevo suelta.
- **D7 — La foto es una URL, no un upload**: subir archivos exige multer, almacenamiento y un bucket: es una entrega aparte (riesgos 1 y 5). Con `imageUrl` el panel resuelve la ficha hoy y el upload entra después sin cambiar el modelo.
- **D8 — La descripción es texto plano, opcional, con límite de 1000 caracteres**: se muestra en el detalle y como texto SEO del producto; no es HTML.
- **D9 — `PATCH /products/:id` pasa a ser la ficha**: acepta `name?`, `imageUrl?`, `description?` (todos opcionales, al menos uno). El renombrado actual (`PATCH /products/:id` con `{name}`) **deja de ser un contrato aparte** y se subsume; el precio sigue sin ser escribible y la visibilidad sigue con su propia ruta. El API sólo lo consume este repo.
- **D10 — La vista pública no cambia el contrato del API**: el checkout sigue exigiendo sesión y correo confirmado; el invitado que confirma es derivado a `/login` con la vuelta al checkout. La foto y la descripción se leen, no se escriben desde la vista pública.
- **D11 — Radios y escala en la vista pública**: taste marca `square` para un place y `soft` por default. El panel (shadcn) ya vive con `--radius: 0.625rem` y **no se toca**: la vista pública usa una escala propia, plana y casi sin radios, para diferenciarse del panel. Los tokens públicos viven en una capa `[data-view="public"]` sobre el `:root` existente: una sola fuente de verdad, dos Skin.
- **D12 — Copy en español neutral sin voseo**: manda la regla de casa, aunque taste escriba en otro idioma. El h1 público nombra la categoría y el comprador; la primera pantalla lleva un dato duro (por ejemplo, cuántos productos del catálogo están disponibles hoy).
- **D13 — Verificación visual con capturas**: el web no tiene runner de tests, pero la máquina tiene `brave-browser`, que sirve como Chromium para `shoot.mjs` de taste: se levantan capturas de la vista pública a 1440, 1024, 768 y 390 y se revisan a ojo. `consistency.mjs` y `check.mjs` miden el markup del kit: **no** corren sobre la SPA (se reporta como limitación, no como FAIL).
- **D14 — La evidencia visual es del padre**: los subagentes que escriban la vista pública dejan el código; el padre revisa el diff y las capturas antes de cerrar cada work unit. La regla de "revisar el diff completo" yaPagó caro en `carrito-checkout`.

## Contrato de API

### Columnas (`products`, migración nueva)

| Columna | Tipo | Detalle |
|---|---|---|
| `imageUrl` | varchar(500) nullable | URL de la foto del producto (null = marcador de marca) |
| `description` | text nullable | descripción del producto, hasta 1000 caracteres |

La migración es **aditiva**: no toca ni borra datos existentes y su `down` borra las dos columnas. Riesgo item 1 (datos) → se aplica y se revierte contra el Postgres local.

### Rutas

| Método | Ruta | Cambio |
|---|---|---|
| GET | `/products/catalog` | la forma agrega `imageUrl` y `description` (público) |
| GET | `/products/:id` | la forma agrega `imageUrl` y `description` (público) |
| GET | `/products` | la forma agrega `imageUrl` y `description` (panel) |
| POST | `/products` | acepta `imageUrl?` y `description?` |
| PATCH | `/products/:id` | pasa a ser la **ficha**: `name?`, `imageUrl?`, `description?` (renombrar deja de ser un contrato aparte) |
| PATCH | `/products/:id/visibility` | sin cambios |
| PATCH | `/products/:id/stock` | sin cambios |

**Restricción**: `price` sigue rechazándose con 400 en `POST /products` ("El precio no se envía: sale de la receta").

## Tareas

- [x] **T1** — Tracker + rama `feat/vistas-publica-admin` (desde `feat/carrito-checkout`) + espejo Engram + bookkeeping de los checkboxes que mentían — Spec: S1, S12 — route: inline — commit: `a4525ca`
- [x] **T2** — API de la ficha: migración aditiva (`imageUrl`, `description`), entidad, `CreateProductDto` y `UpdateProductListingDto` (ficha: `name?`, `imageUrl?`, `description?`), `PATCH /products/:id` como ficha, `imageUrl`/`description` en las tres formas de producto, specs de los servicios y del controller — Spec: S9, S11 — route: inline + subagente (specs) — commit: `acfccb1`
- [x] **T3** — Web de la ficha: tipos y hooks (`lib/products.ts`, `use-update-product-listing`), editor de ficha en el panel (selector de fotos de arranque + URL propia + descripción), card y detalle con la foto y la descripción — Spec: S9, S10 — route: subagente — commit: `74a0c2d`
- [x] **T4** — Router de dos vistas: `PublicLayout` y `AdminLayout`, prefijo `/admin`, redirección `/vendor/*` → `/admin/*`, `BUYER` expulsado de `/admin` (`StaffRoute`), rutas públicas intactas, guarda de permisos por entrada del admin — Spec: S6, S7 — route: inline — commit: `d8d815a`
- [x] **T5** — Layout administrativo: sidebar de iconos (tokens `--sidebar*`), colapso a iconos en pantalla angosta, `aria-current` en el activo, iconos y tooltip, navegación por permisos; el header del admin **no** lleva carrito — Spec: S6 — route: inline — commit: `d8d815a`
- [x] **T6** — Layout público (taste): header con los dos estados (invitado / autenticado), navegación (Catálogo, Mis pedidos, carrito con contador), footer con datos del negocio, enlace al panel y **una sola línea de crédito** de fotos; grounds planos, sin `aside`, sin card con borde en el chrome — Spec: S2, S3, S5, S10, S13 — route: inline (base) + subagente — commits: `d8d815a`, `895572c`
- [x] **T7** — Home + catálogo públicos (taste): hero con fotografía de la pastelería y un dato duro, reja del catálogo permanente con foto, nombre, precio y estado agotado, botón verbo + objeto, card enlazada que levanta 2 px y foto con zoom 1.02–1.03, bordes de contenido iguales, una sección por pantalla — Spec: S2, S3, S8, S13 — route: subagente — commit: `895572c`
- [x] **T8** — Detalle de producto público: foto grande, descripción, precio, disponibilidad y fecha de vencimiento, agregar al carrito; sin caption bajo la foto — Spec: S2, S9 — route: subagente — commit: `895572c`
- [x] **T9** — Carrito y checkout públicos: estética pública coherente, carrito sin sesión, checkout que pide cuenta al confirmar y vuelve al checkout al iniciar sesión, estado de agotado con aviso — Spec: S3, S4 — route: subagente — commit: `895572c`
- [x] **T10** — Login y registro (sección pública): login, registro, verificación, recuperación, restablecimiento, invitación y 2FA con la estética pública; enlaces de ida y vuelta; mensajes en español neutral — Spec: S5 — route: subagente — commit: `895572c`
- [x] **T11** — Copy del panel sin "publicar diario": "Catálogo" en vez de productos publicados, "Agregar al catálogo" en vez de "Publicar producto", la visibilidad como mecanismo real, el buscador de pedidos intacto — Spec: S8 — route: subagente — commit: `74a0c2d`
- [x] **T12** — Verificación del API: suite completa, `tsc --noEmit`, migración aplicada **y revertida** y reaplicada contra el Postgres local, e2e con `curl` (ficha guardada y leída en las tres formas; `price` sigue rechazado; `PATCH` de ficha; `BUYER` con 403 en las rutas de panel) — Spec: S11 — route: inline — commit: `acfccb1`
- [x] **T13** — Verificación del web: `typecheck` + `build`, capturas de la vista pública a 1440/1024/768/390 con `shoot.mjs` y `CHROME_PATH=/usr/bin/brave-browser`, revisión a ojo contra la lista de taste, diff revisado por el padre — Spec: S2, S13 — route: inline
- [x] **T14** — Cierre: este tracker cerrado, espejo Engram actualizado, memoria de continuidad actualizada — Spec: S12 — route: inline

## Log

### L1 — 2026-11-20 — pedido del usuario (verbatim)

> "necesitamos dividir la ui entre 2 layouts, o bueno dos secciones, una vista publica (web,ecommerce, sin sidebar, con el carrito y checkout) para los compradores donde tienen 2 estados: guest y autenticated, usemos la skill taste para generar esta vista, aqui tambien tendria su seccion de login y regsitro; la otra vista es la administrativa aqui si va el sidebar con iconos, y como dijimos ya no se habla de publicar productos cada dia, si no tener un catalogo que se muestra en la vista publica. define un plan planificar primero que hacer."

**Cómo se lee**: dos vistas con layouts propios; la pública es un e-commerce sin sidebar, con carrito y checkout, con dos estados del comprador y su sección de login/registro, rediseñada con taste; la administrativa tiene sidebar de iconos; y el catálogo ya no se publica "cada día" sino que es permanente y se muestra en la vista pública. El encargo termina pidiendo **un plan primero**.

### L2 — 2026-11-20 — decisiones del usuario (verbatim)

> "Adaptar el sistema al React (recom.)"
> "Arma carrito; el checkout pide cuenta"
> "Agregar foto y descripción al producto"
> "Prefijo /admin para la vista administrativa"

**Cómo se lee**:
1. **taste se adapta al React**: se toma su sistema y sus reglas y se implementa en el stack del repo; no se embebe la página estática del kit ni se duplica el sistema de diseño.
2. **El invitado** navega y arma carrito; **el checkout le pide cuenta** (es el contrato del API hoy: sesión + correo confirmado). La vista pública muestra los dos estados.
3. **La ficha del producto** lleva foto y descripción, editables desde el panel (la "ficha del producto" que quedó pendiente del plan de Engram).
4. **Rutas**: lo administrativo bajo `/admin`; lo público conserva sus rutas.

### L3 — 2026-11-20 — el estado que hereda esta feature

- **Ocho entregas cerradas y apiladas**, sin mergear: `secure-auth` → `buyer-account` → `operacion-del-negocio` → `catalogo-permanente` → `produccion-lotes` → `insumos-inventario` → `carrito-checkout`. La última: 44 suites / 562 tests, e2e verde.
- **El catálogo ya es permanente**: `products.visibility` (VISIBLE | HIDDEN | SOLD_OUT) y sin fecha de cierre; el precio sale de la receta y `products.price` es la única verdad del precio cobrado. **Esta feature no cambia el modelo del catálogo**: sólo le agrega la ficha (foto y descripción) y le cambia la presentación.
- **El carrito vive en el navegador** (zustand + `localStorage`, sólo `productId` + `quantity`), y el checkout crea **un** pedido con N líneas, con el precio calculado por el backend y el stock reservado todo o nada.
- **El único layout actual** es `src/components/layout.tsx` (296 líneas): header con carrito + ingreso + `aside` con la navegación del negocio. Es el punto de partida de la partición.
- **El sidebar del admin hoy es de texto**, con el toggler móvil ya resuelto (`sidebar-mobile-toggler` en `pedidos-web/odd/tasks/`); los tokens `--sidebar*` ya están en `src/index.css` (claro y oscuro) aunque no hay componente de sidebar.
- **Las fotos de taste**: `~/.agents/skills/design-taste-frontend/assets/photos/img/` trae 66 WebP de pastelería y oficios bajo licencia Unsplash/Commons, con `photos.json` y `photos.mjs credits` para la línea de crédito del footer. La máquina tiene `brave-browser` (Chromium) para `shoot.mjs` con `CHROME_PATH`.
- **El web no tiene runner de tests** (`npm test` es un `echo`): la verificación es `typecheck` + `build` + revisión del diff + e2e con `curl` + capturas a ojo.

### L4 — 2026-11-20 — riesgos que la feature asume

- **Riesgo item 1 (datos)**: la migración agrega dos columnas y toca `PATCH /products/:id`, que hoy es el renombrado. Se aplica y se revierte contra el Postgres local antes de cerrar T2.
- **Riesgo item 3 (contrato compartido)**: `PATCH /products/:id` cambia de forma (renombrado → ficha) y las tres formas de producto agregan campos. Los consumidores están en este repo (`pedidos-web`).
- **Riesgo item 6 (sin test que lo detecte)**: el diseño de la vista pública no lo cubre ningún test: se compensa con capturas y revisión visual (T13).
- **Deuda que se arrastra y no se toca**: la ficha de producto con **upload de archivo** (multer + almacenamiento) queda fuera; el precio manual por producto, la cancelación de pedidos, la baja de merma y el FIFO por precio de compra siguen abiertos del plan de Engram; los jobs de retención (`auth_audit_log`, `two_factor_challenges`, `email_verifications`) siguen pendientes.

### L5 — 2026-11-20 — cómo se hizo (evidencia)

**El plan primero**: el tracker se escribió con las cuatro decisiones del usuario ya tomadas (taste adaptado al React, invitado que arma carrito y el checkout le pide cuenta, ficha con foto y descripción, prefijo `/admin`). Las tareas se repartieron en tres subagentes con **superficies disjuntas** (la tienda, la compra y la cuenta, el panel) y el resto inline (el router, los dos layouts, la capa de tokens y la verificación).

**Lo que entró**:

| Commit | Qué |
|---|---|
| `a4525ca` | el tracker y la rama |
| `acfccb1` | **API**: migración `ProductListing` (`imageUrl`, `description`), `UpdateProductListingDto`, `PATCH /products/:id` como ficha (el renombrado se subsume), el validador `IsImageUrl`, `imageUrl`/`description` en las tres formas de producto, `RenameProductDto` borrado, specs |
| `d8d815a` | **la partición**: `PublicLayout` y `AdminLayout`, `StaffRoute`, el router con las dos ramas y `/admin`, `pages/vendor/` → `pages/admin/`, el rail de iconos del panel, el set de fotos en `public/photos/` |
| `895572c` | **la tienda**: home, catálogo, detalle, carrito, checkout, login, registro, verificación, recuperación, restablecimiento, invitación, 2FA, sesiones y "Mis pedidos", más la capa `[data-view='public']` de taste y el set de fotos con su crédito |
| `74a0c2d` | **el panel**: el diálogo de la ficha (selector de fotos + URL propia + descripción), el alta con foto y descripción, y la copy sin "publicar" |
| `a142cc1` | **el fix**: cada dirección vieja `/vendor/*` cae en su pantalla y no en la primera |

### L6 — 2026-11-20 — verificación observada (T12 y T13)

**API**: suite **44 suites / 567 tests** en verde; `npx tsc --noEmit` en 0. La migración `ProductListing1700000018000` aplicada, **revertida** y reaplicada contra el Postgres local: el `down` borra las dos columnas y no toca las filas.

**e2e con `curl` contra la API real**:

| Prueba | Resultado |
|---|---|
| `PATCH /products/:id` con foto y descripción | **200**, las dos formas del panel y las dos del público los leen |
| `PATCH /products/:id` con `{"imageUrl": null, "description": null}` | **200**: la foto y la descripción se quitan |
| `PATCH /products/:id` con `{}` | **400** "No hay cambios: envía el nombre, la foto o la descripción" |
| `PATCH /products/:id` con `imageUrl: "no es una dirección"` | **400** "La dirección de la foto no es válida" |
| `PATCH /products/:id` con una descripción de 1200 caracteres | **400** "La descripción es demasiado larga" |
| `POST /products` con `price` | **400** "El precio no se envía: sale de la receta" (el precio sigue sin escribirse a mano) |
| `GET /products` y `PATCH /products/:id` como `BUYER` | **403** en las dos |

**Web**: `npm run typecheck` y `npm run build` en verde (el aviso de chunk >500 kB es preexistente).

**Capturas** (`shoot.mjs` de taste con `CHROME_PATH=/usr/bin/brave-browser`, contra el dev server): home a 1440 y a 390, catálogo, detalle con foto, carrito, checkout con el carrito lleno y con el invitado, login y panel con sesión (esta última con un script propio de CDP, porque la cookie de sesión es httpOnly y no se puede poner desde la página). Lo que se corrigió **después de mirarlas** (el padre, no los subagentes):

1. El hero no llenaba la primera pantalla: ahora el bloque del hero mide la pantalla completa en escritorio (`md:min-h-[calc(100vh-4rem)]`).
2. El botón de notificaciones competía con la acción principal del header: bajó al footer y quedó como botón secundario.
3. El crédito de las fotos nombraba dos veces al mismo autor: ahora el autor repetido se nombra una vez.
4. El segundo "Ver el catálogo" era un botón que repetía el del hero: ahora es un enlace de texto con la misma palabra.
5. El header se rompía en 390 (la marca partía en dos líneas y el nav se amontonaba): la marca no parte, el carrito es el ícono solo y los enlaces de cuenta bajaron al footer.
6. La redirección `/vendor/*` caía en `/admin/orders` en vez de en la pantalla que pedía: ahora cada dirección vieja cae en la suya.

**La base local quedó como estaba**: la foto y la descripción de prueba se quitaron del producto y la cuenta de comprador del e2e se borró.

### L7 — 2026-11-20 — riesgos y pendientes que deja esta entrega

- **Riesgo item 1 (datos)**: la migración agrega dos columnas y reescribe el contrato de `PATCH /products/:id` (el renombrado pasa a ser la ficha). Se aplicó y se revirtió contra la base real; el `down` funciona.
- **Riesgo item 3 (contrato compartido)**: `GET /products/catalog`, `GET /products/:id` y `GET /products` agregan dos campos, y `PATCH /products/:id` cambia de forma. El único consumidor es este repo.
- **Riesgo item 6 (sin test que lo detecte)**: el diseño de la tienda no lo cubre ningún test. Se compensó con capturas y revisión a ojo; la única verificación automática del web sigue siendo `typecheck` + `build`.
- **Lo que taste no pudo cumplir y por qué**: los `checkers` de la skill (`consistency.mjs`, `check.mjs`, `perf.mjs`) miden el markup del kit HTML estático y **no corren sobre la SPA**: se verificó a mano contra la lista. No hay fotos de los productos de este negocio: el set de arranque son cuatro cuadros del oficio, con su crédito en el footer, y el producto sin foto muestra la marca.
- **El upload de archivo sigue fuera**: la foto es una URL. Subir archivos es otra entrega (almacenamiento, bucket, limpieza).
- **Los subagentes pueden editar fuera de la superficie**: pasó con el editor de la ficha, que importa `BrandMark` de `components/public/` (de otro subagente). Se revisó el diff completo y el import es correcto; queda como acoplamiento a vigilar.
- **Sin merge, sin push, sin deploy** (S12): la producción sigue con la app de una sola vista.

### L8 — 2026-11-20 — cambio de requisito: el CRUD de usuarios reemplaza a las invitaciones

El usuario cambió el enfoque del alta del equipo (tracker `odd/tasks/usuarios-del-negocio.md`): el dueño **crea la cuenta** en un CRUD de usuarios del panel, con la contraseña **escrita a mano o generada**, y le **manda las credenciales por correo**. El flujo de invitaciones (tabla `invitations`, `POST /auth/invitations`, `POST /auth/invitations/accept` y las pantallas correspondientes) **se borra**.

**Qué NO se reescribe acá**: los specs de este tracker se dejan como están; esta anotación dice qué cambió y por qué.

**Lo que cambia en este tracker**: la pantalla de Invitaciones del panel pasa a ser la de Usuarios, y la pantalla pública de aceptar una invitación se borra: el login del equipo pasa a ser `/admin/login` (mismo endpoint, copy distinto según la ruta).

**Lo que NO cambia**: la partición de las dos vistas, el prefijo `/admin`, el rediseño con taste de la tienda y la ficha del producto.
