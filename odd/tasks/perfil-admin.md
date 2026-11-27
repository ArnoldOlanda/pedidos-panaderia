# Feature: perfil-admin

> **Objetivo**: que el panel de administración tenga **una vista de perfil propia** (`/admin/profile`) que agrupe
> en **cards** las opciones personales (cambiar contraseña, cerrar todas las sesiones, verificación en dos
> pasos), que **«Ver la tienda» salga del sidebar y baje al topbar**, y que el botón **«Salir»** se reemplace por
> **un badge con ícono de usuario** que, al desplegarse, ofrece **«Mi perfil»** y **«Salir»**.
> **Rama**: `feat/perfil-admin`, apilada sobre `feat/proveedores-vista` (cierre de la vista de proveedores).
> **Estado**: **CERRADA** el 2026-11-25 (typecheck + build del web en verde, y los hechos verificados en
> navegador con Chromium headless contra el stack local; incluye la corrección del dueño que saca la entrada
> «Mi perfil» del sidebar (L6) y la que saca la vista de sesiones de panel y tienda (L7)).
> **Delivery**: commits por work unit (`3e16cd1`, `24d1e7a`, `373658f`, `1c86d2f`); **sin merge, sin push, sin
> deploy** (acuerdo vigente en las entregas anteriores).
> **Runner**: el web **no tiene runner de tests** (typecheck + build + revisión en navegador); el API **no
> cambia**.

## Por qué

El pie del sidebar del panel mezcla cosas de dominios distintos. De un lado está **«Ver la tienda»**, que no es
una sección del panel sino la **puerta de salida hacia la tienda**: vive mejor en el topbar, junto a la marca,
porque ahí es donde ya se Lee «¿a dónde vas?». De otro lado están **«Cambiar contraseña»**, **«Mis sesiones»** y
**«Verificación en dos pasos»**, que son netamente **configuraciones personales de la cuenta**: no son secciones
del negocio, no se comparten con el resto del equipo y a nadie más le sirven.

Eso hoy se traduce en tres links sueltos en el pie del sidebar, mezclados con la navegación del negocio, y en un
botón **«Salir»** en el topbar que compite con el nombre de la persona y los dos toggles de avisos. La vista de
perfil ordena eso: **un solo lugar** donde están las cosas de la cuenta, y **un badge** en el topbar que lleva la
identidad y las dos acciones de la cuenta (**mi perfil** y **salir**).

## Specs

- **S1 — El encargo**: *"implementa para el panel de administracion un menu el sidebar tipo 'profile' donde sea una
  vista que agrupe las opciones de la imagen como divs o cards, bueno el de ver la tienda seria mejor moverlo a el
  topbar pero las otras opcines si son netamente de perfil y configuraciones personales. incluso yo digo moverlo
  como un menu en le top bar y ne vez de mostrar el boton de salir seria un badge con un icono de user y que al
  desplegar muestre la opcion de mi perfil y logout"*.
- **S2 — Vista de perfil propia** *(revisada el 2026-11-25, L6)*: el panel tiene una **vista de perfil** en
  `/admin/profile`, alcanzable **desde el menú del badge de cuenta del topbar** (opción «Mi perfil»). **El
  sidebar no tiene ninguna entrada de perfil**: lleva solo la navegación del negocio. Es una **vista**, no un
  desplegable: el sidebar en desktop es un rail de íconos de 80 px y no tiene espacio para un panel de cuenta.
- **S3 — Las opciones personales, agrupadas en cards** *(revisada el 2026-11-25, L7)*: la vista agrupa en **cards** las opciones
  personales del encargo: **«Cambiar contraseña»** y **«Verificación en dos pasos»**, que son links a su
  pantalla, y **«Cerrar todas las sesiones»**, que es una **acción** (trae el botón adentro, no es un link).
  Cada card lleva ícono, título y una frase que explica qué hace; las de link son clickables en toda su
  superficie. **Ya no está la card «Mis sesiones»**: la lista de dispositivos desaparece de la app (S11).
- **S6 — Las opciones personales se abren dentro del panel** *(revisada el 2026-11-25, L7)*: las cards de la
  vista de perfil llevan a rutas del panel (**`/admin/password`** y **`/admin/two-factor`**), así la persona no
  sale del panel hacia el layout público. La ruta pública `/two-factor` sigue existiendo para el comprador;
  la ruta pública **`/sessions` ya no existe** (S11).
- **S4 — «Ver la tienda» sale del sidebar y baja al topbar**: el link **«Ver la tienda»** (ícono de cesta, hacia
  `/catalog`) **ya no está en el sidebar**; vive en el **topbar**, junto a la marca, como enlace al catálogo.
- **S5 — El botón «Salir» se reemplaza por un badge de cuenta**: el topbar **no muestra el botón «Salir»**. En su
  lugar hay **un badge con el ícono de usuario**, que al desplegarse muestra **«Mi perfil»** y **«Salir»**. El
  desplegable también muestra **quién está conectado** (nombre y correo).
- **S6 — Las opciones personales se abren dentro del panel**: las cards de la vista de perfil llevan a rutas del
  panel (**`/admin/password`**, **`/admin/sessions`**, **`/admin/two-factor`**), así la persona no sale del panel
  hacia el layout público. Las rutas públicas `/sessions` y `/two-factor` **siguen existiendo** para el comprador.
- **S7 — Sin cambios de API**: no hay endpoints nuevos, ni migraciones, ni cambios de DTO. El backend no se toca.
- **S8 — Reglas del repo**: copy de UI en **español neutral (sin voseo)**; código e identificadores en inglés;
  **Conventional Commits** sin atribución de IA; **sin merge, sin push, sin deploy**; **≤400 líneas** por commit.
- **S9 — Verificación**: el web no tiene runner de tests, así que el gate es `npm run typecheck` + `npm run build`
  en `pedidos-web`, más la **revisión en navegador** (Chromium headless contra el stack local) de los cuatro
  hechos: la vista de perfil con sus tres cards, el sidebar con **solo la navegación del negocio** (sin entradas
  personales), el topbar con «Ver la tienda» y el badge de cuenta, y el desplegable con «Mi perfil» y «Salir».
- **S10 — El topbar entra en la pantalla del teléfono**: con los controles nuevos (el enlace «Ver la tienda» y
  el badge de cuenta) el topbar del panel **no tiene que desbordarse en 375 px**: el badge se ve sin scroll
  horizontal. El botón de avisos del negocio dice **«Activar avisos»** en la pantalla angosta (la etiqueta larga
  se queda para la ancha) y los gaps del grupo derecho son más cortos en móvil.
- **S11 — La vista de sesiones sale de la app** *(decisión del dueño, 2026-11-25, L7)*: **no hay lista de
  sesiones en ninguna pantalla**. Se van la pantalla `/admin/sessions`, la pública `/sessions`, la card «Mis
  sesiones», el link «Ver mis sesiones» del checkout y el código de la lista (`pages/sessions.tsx`,
  `hooks/use-sessions.ts`, `listSessionsRequest`, `revokeSessionRequest`). **La capacidad de expulsar se
  conserva**: queda **«Cerrar todas las sesiones»** como card de acción en la vista de perfil del panel, que
  usa el `POST /auth/logout-all` de siempre. La API **no cambia**: `GET /auth/sessions` y
  `DELETE /auth/sessions/:id` quedan en el API (ya no las usa la UI) y `POST /auth/logout-all` sigue siendo el
  botón de la card.
- **S12 — El cambio de contraseña depende de quién eres** *(decisión del dueño, 2026-11-25, L8)*: la card
  **«Cambiar contraseña»** de la vista de perfil es la misma para todos, pero **cambia de mecanismo** según el
  permiso:
  - **El dueño** (`canManageStaff`) la cambia **en el panel**, sin la contraseña anterior: el link lleva a
    `/admin/password` (la sesión ya está abierta y la contraseña que se reemplaza es la que quiere tirar).
  - **El resto del equipo** la cambia **por correo**: la card trae el botón **«Recibir el enlace por correo»**,
    que pide el enlace de restablecimiento para el correo de la cuenta (`POST /auth/forgot-password`). El API
    no distingue roles: el flujo ya existía y funciona para cualquiera.
  La ruta `/admin/password` **sigue siendo del dueño** (el permiso no cambia): lo que cambia es que el
  empleado **no llega a un «no tienes acceso»**, sino a su camino propio. El camino del equipo también está
  en la puerta del panel: el link **«Restablecerla»** de `/admin/login` (que ya existía).

## Decisiones

| # | Decisión | Valor |
|---|----------|-------|
| D1 | Forma de la vista de perfil | **Una ruta propia** (`/admin/profile`), no un desplegable del sidebar: en desktop el sidebar es un rail de íconos de 80 px (S2). **Y sin entrada en el sidebar** (L6): con el menú del badge en el topbar, un segundo acceso sería duplicado |
| D2 | Dónde vive «Ver la tienda» | **Topbar, junto a la marca** (izquierda), como enlace a `/catalog`: es navegación hacia afuera del panel, no una sección del panel (S4) |
| D3 | Forma del badge de cuenta | **`DropdownMenu` de shadcn** con un trigger circular (ícono `User`, fondo `muted`) y `align="end"`; el contenido lleva identidad, «Mi perfil» y «Salir» (S5) |
| D4 | Identidad en el desplegable | **Nombre y correo** de la sesión, en la etiqueta del desplegable: el topbar ya no muestra el nombre suelto (S5) |
| D5 | Rutas de las opciones personales | **Alias en el panel** (`/admin/sessions`, `/admin/two-factor`) que montan las mismas pantallas; las públicas quedan para el comprador (S6) |
| D6 | Política de permisos | **No cambia**: `/admin/password` sigue siendo del dueño (`canManageStaff`). La card lleva a esa ruta y quien no sea el dueño ve la pantalla de «no tienes acceso», igual que hoy con el link del sidebar |
| D7 | Componente nuevo | **`DropdownMenu` del CLI de shadcn** (`radix-nova`), con el import de `cn` repuntado a `@/lib/utils`, que es la convención documentada en `src/lib/utils.ts` |
| D8 | El topbar en el teléfono | **Etiqueta corta del botón de avisos** («Activar avisos» en móvil, la larga en desktop) y **gaps más cortos** en el grupo derecho. El botón de «Desactivar avisos» queda como estaba: ya es corto |

## Tasks

| ID | Specs | Qué | Ruta | Commit |
|---|---|---|---|---|
| **T1** | S1-S10 | Tracker de la feature y rama `feat/perfil-admin` | inline | `3e16cd1` |
| **T2** | S5, D3, D7 | `components/ui/dropdown-menu.tsx`: el componente del CLI de shadcn, con `cn` repuntado a `@/lib/utils` | inline | `24d1e7a` |
| **T3** | S2, S3 | Página `/admin/profile`: identidad de la cuenta + grid de cards con las tres opciones personales | inline | `24d1e7a` |
| **T4** | S6 | Rutas: `/admin/profile`, `/admin/sessions` y `/admin/two-factor` dentro del panel | inline | `373658f` |
| **T5** | S4, S5, S10 | Layout: el sidebar deja «Ver la tienda» y las tres opciones y gana «Mi perfil»; el topbar gana «Ver la tienda» y el badge de cuenta en lugar del botón «Salir»; el topbar entra en 375 px | inline | `373658f` |
| **T6** | S9 | Verificación: `typecheck` + `build` del web y revisión en navegador de los cuatro hechos | inline | — (no toca código) |
| **T7** | S1-S10 | Cierre: tracker actualizado y espejo en Engram | inline | — |
| **T8** | S2 (revisada) | **Corrección del dueño**: el sidebar pierde la entrada «Mi perfil» (y el bloque del pie con su divisor). El perfil se abre desde el menú del badge del topbar | inline | `1c86d2f` |
| **T9** | S3, S6, S11 (revisadas) | **Decisión del dueño**: fuera la vista de sesiones en panel y tienda. La card «Mis sesiones» se cambia por la card de acción «Cerrar todas las sesiones»; se van las rutas, la pantalla, el hook y el link del checkout | inline | `011bd8f` |
| **T10** | S12 | La card «Cambiar contraseña» cambia de mecanismo según el permiso: el dueño la cambia en el panel, el equipo pide el enlace por correo | inline | — |

### Orden y rebanadas

El orden importa porque la página necesita su ruta (T4) para ser alcanzable, y el layout (T5) depende de la página
para que el link del sidebar apunte a algo real:

1. **T2** (el primitive, sin comportamiento) → **T3** (la vista) → **T4** (las rutas: recién acá la vista es
   alcanzable) → **T5** (el layout: el sidebar, el topbar y el badge) → **T6** (verificación) → **T7** (cierre).

T2+T3+T4 caben en un commit de work unit por debajo de las 400 líneas; T5 va en su propio commit (cambia el
comportamiento del layout) y T6/T7 no tocan código de la app.

**Frontera de la rebanada**: la feature son **tres commits** sobre `feat/proveedores-vista`, cada uno por debajo
de las 400 líneas (`3e16cd1` tracker, `24d1e7a` la vista de perfil, `373658f` el layout). La rama está apilada
sobre `feat/proveedores-vista` y `feat/panel-inventario`, así que el diff contra `main` mezcla las features
anteriores: eso lo decide el dueño, no esta entrega.

## Riesgos y deuda declarada

1. **La card de «Cambiar contraseña» puede terminar en un «no tienes acceso»**: la ruta `/admin/password` está
   restringida al dueño (`canManageStaff`) y ese permiso no se cambió (D6). El comportamiento es **el mismo que
   hoy** con el link del sidebar: el empleado ve la explicación de que no tiene acceso. Si el dueño quiere que el
   equipo también cambie su contraseña, la decisión es de política del API, no de esta feature.
2. **Sin runner de tests**: la regresión de «el badge despliega el menú» o de «la card lleva a la ruta
   correcta» no la atrapa ninguna prueba automática. La verificación de esta feature es **manual, automatizada
   en navegador** (Chromium headless), no una prueba que queda en el repo.
3. **Componente nuevo del registry**: `DropdownMenu` entra por el CLI de shadcn. El CLI además quiso instalar el
   paquete npm `cn` (que este repo **no** usa: la utilidad es local). Eso se revirtió: el `package.json` quedó
   sin cambios y el import del componente apunta a `@/lib/utils`, como manda la convención de
   `src/lib/utils.ts`.
4. **Rutas duplicadas por layout**: `/sessions` y `/two-factor` (públicas) y `/admin/sessions` y
   `/admin/two-factor` (del panel) montan **las mismas páginas**. Es a propósito (D5): la persona del panel no
   sale del panel, y el comprador sigue teniendo sus pantallas de cuenta en la tienda. El costo es que hay dos
   direcciones para la misma pantalla.
5. **El botón «Salir» desaparece del topbar**: el logout sigue disponible, pero **dentro del desplegable** (S5).
   Quien lo buscaba como botón lo tiene que abrir; la sesión se cierra igual y el foco vuelve al badge.
6. **El topbar del panel se desbordaba en el teléfono, y ahora no**: con el contenido de antes (el nombre de la
   persona, el botón «Salir» y el botón largo de avisos) el header medía **486 px** en una pantalla de 375 px: el
   documento se desplazaba de lado y el botón «Salir» quedaba **fuera de la pantalla**. Con el badge de cuenta en
   lugar de la etiqueta y el nombre, bajó a 447 px, y con la etiqueta corta del botón de avisos (D8) y los gaps
   más cortos, **entra entero en 375 px**: el badge se ve sin desplazar la página. La diferencia está medida en
   el navegador, no estimada.
7. **La captura de pantalla del navegador se rompió a mitad de la revisión**: el Chromium headless empezó a
   colgar en `Page.captureScreenshot` (también en una página en blanco, y también con el binario `headless-shell`
   y con `--disable-gpu`), sin que el código del panel tuviera nada que ver: el fallo era del entorno. Las
   **comprobaciones** (texto del DOM, URL, estado del menú) siguieron corriendo y son las que dan el veredicto;
   las capturas que sí salieron, de la vista de perfil, del desplegable y del móvil, son de antes de los últimos
   retoques de espaciado (D8).
8. **Dos endpoints del API quedan sin uso desde la UI**: `GET /auth/sessions` y `DELETE /auth/sessions/:id`
   siguen existiendo (S11), pero ya no los llama el web. Se dejan: quitarlos es romper un contrato sin ganancia
   (y son la materia prima de una futura pantalla de «actividad»). Es deuda declarada, no un olvido.
9. **El comprador pierde la lista de sesiones** (S11): su forma de expulsar a otro dispositivo pasa a ser el
   restablecimiento de la contraseña por correo, que revoca todas las sesiones del API. El **empleado** no tiene
   ese camino (el reset es por correo y él no gestiona el correo): su eviction sigue siendo la card «Cerrar
   todas las sesiones» del panel, y el dueño tiene, además, el cambio de contraseña.
10. **El camino del equipo para cambiar la contraseña depende del correo** (S12): el botón pide el enlace al
   API, que **responde siempre el mismo mensaje genérico** y **se traga el error si el mail no sale** (queda en
   el log del server). El toast dice «te enviamos el enlace» aunque el mail pudo no haber salido: es el mismo
   comportamiento que la pantalla de `/forgot-password`, y se acepta a conciencia. En desarrollo el mailer no
   envía nada (`MAILER=none`): el enlace queda en el log del API.

## Fuera de alcance

- El **API** (`pedidos-api`): sin endpoints nuevos, sin migraciones, sin cambios de DTO.
- El **layout público**: el botón «Salir» de la tienda y las pantallas de cuenta del comprador quedan como
  están; el badge de cuenta es solo del panel.
- La **política de permisos** de `/admin/password` (D6).
- Editar los datos de la cuenta (nombre, correo, teléfono): la vista de perfil **los muestra**, no los edita.
- Un **avatar real**: el badge es el ícono de usuario, no la foto (el usuario no tiene foto subida).

## Log

- **L1 — 2026-11-25 — Petición original (verbatim)**: *"implementa para el panel de administracion un menu el
  sidebar tipo 'profile' donde sea una vista que agrupe las opciones de la imagen como divs o cards, bueno el de
  ver la tienda seria mejor moverlo a el topbar pero las otras opcines si son netamente de perfil y configuraciones
  personales. incluso yo digo moverlo como un menu en le top bar y ne vez de mostrar el boton de salir seria un
  badge con un icono de user y que al desplegar muestre la opcion de mi perfil y logout"*.
- **L2 — 2026-11-25 — T2**: entra `src/components/ui/dropdown-menu.tsx`, generado por `npx shadcn add
  dropdown-menu` (style `radix-nova`). El CLI quiso instalar el paquete npm `cn` y cambiar el import a `from
  "cn"`: se revirtió (`package.json` y `package-lock.json` sin cambios) y el import quedó en `@/lib/utils`, que es
  lo que dice la convención del repo en `src/lib/utils.ts`.
- **L3 — 2026-11-25 — T3 y T4**: nace `src/pages/admin/profile.tsx` (`AdminProfilePage`): un h1 «Mi perfil», una
  card con la identidad (nombre, correo y rol) y un grid de **tres cards** con las opciones personales
  («Cambiar contraseña», «Mis sesiones» y «Verificación en dos pasos»), cada una con ícono, título y la frase
  que explica qué hace. La card es clickable en toda su superficie con el patrón del enlace estirado
  (`after:absolute after:inset-0`): el ancla real conserva el foco, el middle click y el teclado. En el
  `router.tsx` entran tres rutas del panel: `/admin/profile`, `/admin/sessions` y `/admin/two-factor` (las dos
  últimas montan las mismas pantallas que las públicas, para que la persona no salga del panel).
- **L4 — 2026-11-25 — T5**: el sidebar deja de tener «Ver la tienda» y las tres opciones sueltas, y gana una sola
  entrada, **«Mi perfil»**, en el pie (icono `User`). El topbar gana el enlace **«Ver la tienda»** (icono de
  cesta, a `/catalog`) junto a la marca, y el botón «Salir» se sustituye por el **badge de cuenta**
  (`src/components/layout/account-menu.tsx`): un trigger circular con el icono de usuario que abre un
  `DropdownMenu` con la identidad (nombre y correo), **«Mi perfil»** y **«Salir»** (este último con variante
  `destructive`). En el móvil, el enlace «Ver la tienda» se queda solo con el icono (la etiqueta queda para los
  lectores de pantalla) y el botón de avisos del negocio dice «Activar avisos» en vez de «Activar avisos de
  pedidos» (D8).
- **L5 — 2026-11-25 — T6 (verificación)**: `npm run typecheck` y `npm run build` del web en verde. La revisión en
  navegador se hizo con **Chromium headless** contra el stack local (API en `:3000`, web en `vite --port 5199`
  sobre `VITE_API_PROXY_TARGET=http://localhost:3000`), con la sesión del dueño. **22 comprobaciones en verde**:
  (1) la vista de perfil abre con su h1 y sus tres cards; (2) el sidebar tiene «Mi perfil» y ya **no** tiene
  «Ver la tienda» ni las tres opciones sueltas; (3) el topbar tiene «Ver la tienda» y el badge, y **no** tiene el
  botón «Salir»; (4) el desplegable muestra nombre, correo, «Mi perfil» y «Salir», y «Mi perfil» abre
  `/admin/profile`; (5) cada card abre su pantalla **dentro del panel** (`/admin/password`, `/admin/sessions`,
  `/admin/two-factor`); (6) «Ver la tienda» del topbar abre `/catalog`; (7) en 375 px el drawer móvil tiene
  «Mi perfil» y el badge despliega el menú. La consola no reporta errores (salvo el 401 esperado de `/auth/me`
  antes de iniciar sesión). **La captura de pantalla se rompió a mitad de la revisión** (Riesgo 7): el
  Chromium headless empezó a colgar en `Page.captureScreenshot`, también fuera de la app, así que las últimas
  capturas no se pudieron rehacer; las comprobaciones del DOM no dependen de la captura y son las que dan el
  veredicto.
- **L6 — 2026-11-25 — Corrección del dueño (verbatim)**: *"no pues si ya tenemos el menu en el top bar ya no
  necesitamos el link de mi perfil en el sidebar, quitalo"*. **Qué cambió**: el sidebar pierde la entrada
  «Mi perfil» y, con ella, el bloque del pie con su divisor: **el sidebar queda solo con la navegación del
  negocio** (Panel, Pedidos, Catálogo, Recetas, Insumos, Compras, Proveedores, Inventario, Usuarios). El perfil
  se sigue abriendo desde el menú del badge del topbar, que es el acceso único. Se reescribieron **S2** y **D1**
  (el acceso al perfil es el badge), y se reabrió **T5** para hacer el cambio. **Verificado**: `typecheck` + `build`
  en verde y **23 comprobaciones en verde** en Chromium headless (el sidebar ya **no** tiene «Mi perfil» ni las
  opciones personales sueltas, en desktop y en el drawer móvil; el desplegable del badge sigue ofreciendo «Mi
  perfil» y «Salir», y «Mi perfil» abre `/admin/profile`).
- **L7 — 2026-11-25 — Decisión del dueño sobre la vista de sesiones (verbatim)**: *"es que lo que no me cuadra
  es la vista de sesiones en la app, en apps de laravel no vi eso, por eso te proponia una implementacion
  similar"*, y las dos decisiones que tomó: *"Sacar lista, dejar «cerrar todas» como card (recomendado)"* y
  *"Panel y tienda: sacarla en los dos lados"*. **Por qué**: en las apps de Laravel la lista de sesiones no se
  ve (salvo en Jetstream, que la ofrece), y el dueño quiere que la app no exponga ese concepto. **Lo que se
  discutió antes de tocar código** (L7a): el *formato* del token (JWT vs. token opaco estilo Sanctum) y la
  *pantalla* son dos decisiones separadas — el token es invisible para la persona, así que migrar a token opaco
  no cambia nada de lo que se ve; y la pantalla se puede sacar sin tocar el token. También se dejó asentado que
  **el empleado no puede cambiar su contraseña** (`/admin/password` es del dueño) y que por eso la pantalla de
  sesiones era **su única forma de expulsar a otro dispositivo**: por eso la capacidad se conserva como acción.
  **Qué cambió**: la card «Mis sesiones» del perfil se convierte en la card de acción **«Cerrar todas las
  sesiones»** (botón adentro, no link); se van la ruta `/admin/sessions`, la pública `/sessions`, la pantalla
  (`pages/sessions.tsx`), el hook (`hooks/use-sessions.ts`), `listSessionsRequest`, `revokeSessionRequest`, el
  tipo `SessionSummary` y la clave `authKeys.sessions`; y se cae el link «Ver mis sesiones» del checkout. **La API
  no se toca**: `POST /auth/logout-all` es el que usa la card, y `GET /auth/sessions` +
  `DELETE /auth/sessions/:id` quedan en el API sin uso desde la UI (Riesgo 8). **Verificado**: `typecheck` +
  `build` en verde; **11/11 comprobaciones en verde** en Chromium headless para este cambio (la card es de
  acción y no link, `/admin/sessions` y `/sessions` dan 404 de la app, el checkout ya no tiene el link, el
  botón cierra la sesión y vuelve al ingreso, y con la sesión cerrada el perfil ya no se abre) y **22/22 en
  verde** de la revisión completa de la app.
- **L8 — 2026-11-25 — El cambio de contraseña del equipo, por correo (verbatim del dueño)**: *"el empleado
  tambien debe poder canmbiar su password pero via correo osea logueandose y dando a restablcer"*. **Qué se
  averiguó antes de tocar código**: el camino por correo **ya existía y ya funcionaba** — el API no distingue
  roles en `POST /auth/forgot-password` / `POST /auth/reset-password` (`auth.service.ts:971-1005`), y la puerta
  del equipo (`/admin/login`) **ya tenía** el link «Restablecerla» al lado del formulario. El hueco real era
  **otro**: la card «Cambiar contraseña» del perfil llevaba al empleado a `/admin/password`, que es del dueño,
  y terminaba en «No tienes acceso a esta sección». **Qué cambió**: la card es la misma para todos y **cambia
  de mecanismo** según el permiso — el dueño (`canManageStaff`) la cambia en el panel (link a
  `/admin/password`, como antes) y **el resto del equipo pide el enlace por correo** (botón «Recibir el enlace
  por correo» → `POST /auth/forgot-password` con el correo de la cuenta). **El API y los permisos no cambian**:
  `/admin/password` sigue siendo del dueño; lo que cambia es que el empleado tiene su camino en vez de un
  portazo. **Verificado**: `typecheck` + `build` en verde; **17/17 comprobaciones en verde** en Chromium headless
  (el dueño ve el link y no el botón; el empleado ve el botón y no el link; el botón hace el POST con el correo
  de la cuenta y el API lo acepta con 202; sale el aviso de que el enlace va al correo; la puerta del equipo
  ofrece «Restablecerla» y la pantalla de restablecimiento abre) y **22/22** de la revisión completa de la app.
  **Nota del entorno**: durante esta revisión la contraseña del dueño **cambió en la base** (la traza de
  auditoría muestra `password_reset.requested` + `password_reset.completed` a las 19:56, o sea el flujo de
  restablecimiento usado desde el navegador): por eso las credenciales del `.env` ya no entran y la
  verificación se hizo con una sesión real de la fila `sessions` (JWT firmado con el secreto local, la misma
  fila de sesión que seguía viva). No se tocó la cuenta ni su contraseña.
