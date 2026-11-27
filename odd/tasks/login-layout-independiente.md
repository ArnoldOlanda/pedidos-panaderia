# Feature: login-layout-independiente

> **Objetivo**: que la **entrada** de la app (login de comprador, login del equipo, registro, recuperación y verificación de correo) **no use el header ni el footer de la tienda**: vive en un **layout propio**, independiente del resto de la app.
> **Rama**: `feat/login-layout-independiente`, apilada sobre `feat/perfil-admin` (HEAD actual `7380b32`).
> **Estado**: **CERRADA** el 2026-11-27 (typecheck + build + comprobación de rutas + revisión en navegador en verde, y verificación independiente con sus hallazgos corregidos).
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las entregas anteriores).
> **Runner**: el web **no tiene runner de tests**; el gate es `npm run typecheck` + `npm run build` + revisión en navegador (Chromium headless contra el stack local).

## Por qué

Hoy `/login` y `/admin/login` cuelgan de `PublicLayout`: el header con el catálogo, el carrito, el botón
«Ingresar» y el footer con el aviso de notificaciones push y el enlace «Panel del negocio». La pantalla de
ingreso es la **puerta** de la app: en ese momento la persona todavía no es parte de la tienda, y el chrome de
la tienda le dice cosas que no le sirven («Ver el catálogo», «Carrito», «Pedidos Panadería · MVP»). Además el
propio `PublicLayout` tiene una rama especial para la puerta del equipo (`isStaffEntry`) que esconde enlaces
según dónde estés: eso es señal de que el layout no es el lugar correcto para la entrada.

El resultado buscado: una pantalla de ingreso con su propia identidad, sin el header ni el footer compartidos,
pero **sin perder** las salidas necesarias (volver a la tienda, entrar al panel del negocio, el aviso de
sesión vencida).

## Specs

- **S1 — El encargo**: *"el layout de login no deberia tener header ni footer que comparte del resto de la app,
  deberia ser uno independiente, define un plan para cambiarlo"*.
- **S2 — Layout de entrada propio**: las pantallas de entrada cuelgan de un layout **nuevo y propio**
  (`AuthLayout`), que **no** es `PublicLayout` ni `AdminLayout`. No reutiliza su header ni su footer: define
  su propio chrome mínimo.
- **S3 — Sin header de la tienda**: la pantalla de entrada **no** muestra el header de la tienda: nada de
  «Ver el catálogo», nada de «Mis pedidos», nada del contador del carrito, ni el botón «Ingresar»/«Salir» del
  header público.
- **S4 — Sin footer de la tienda**: la pantalla de entrada **no** muestra el footer de la tienda: nada del
  aviso de notificaciones push, ni el interruptor de push, ni el crédito de las fotografías, ni el bloque de
  navegación móvil.
- **S5 — Chrome propio mínimo**: el layout de entrada tiene **su propio** chrome: un **wordmark**
  («Pedidos Panadería») que lleva a `/`, la tarjeta centrada en el ancho de lectura, y una **línea de pie
  propia** con el nombre del negocio y el enlace **«Panel del negocio»** en la puerta del comprador (para que la
  puerta del equipo siga siendo alcanzable). En la puerta del equipo la línea de pie lleva sólo el nombre: el
  enlace de vuelta a la tienda ya está en la card del formulario y no se repite.
- **S6 — Se conserva la piel visual**: el layout de entrada mantiene `data-view="public"`, así que la pantalla
  conserva los tokens de la tienda (papel cálido, radio casi recto) y las clases `motion-*` (card, botón,
  enlace). **No** es un cambio de piel: es un cambio de chrome.
- **S7 — La familia de entradas se va junta**: las pantallas de entrada — `/login`, `/admin/login`,
  `/register`, `/forgot-password`, `/reset-password` y `/verify-email` — usan **todas** el layout nuevo. El
  login enlaza a registro y a recuperación: si solo se fuera el login, el flujo saltaría entre dos skins.
- **S8 — Lo protegido no se mueve**: `/two-factor` (comprador, ruta protegida) sigue en el layout de la tienda y
  `/admin/two-factor` sigue en el panel. No son entradas: son pantallas de cuenta de una sesión ya abierta.
- **S9 — La sesión vencida sigue funcionando**: un 401 con sesión viva sigue mandando a `/login` con el aviso
  «Esta sesión ya no está activa. Ingresa de nuevo». El `expired` **no** queda prendido: la pantalla de
  entrada lo reconoce para que la siguiente página pública no redireccione con un mensaje viejo.
  *(Ajustado en la implementación: el aviso llega cuando el 401 ocurre en una página pública; cuando ocurre en
  una ruta protegida, el aviso se pierde — igual que antes del cambio. Es deuda preexistente, ver L5.)*
- **S10 — La tienda no se toca**: las demás páginas públicas (`/`, `/catalog`, `/cart`, `/checkout`,
  `/orders`, `/not-found`) siguen con el header y el footer de la tienda, idénticos a hoy.
- **S11 — `PublicLayout` sin ramas muertas**: al salir `/admin/login` de `PublicLayout`, la rama `isStaffEntry`
  queda muerta y se elimina, con sus dos consecuencias (el enlace «Crear una cuenta» del header y el bloque de
  navegación de cuenta del pie).
- **S12 — Sin cambios de API**: todo es frontend: rutas, layouts y CSS. El backend no se toca.
- **S13 — Reglas del repo**: copy de UI en **español neutral (sin voseo)**; código e identificadores en inglés;
  **Conventional Commits** sin atribución de IA; **sin merge, sin push, sin deploy**; ≤400 líneas por commit.
- **S14 — Verificación**: el web no tiene runner de tests, así que el gate es `npm run typecheck` +
  `npm run build` en `pedidos-web`, más la **revisión en navegador** (Chromium headless) de: las seis
  pantallas de entrada en desktop (1280×900) y mobile (375×800), la **regresión diferencial** de las páginas
  públicas (mismo header y footer que antes), y el **redireccionamiento por sesión vencida**.
- **S15 — Comprobación determinista de las rutas** (agregada por la verificación independiente, L8): el web no tiene
  runner de tests, así que el cambio de la tabla de rutas —el contrato de esta feature— queda protegido por un
  script Node plano (`pedidos-web/scripts/check-entry-routes.mjs`, `npm run test:routes`) que lee el árbol real de
  `src/router.tsx`, resuelve cada dirección con `matchRoutes` y **falla con exit 1** si alguna aterriza en el layout
  que no le corresponde. **Rojo en la base** (`7380b32`: las seis entradas respondían con `PublicLayout`) y **verde en
  HEAD** (15/15). Sin dependencias nuevas: transpila con `typescript`, que ya era devDependency del web.

## Decisiones

| # | Decisión | Valor |
|---|----------|-------|
| D1 | Alcance | Toda la **familia de entradas** (S7), no solo el login. Razón: el login enlaza a registro y recuperación, y un flujo que salta entre dos skins se siente roto |
| D2 | Componente | `pedidos-web/src/components/layout/auth-layout.tsx`, con `Outlet` como `PublicLayout`/`AdminLayout` |
| D3 | Chrome | Wordmark a `/` + tarjeta centrada + línea de pie propia con «Panel del negocio». El link al panel **se conserva**: sin el footer compartido sería la única vía al equipo y quedaría en el aire |
| D4 | Piel | Se reutiliza `data-view="public"` (S6). Una piel nueva (`data-view="auth"`) obligaría a duplicar la paleta y las reglas `motion-*`; el encargo habla de chrome, no de piel |
| D5 | `Toaster` | El layout de entrada monta **su propio** `<Toaster/>`: el de la tienda vive dentro de `PublicLayout` y esas rutas ya no pasan por ahí |
| D6 | `expired` | El layout de entrada hace lo mismo que la tienda y el panel: reconoce la expiración, **redirige a `/login` con el aviso** en el estado de navegación y apaga el flag (S9, corregido en L8) |
| D7 | `isStaffEntry` | Se elimina de `PublicLayout` (S11): con `/admin/login` fuera del layout, la rama es código muerto |
| D8 | Rutas | Grupo de layout **sin path** (`{ element: <AuthLayout/>, children: [...] }`) con paths absolutos en los hijos: evita el sombreado entre el grupo `'/'` público y las rutas de entrada |
| D9 | Push y carrito | Se pierden de las pantallas de entrada: el push necesita sesión y el carrito no aplica a un visitante que todavía no entró. Deuda declarada, no defecto |
| D10 | `two-factor` | Fuera de alcance (S8) |
| D11 | Rama | `feat/login-layout-independiente` apilada sobre `feat/perfil-admin`, siguiendo la cadena de ramas del repo |
| D12 | Puerta del equipo | El layout la reconoce por el **id de la ruta** (`id: 'staff-entry'` en el router, leído con `useMatches`), no comparando el pathname: así una barra final no rompe la puerta (L8) |
| D13 | Aviso de sesión vencida | El texto vive **una sola vez**, en `SESSION_EXPIRED_MESSAGE` (`src/lib/auth.ts`), y lo usan los tres layouts |

## Tasks

| ID | Specs | Qué | Ruta | Commit |
|---|---|---|---|---|
| **T1** | S1-S14 | Tracker de la feature + rama `feat/login-layout-independiente` + espejo en Engram | inline | `410c067` |
| **T2** | S2, S5, S6, D2, D4, D5 | `AuthLayout`: chrome mínimo (wordmark, `Outlet` centrado, línea de pie propia con «Panel del negocio»), `data-view="public"`, `Toaster` propio y guard de `expired` | inline | `92b0078` |
| **T3** | S7, D8 | Rutas: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` y `/admin/login` pasan al layout de entrada; salen del grupo público | inline | `92b0078` |
| **T4** | S11, D7 | `PublicLayout`: fuera la rama `isStaffEntry` y sus dos consecuencias | inline | `92b0078` |
| **T5** | S5 | Puertas: «Panel del negocio» en la línea de pie de la entrada del comprador; «Volver a la tienda» en la card del equipo | inline | `92b0078` |
| **T6** | S14 | Verificación: `typecheck` + `build` del web; revisión en navegador de las seis pantallas de entrada (desktop y mobile), regresión diferencial de las páginas públicas y redireccionamiento por sesión vencida | inline | `92b0078` |
| **T7** | S12, S14 | Verificación independiente del diff (riesgo 3: se toca `PublicLayout`, que sirve a todas las páginas públicas) | subagente `gentle-ai-verify` | `d6b7f88` |
| **T8** | S1-S14 | Cierre: tracker actualizado y espejo en Engram | inline | — |
| **T9** | S15, D12, D13 | Correcciones de la verificación independiente: el aviso de sesión vencida también en la propia entrada, la puerta del equipo por id de ruta, los landmarks del layout y la comprobación determinista de las rutas | subagente `gentle-ai-worker` + inline | `d6b7f88` + `021c279` |

### Orden y rebanadas

El orden lo marca la dependencia entre el componente y las rutas: el layout tiene que existir antes de que
las rutas lo usen, y las rutas tienen que estar movidas antes de poder limpiar `PublicLayout`.

1. **T2** (layout nuevo) → **T3** (rutas) → **T4** (limpieza) → **T5** (puertas) → **T6** (verificación) →
   **T7** (verificación independiente) → **T9** (correcciones que pidió la verificación) → **T8** (cierre).

T2+T3+T4+T5 van en un commit de work unit (el diff está por debajo de las 400 líneas); T6 y T8 no tocan
código. T7 va aparte porque la revisión mira el diff del work unit.

### Verificación en detalle (T6)

1. `npm run typecheck` y `npm run build` en `pedidos-web` en verde.
2. Chromium headless contra el stack local (API en `:3000`, web con `vite --port 5199` sobre
   `VITE_API_PROXY_TARGET=http://localhost:3000`):   - `/login`: sin header de tienda (no «Ver el catálogo», no «Carrito», no «Ingresar»), sin footer de tienda
     (no aviso de push, no crédito de fotos), con wordmark, línea de pie propia y «Panel del negocio».
   - `/admin/login`: misma chrome independiente; la copia dice «Acceso del equipo» y el enlace de vuelta a la tienda está.
   - `/register`, `/forgot-password`, `/reset-password`, `/verify-email` (sin token): mismo layout, sin chrome
     de tienda; los enlaces entre pantallas (registro ↔ login ↔ recuperación) siguen funcionando.
   - El color del fondo, el radio y el hover de los botones se ven **igual que antes**: es la misma piel
     (`data-view="public"`).
3. **Regresión diferencial** de las páginas públicas: `/`, `/catalog`, `/cart` muestran el mismo header y el
   mismo footer que antes del cambio (mismos enlaces, mismo contador de carrito, mismo «Panel del negocio» del
   pie, mismo aviso de push).
4. **Sesión vencida**: con una sesión viva y un 401, la persona aterriza en `/login` con el aviso
   «Esta sesión ya no está activa. Ingresa de nuevo», y el `expired` queda apagado (la página pública
   siguiente no redirige).

## Riesgos y deuda declarada

1. **Riesgo 3 (contrato compartido)**: se toca `PublicLayout`, que sirve a todas las páginas públicas, y se
   cambian rutas. Un error acá rompe la tienda entera, no solo el login. Mitigación: T4 deja `PublicLayout`
   sin código muerto, T6 hace la regresión diferencial de las páginas públicas, y T7 agrega una verificación
   independiente del diff.
2. **Doble `Toaster`**: si dos layouts quedaran montados a la vez, los toasts se duplicarían. Con el grupo de
   rutas sin path cada pantalla monta un solo layout; queda verificado en T6.
3. **Sombras de rutas**: `/admin/login` convive con el grupo `/admin` del panel. Hoy ya conviven y no hay
   conflicto; con el grupo sin path hay que confirmarlo en T6 (el índice `/` sigue siendo el home y el `*` sigue
   dando el 404 público).
4. **Se pierde el push opt-in en la entrada**: el interruptor de push vive en el footer público. Un visitante
   que nunca entra a la tienda no lo ve. Se acepta (D9): el push no sirve sin sesión.
5. **Se pierde el acceso al panel desde el footer en las pantallas de entrada**: mitigado por D3 (el enlace
   «Panel del negocio» vive en la línea de pie propia del layout de entrada).
6. **Sin runner de tests**: ninguna regresión de este cambio quedaba atrapada por una prueba automática en el
   repo. Es la misma deuda transversal del web que arrastran las features anteriores. **Mitigado en parte desde
   T9**: el contrato de la feature (la tabla de rutas) tiene su comprobación determinista (S15); el resto de la
   UI sigue dependiendo de la revisión en navegador.

## Fuera de alcance

- El **API** (`pedidos-api`): sin endpoints, DTO ni migraciones.
- `two-factor` del comprador y del panel (S8).
- El `AuthBootstrap` y la pantalla de error de infraestructura: no son entradas, son el estado de arranque de
  la app.
- El `not-found`: sigue en el layout de la tienda.
- Una piel visual nueva para la entrada (D4).
- El runner de tests del web (sigue sin haberlo; lo que hay es la comprobación de rutas de S15).
- Merge, push y deploy.

## Log

- **L1 — 2026-11-27 — Petición original (verbatim)**: *"el layout de login no deberia tener header ni footer que
  comparte del resto de la app, deberia ser uno independiente, define un plan para cambiarlo"*.
- **L2 — 2026-11-27 — Confirmación del dueño (verbatim)**: *"1-si movemos toda la familia, 2- que se mantenga la
  paleta de la tienda, 3 - si fuera de alcance"*. Confirma las tres decisiones del plan: **D1** (toda la familia de
  entradas se mueve), **D4** (se mantiene la paleta de la tienda, `data-view="public"`) y **D10/S8**
  (`two-factor` y `/admin/two-factor` quedan fuera de alcance).
- **L4 — 2026-11-27 — Implementación (T2-T5)**: `AuthLayout` (`pedidos-web/src/components/layout/auth-layout.tsx`)
  monta una columna angosta (`max-w-md`) con el wordmark que va a `/`, la tarjeta del formulario en el medio y una
  línea de pie propia con el nombre del negocio y el enlace **«Panel del negocio»** (sólo en la puerta del
  comprador: en la del equipo la salida a la tienda ya está en la card y no se repite). El `Toaster` va dentro del
  layout (el de la tienda vive en `PublicLayout`, que estas rutas ya no montan) y el flag `expired` se reconoce
  sin redirigir. El router mete las seis entradas en un **grupo sin path** con paths absolutos
  (`/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/admin/login`), así el grupo
  público `'/'` y el grupo del panel `/admin` quedan intactos. `PublicLayout` pierde la rama `isStaffEntry` y sus
  dos consecuencias (el enlace «Crear una cuenta» del header y el bloque de navegación de cuenta del pie), que
  con `/admin/login` fuera del layout quedaban muertas.
- **L5 — 2026-11-27 — Deuda preexistente que la verificación destapó (no la introduce este cambio)**: el aviso
  «Esta sesión ya no está activa. Ingresa de nuevo» **llega** a la pantalla de ingreso cuando el 401 ocurre en una
  página pública (verificado). Cuando el 401 ocurre en una **ruta protegida** (`/orders`), el aviso **se pierde**:
  el `<Navigate to="/login">` de `ProtectedRoute` gana la carrera contra el `navigate()` del layout, que es el
  que llevaba el mensaje en el estado de navegación. Se comprobó contra el código base (`7380b32`, servido en
  `:5200`): el comportamiento es **idéntico** antes y después del cambio, así que no es una regresión de esta
  feature. Queda como deuda a corregir aparte.
- **L6 — 2026-11-27 — Verificación en navegador (T6)**: `npm run typecheck` y `npm run build` del web en verde.
  Chromium headless contra el stack local (API en `:3000`, web en `:5199`), con una cuenta de comprador de prueba
  (creada por la verificación y **borrada al final**, con sus sesiones, su log de auditoría y su verificación de
  correo): **7/7 en verde** — (1) el login desde `/login` abre sesión y la persona aterriza en `/catalog` con el
  aviso «Sesión iniciada»; (2) la tienda conserva su header y su footer (catálogo, carrito, fotos, push, «Panel
  del negocio»); (3) con la sesión revocada en el servidor, un 401 manda a `/login` **con** el aviso de sesión
  vencida; (4) la página pública siguiente no redirige (el flag `expired` no queda prendido); (5) el enlace «Panel
  del negocio» sigue en la entrada; (6) la entrada no muestra el chrome de la tienda (ni «Ver el catálogo», ni
  «Carrito», ni el crédito de fotos, ni el aviso de push); (7) la puerta del equipo es independiente y conserva su
  salida a la tienda. Capturas en desktop (1280×900) y mobile (375×800).
- **L7 — 2026-11-27 — Segunda ronda de verificación sobre el código ya commiteado**: el gate se volvió a correr
  sobre el estado final de la rama (hasta `67a6f94`), con **7/7 en verde** otra vez, y la cuenta de prueba de esa
  ronda también quedó borrada. Además, revisado a mano: `/admin`, `/admin/orders` y `/admin/products` sin
  sesión siguen mandando a `/login` (igual que antes) y desde ahí se llega al panel con «Panel del negocio»;
  `/admin/login` muestra «Acceso del equipo» en el layout de entrada; `/no-existe` sigue dando el 404 de la
  tienda; `/verify-email` conserva su `h1` («Confirmar tu correo»); las seis entradas tienen su `h1` real; y el
  `typecheck` con `noUnusedLocals`/`noUnusedParameters` activados confirma que no quedaron imports sin uso.
  Las rutas de la entrada quedaron **todas absolutas** (`/verify-email` también) para que el grupo sin path se
  lea de un solo modo.
- **L3 — 2026-11-27 — Lectura del estado actual (evidencia)**: `src/router.tsx` monta `/login` y las demás
  pantallas de entrada como hijas del grupo `path: '/'` con `element: <PublicLayout />`; `/admin/login` es su
  propio grupo con el mismo `PublicLayout`. `PublicLayout` tiene la rama `isStaffEntry`
  (`location.pathname === '/admin/login'`) que esconde «Crear una cuenta» en el header y el bloque de navegación
  del pie. `src/index.css` define la piel de la tienda y las reglas `motion-*` bajo el selector
  `[data-view='public']`, que el login consume vía `data-view="public"` en la raíz del layout.
- **L8 — 2026-11-27 — Verificación independiente (T7): 1 advisory y 3 nits, y una regresión real**. El subagente
  `gentle-ai-verify` revisó el diff contra la base `7380b32` y verificó en verde las rutas (las seis entradas
  resuelven a `AuthLayout`, la tienda a `PublicLayout`, el panel a `StaffRoute`), el `PublicLayout` sin la rama
  muerta, el `AuthLayout` (sin depender de la sesión, un solo `Toaster`, `data-view="public"` con la misma piel),
  el `h1` real por pantalla, la ausencia de voseo y la **regresión diferencial de las páginas públicas** (DOM
  idéntico al de la base). Encontró:
  - **[ADVISORY] Regresión real**: un 401 originado **en la propia pantalla de entrada** (por ejemplo, confirmar el
    correo con la sesión ya revocada) **no mandaba a `/login` con el aviso**: la persona quedaba en
    `/verify-email`, deslogueada en silencio, con el error crudo del servidor en inglés. En la base esa pantalla
    colgaba de `PublicLayout`, que sí redirigía con el mensaje. **Corregido en `d6b7f88`**: el layout de entrada
    hace lo mismo que la tienda y el panel — reconoce la expiración, **redirige a `/login` con el aviso** en el
    estado de navegación y apaga el flag. Verificado en navegador: 5/5 (incluido el caso de la entrada con la
    sesión revocada) y las 7/7 comprobaciones de la ronda anterior siguen en verde.
  - **[NIT] La puerta del equipo se enlazaba a sí misma con barra final** (`/admin/login/`): la comparación por
    pathname exacto fallaba. **Corregido en `d6b7f88`**: la puerta se reconoce por el **id de la ruta**
    (`id: 'staff-entry'`, leído con `useMatches`), así que ni la barra final ni un cambio de dirección la rompen
    (D12). Verificado con y sin barra final.
  - **[NIT] `path: 'verify-email'` relativo** entre sus cinco hermanos absolutos: **ya corregido** antes de la
    revisión (`67a6f94`).
  - **[NIT] Landmarks**: el wordmark estaba suelto y el enlace del pie sin `nav`. **Corregido en `d6b7f88`**: el
    wordmark va en un `<header>` y el enlace del pie en un `<nav aria-label="Accesos de la entrada">`, como en la
    tienda.
  - El subagente **no** encontró regresiones en las páginas públicas ni en el resto del contrato de rutas,
    accesibilidad o copy.
- **L9 — 2026-11-27 — Comprobación determinista de las rutas (T9, S15)**: como el web no tiene runner de tests, el
  contrato de esta feature —la tabla de rutas— quedó protegido por `pedidos-web/scripts/check-entry-routes.mjs`
  (`npm --prefix pedidos-web run test:routes`): lee el árbol real de `src/router.tsx`, transpila con `typescript`
  (devDependency que ya había), stubbea los imports y resuelve 15 direcciones con `matchRoutes`. **Rojo en la
  base** (`7380b32`: exit 1, las seis entradas respondían con `PublicLayout`) y **verde en HEAD** (exit 0, 15/15).
  Sin dependencias nuevas y sin tocar `package-lock.json`. La escribió un subagente.writer sobre la superficie
  `pedidos-web/scripts/**` + `pedidos-web/package.json`; el padre la revisó, le borró una constante sin uso y
  volvió a correr el gate.
