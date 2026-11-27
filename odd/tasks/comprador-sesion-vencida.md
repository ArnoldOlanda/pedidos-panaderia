# Feature: comprador-sesion-vencida

> **Objetivo**: que el **comprador** que se queda deslogueado vuelva a la **web pública** (la tienda), no a la pantalla del login.
> **Rama**: `feat/sesion-vencida-comprador`, apilada sobre `feat/login-layout-independiente` (`8b197cb`).
> **Estado**: **EN CURSO** (implementado y verificado; falta la verificación independiente y el cierre).
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las entregas anteriores).
> **Runner**: el web no tiene runner de tests; el gate es `npm run typecheck` + `npm run build` + `npm run test:routes` + revisión en navegador (Chromium headless contra el stack local).

## Por qué

Hoy, cuando la sesión de un comprador se cae, la app lo manda a `/login`. Pero el comprador **no está en la
puerta de la tienda**: está en la tienda, mirando el catálogo o armando un pedido. La pantalla del login le
dice «Ingresa de nuevo» y lo saca de la tienda, cuando la tienda **sigue abierta** sin sesión: puede mirar,
comparar y volver a entrar cuando quiera pedir.

Al mismo tiempo, la puerta del login hoy guarda dos papeles que no le corresponden: la del **equipo** (que
necesita volver a entrar sí o sí) y la del **comprador** (que puede seguir en la web pública). La corrección
separa los dos: **el comprador vuelve a la tienda; el equipo vuelve a la puerta**.

## Specs

- **S1 — El encargo**: *"hagamos una correcionm as: cuando el usuario comprador se deesloguee, lo debe mandar a
  la web publica, no al login, vamos con ello"*.
- **S2 — El comprador deslogueado va a la web pública**: cuando la sesión de un comprador se pierde, la persona
  aterriza en la **web pública** (el catálogo), no en la pantalla del login.
- **S3 — La tienda le dice una vez qué pasó**: la tienda avisa con «Tu sesión se cerró. Podés seguir mirando la
  tienda; para hacer pedidos, entra de nuevo.» y **sigue abierta**: el comprador puede seguir mirando el
  catálogo y entrar de nuevo cuando vaya a pedir.
- **S4 — Las dos formas de quedarse deslogueado**: aplica tanto a la sesión **que se cae sola** como al **«Salir»**
  explícito del comprador. En el logout explícito el aviso es el propio del botón («Cerraste sesión»), no un
  segundo aviso.
- **S5 — También desde una página protegida**: si la sesión se cae en una ruta protegida (por ejemplo `/orders`),
  el comprador vuelve a la web pública en lugar de encontrar la puerta del login.
- **S6 — El equipo no cambia**: cuando la sesión del equipo del negocio se pierde, la persona sigue yendo a la
  puerta (`/login`) con el aviso «Esta sesión ya no está activa. Ingresa de nuevo». El panel no sirve sin sesión.
- **S7 — El visitante que nunca tuvo sesión sigue yendo a la puerta**: sin el aviso de sesión vencida (nunca
  hubo una sesión que vencer).
- **S8 — El rol de la sesión que se cerró se guarda**: al expirar, el contexto se borra, así que el store guarda
  aparte el **rol** de la sesión que terminó (`expiredRole`). Ese rol es el que decide el destino.
- **S9 — Una sola función decide el destino**: `sessionEndedDestination(role, reason)` en `src/lib/auth.ts` decide
  la dirección y el estado de navegación. La usan **los tres layouts** (`PublicLayout`, `AdminLayout`,
  `AuthLayout`), `ProtectedRoute` y `StaffRoute`: no hay dos lugares que puedan decidir distinto.
- **S10 — Sin cambios de API**: es todo frontend. No hay endpoints, DTO ni migraciones.
- **S11 — Reglas del repo**: copy de UI en **español neutral (sin voseo)**; código e identificadores en inglés;
  **Conventional Commits** sin atribución de IA; **sin merge, sin push, sin deploy**.
- **S12 — Verificación**: `npm run typecheck` + `npm run build` + `npm run test:routes` en `pedidos-web`, más
  **Chromium headless** (API en `:3000`, web en `:5199`) con: (1) la sesión vencida del comprador en una página
  pública → web pública con el aviso; (2) la sesión vencida del comprador en una ruta protegida → web pública con
  el aviso; (3) el logout explícito del comprador → web pública con «Cerraste sesión»; (4) el visitante sin
  sesión → la puerta, sin aviso; (5) la **rama del equipo** → la puerta con el aviso (verificada interceptando
  `/auth/me` por CDP, porque en el entorno local no hay credenciales de staff); más la suite anterior de la
  feature del layout de entrada, que debe seguir en verde.

## Decisiones

| # | Decisión | Valor |
|---|----------|-------|
| D1 | Qué es «la web pública» | El **catálogo** (`/catalog`): es la página de la tienda y la que el comprador estaba mirando. La home es el cartel de entrada y el catálogo es el local |
| D2 | Cómo se avisa | Un **toast** (una vez), no un banner: es un dato transitorio. El aviso viaja en el estado de navegación y la tienda lo **limpia** al mostrarlo, para que una recarga no lo repita |
| D3 | El logout explícito | El comprador también aterriza en la tienda, y conserva su propio toast («Cerraste sesión»): una sola regla («el comprador deslogueado vuelve a la tienda») y un solo aviso |
| D4 | El equipo | Su destino **no cambia**: la puerta con el aviso. El panel no sirve sin sesión y el equipo tiene que volver a entrar |
| D5 | `expiredRole` | Sobrevive al `acknowledgeExpiry` (durable) para que `ProtectedRoute` no pierda el destino en la carrera entre el `<Navigate>` y el efecto del layout. Se limpia al abrir una sesión nueva y al cerrar sesión a propósito |
| D6 | La regla rota | Tras recargar la página, el rol de la sesión perdida se pierde (el store es de memoria): el comprador que entre a `/orders` sin sesión va a la puerta. Es el caso de S7 y está bien |
| D7 | API | Sin cambios |

## Tasks

| ID | Specs | Qué | Ruta | Commit |
|---|---|---|---|---|
| **T1** | S1-S12 | Tracker de la feature + rama `feat/sesion-vencida-comprador` | inline | — |
| **T2** | S8, S9 | `sessionEndedDestination` en `src/lib/auth.ts` + `expiredRole` en el store de autenticación | inline | — |
| **T3** | S2, S3, S4, S6 | Los tres layouts, `ProtectedRoute`, `StaffRoute` y el logout explícito usan la regla | inline | — |
| **T4** | S12 | Verificación: `typecheck` + `build` + `test:routes` + Chromium headless (comprador, protegido, logout explícito, anónimo y equipo) | inline | — |
| **T5** | S10, S12 | Verificación independiente del diff (riesgo 3: se tocan el store, las rutas protegidas y los tres layouts) | subagente `gentle-ai-verify` | — |
| **T6** | S1-S12 | Cierre: tracker actualizado y espejo en Engram | inline | — |

### Orden y rebanadas

1. **T2** (la regla y el store) → **T3** (los que la usan) → **T4** (verificación) → **T5** (verificación
   independiente) → **T6** (cierre).

T2+T3 van en un commit de work unit (el diff está por debajo de las 400 líneas); T4 y T6 no tocan código.

## Riesgos y deuda declarada

1. **Riesgo 3 (contrato compartido)**: se tocan el store de autenticación, `ProtectedRoute`, `StaffRoute` y los
   tres layouts, que sirven a toda la app. Una decisión mal tomada manda a las personas a la pantalla
   equivocada. Mitigación: la regla está en **una sola función** (S9) y T5 revisa el diff.
2. **Riesgo 6 (sin runner de tests)**: la comprobación determinista que existe (`test:routes`) **no cubre** este
   cambio (no cambia rutas). El comportamiento de la UI queda en la revisión en navegador.
3. **La rama del equipo no se puede probar de punta a punta** en este entorno: no hay credenciales de staff.
   Se verificó interceptando `/auth/me` por CDP para simular el rol `OWNER` (L4).
4. **`expiredRole` vive en memoria**: tras una recarga se pierde (D6). Aceptado.
5. **El aviso es un toast**: si la persona navega justo en el momento en que se muestra, puede no verlo. El aviso
   es informativo —la tienda sigue abierta— y no anuncia una acción que la persona deba hacer sí o sí.

## Fuera de alcance

- El **API** (`pedidos-api`): sin endpoints, DTO ni migraciones.
- El destino del **equipo**: no cambia (D4).
- Un **banner** en lugar de un toast (D2).
- Recordar la **dirección del comprador** en la barra de direcciones (la tienda siempre queda a un clic).
- El runner de tests del web.
- Merge, push y deploy.

## Log

- **L1 — 2026-11-27 — Petición original (verbatim)**: *"hagamos una correcionm as: cuando el usuario comprador se
  deesloguee, lo debe mandar a la web publica, no al login, vamos con ello"*.
- **L2 — 2026-11-27 — Implementación (T2-T3)**: el store guarda `expiredRole` (el rol de la sesión que terminó,
  que se borra junto con el contexto) y `sessionEndedDestination(role, reason)` decide el destino en un solo
  lugar: el comprador → `/catalog` (con el estado `sessionClosed` si la sesión se cayó sola), el equipo →
  `/login` con el aviso, y el que nunca tuvo sesión → `/login` sin aviso. La usan `PublicLayout`,
  `AdminLayout`, `AuthLayout`, `ProtectedRoute`, `StaffRoute` y el logout explícito (`useLogout` /
  `useLogoutAll`, que leen el rol **antes** de borrar el contexto). La tienda muestra el aviso con un toast y
  limpia el estado de navegación, para que una recarga no lo repita.
- **L3 — 2026-11-27 — Verificación en navegador (T4)**: `typecheck`, `build` y `test:routes` en verde.
  Chromium headless contra el stack local (API en `:3000`, web en `:5199`), con una cuenta de comprador de
  prueba (creada por la verificación y **borrada al final**, con sus sesiones, su log de auditoría y su
  verificación de correo): **5/5** de esta feature —(1) la sesión vencida en una página pública → `/catalog`
  con el aviso; (2) la sesión vencida en `/orders` → `/catalog` con el aviso; (3) el «Salir» explícito →
  `/catalog` con «Cerraste sesión»; (4) el visitante sin sesión → `/login` sin aviso de sesión vencida;
  (5) el equipo (rol `OWNER` simulado interceptando `/auth/me`) → `/login` con el aviso de sesión vencida y
  **sin** el aviso de la tienda— y **7/7** de la suite de la feature del layout de entrada, con el caso de la
  sesión vencida actualizado a la regla nueva.
  Además, comprobado que el aviso **no se repite tras recargar** la página: el estado de navegación queda
  limpio (`{"usr":null,...}`) y el aviso no vuelve a aparecer.
- **L4 — 2026-11-27 — Copy de la tienda en español neutral**: el aviso decía «Podés seguir mirando la tienda»,
  que es voseo; la regla del repo es español neutral, así que quedó «Puedes seguir mirando la tienda».
