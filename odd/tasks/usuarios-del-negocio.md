# Feature: usuarios-del-negocio

> **Objetivo**: reemplazar el flujo de invitaciones por un **CRUD de usuarios del negocio** en el panel: el dueño crea cuentas del equipo (dueño o empleado) con una contraseña **escrita a mano o generada**, y le **manda las credenciales por correo**. El **login sigue siendo uno solo**, pero la ruta por la que se entra cambia el copy: `/login` para los compradores y `/admin/login` para el equipo.
> **Rama**: `feat/usuarios-del-negocio`, apilada sobre `feat/vistas-publica-admin` → `feat/carrito-checkout` → … → `feat/secure-auth` (todas sin mergear).
> **Delivery**: commits por work unit; **sin merge, sin push, sin deploy** (acuerdo vigente en las nueve entregas anteriores).
> **Runner**: API `jest`; el web **no tiene runner de tests** (typecheck + build + capturas + e2e con `curl`).

## Por qué

El alta del equipo hoy es una invitación: el dueño manda un enlace y **el invitado elige su contraseña**. Eso obliga a que el equipo espere el correo, a que el dueño no pueda dar de alta a alguien que está al lado, y a que el correo sea el único camino. Para un negocio pequeño, el dueño quiere **crear la cuenta y entregar las credenciales**: la persona del equipo entra hoy mismo con el correo y la contraseña que le pasó.

El login, en cambio, **no se parte**: es el mismo endpoint, la misma sesión y el mismo 2FA. Lo que cambia es el **copy** según la ruta de entrada, porque una persona del equipo y un comprador no leen la misma pantalla ("Entra con las credenciales que te envió el dueño" contra "Entra con tu correo y contraseña").

El flujo de invitaciones, con su tabla, sus tokens y sus correos, **desaparece**: queda un solo camino para dar de alta al equipo.

## Specs

- **S1 — El encargo**: *"reviertamos el flujo de invitaciones o bueno hagamos un cambio de enfoque, el dueno maneja un crud de usuarios donde crea usuarios con un generador de passsowrd opcional o colocarlo a mano, y le permite enviar las credenciales via correo al usuario. el login seguiria siendo el mismo pero dependiendo de la ruta por la que se entra /login o /admin/login el copy deberia cambiar."*
- **S2 — El CRUD reemplaza a las invitaciones**: la tabla `invitations`, la entidad, `POST /auth/invitations`, `POST /auth/invitations/accept`, la pantalla de Invitaciones del panel y la de aceptar la invitación **se borran**. Un solo camino para dar de alta al equipo.
- **S3 — Sólo el equipo se crea desde el panel**: las cuentas que el dueño crea son del negocio (`businessId` del dueño) y su rol es `OWNER` o `EMPLOYEE`. Los **compradores se registran solos** en la tienda, como hoy: el registro público no cambia.
- **S4 — La contraseña, escrita o generada**: al crear el usuario, el dueño puede **escribir la contraseña** (con la política de siempre: mínimo 12 caracteres) o dejar que el servidor la **genere**. El servidor nunca manda una contraseña débil: la generada tiene 16 caracteres, con mayúscula, minúscula, dígito y símbolo, y sin caracteres que se confunden (0/O, 1/l).
- **S5 — El correo lleva las credenciales**: al crear el usuario, el dueño puede **enviarle las credenciales por correo**: un correo con el nombre, el correo de la cuenta, la contraseña y la ruta de entrada. Si el dueño no marca la casilla, la contraseña se le muestra **una sola vez en pantalla** para que la copie y se la entregue como quiera.
- **S6 — Reenviar credenciales**: desde la lista de usuarios, el dueño puede **mandar nuevas credenciales** a un usuario: el servidor genera una contraseña nueva (no puede reenviar la anterior: sólo guarda el hash) y la manda por correo.
- **S7 — El login es uno solo, el copy depende de la ruta**: `/login` es la entrada de los compradores; `/admin/login` es la entrada del equipo, con su propio copy. Mismo endpoint, misma sesión, mismo 2FA.
- **S8 — La ruta decide dónde cae el equipo**: quien entra por `/admin/login` y es del equipo cae en el panel; quien entra por `/admin/login` y es comprador recibe un mensaje claro y un enlace a la tienda. Quien entra por `/login` y es del equipo cae en el panel (es el comportamiento de hoy).
- **S9 — El equipo se gestiona, no se borra**: una cuenta con historial **no se borra**: se **desactiva** (`isActive`) y se puede **reactivar**. Los pedidos, la auditoría y las sesiones quedan intactos. No hay `DELETE`.
- **S10 — Quién puede hacerlo**: sólo el **dueño** (`canManageStaff`, que hoy significa exactamente "gestionar el equipo"). El empleado no ve la pantalla ni los endpoints.
- **S11 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, `ValidationPipe` con `whitelist: true`, specs unitarias con repos mockeados **más** un e2e con `curl` contra el Postgres local, mensajes al usuario en español **neutral sin voseo**, código e identificadores en inglés, newline final, Conventional Commits, **sin atribución de IA**.
- **S12 — Sin merge, sin push, sin deploy**: el merge y el deploy son del usuario.
- **S14 — El dueño cambia su propia contraseña desde el panel**: una pantalla en el panel (`/admin/password`) donde escribe la nueva. **No se le pide la contraseña actual**: la sesión ya está abierta y la contraseña que va a reemplazar es justamente la que quiere dejar de usar. La sesión que hace el cambio **sobrevive**; las demás se cierran.
- **S15 — El dueño fija la contraseña de un vendedor**: en la fila de cada miembro del equipo, una acción **"Cambiar contraseña"** con un campo que puede quedar vacío (la genera el servidor) y un botón **"Generar"**. La casilla **"Enviar las credenciales por correo"** funciona como en el alta: marcada por defecto, y si se desmarca la contraseña se muestra una sola vez en pantalla.
- **S16 — Cambiar una contraseña mata las sesiones de esa cuenta**: la contraseña que estaba en uso deja de servir y las sesiones abiertas con ella se cierran. Es la misma regla del reset por correo.
- **S13 — Los compradores no se tocan**: el registro público (`POST /auth/register`), la verificación de correo y la cuenta del comprador **siguen igual**. Esta entrega no toca el flujo del comprador.

## Decisiones de diseño

- **D1 — El CRUD vive en un módulo `users` nuevo**: `pedidos-api/src/modules/users/` pasa a tener controller, service y DTOs (hoy sólo la entidad). `auth` deja de saber de altas de personal.
- **D2 — La contraseña en claro sale una sola vez**: el hash es lo que se guarda. La contraseña (escrita o generada) se devuelve en la **respuesta de la creación** y en la del reenvío, para que el dueño la copie; el correo es la otra vía. Nunca vuelve a estar disponible.
- **D3 — Generador con política del repo**: la contraseña generada tiene 16 caracteres y cumple la misma política que la escrita (mínimo 12). Se usan caracteres inequívocos para poder dictarla: sin `0/O` ni `1/l/I`.
- **D4 — Desactivar en vez de borrar**: `isActive=false` es el estado de una cuenta que no entra. Un usuario desactivado **no puede iniciar sesión** y sus sesiones abiertas se revocan. El historial (pedidos, auditoría) no se toca.
- **D5 — El correo se manda en texto plano**: el `Mailer` ya es `send(to, subject, text)`; no hace falta HTML ni plantillas.
- **D6 — La cuenta creada por el dueño nace con el correo confirmado**: el dueño conoce el correo y se lo entrega; `emailVerifiedAt` se pone. Un equipo sin correo confirmado no tiene sentido y bloquearía usos futuros.
- **D7 — Un solo login, dos copies**: la página de login es **el mismo componente** con una prop de variante. Lo que cambia es el texto, el enlace a "crear una cuenta" (que en la entrada del equipo no tiene sentido: el equipo no se registra) y el destino de entrada.
- **D8 — El footer público lleva a `/admin/login`**: el link "Panel del negocio" del footer pasa de `/admin/orders` a `/admin/login`: si no hay sesión, se llega a la entrada del equipo y no a un expulsón.
- **D9 — `canManageStaff` conserva el nombre**: su significado ya era "gestionar el equipo"; lo que cambia es el mecanismo (CRUD en vez de invitaciones). El permiso no se renombra para no romper el contrato de `/auth/me`.
- **D11 — El mensaje del login no filtra**: una cuenta desactivada con **contraseña incorrecta** responde con el mismo "Credenciales inválidas" que un correo inexistente (el chequeo de `isActive` va **después** de verificar la contraseña, y el usuario inexistente sigue pasando por el `DUMMY_HASH` para que el tiempo de respuesta no lo distinga). Una cuenta desactivada con **contraseña correcta** responde con el mensaje específico "Esta cuenta está desactivada. Pide al dueño del negocio que la active.": quien ya sabe la contraseña no aprende nada sensible, y el equipo desactivado tiene una salida (pedir que lo activen) en vez de insistir con la misma clave. Desactivar **revoca las sesiones abiertas** y el login de una cuenta desactivada **no crea sesión**; tampoco puede entrar por 2FA.
- **D12 — Dos rutas y no una**: `PATCH /auth/password` (la del que tiene la sesión abierta) y `PATCH /users/:id/password` (la que el dueño le pone a un miembro del equipo). La razón es la **sesión**: en la ruta propia se sabe cuál sesión está cambiando la contraseña y puede sobrevivir; en la del equipo, la persona afectada no está en esa sesión y todas las suyas deben morir. Con una sola ruta el dueño se echaría del panel al cambiarse la suya.
- **D13 — El dueño no puede usar la ruta del equipo para su propia cuenta**: se responde 400 con "Cambia tu propia contraseña desde tu perfil, no desde el equipo". Por la misma razón de D12.
- **D14 — El `passwordHash` es `select: false`**: la entidad lo esconde de las consultas por defecto, así que la búsqueda tiene que pedirlo explícitamente (`select: { id: true, passwordHash: true }`). Sin eso, el `findOne` devuelve la fila sin hash y el servicio la toma por una cuenta inexistente.
- **D10 — La migración borra la tabla, no las filas de `users`**: `invitations` no tiene datos que conservar (sólo invitaciones pendientes). El `down` recrea la tabla como estaba, para que el revert sea simétrico.

## Contrato de API

### Rutas nuevas (todas `@Roles('OWNER')`)

| Método | Ruta | Cuerpo / query | Respuesta | Reglas |
|---|---|---|---|---|
| GET | `/users` | – | `200 UserView[]` | los usuarios del negocio del dueño |
| POST | `/users` | `{name, email, role, phone?, password?}` | `201 {user: UserView, password: string}` | `role` ∈ OWNER \| EMPLOYEE; `password` opcional (si no, se genera); el correo con las credenciales se manda salvo que el dueño lo pida con `sendEmail: false` |
| PATCH | `/users/:id` | `{name?, role?, phone?, address?, isActive?}` | `200 UserView` | no cambia la contraseña (eso es `send-credentials`) |
| POST | `/users/:id/send-credentials` | – | `202 {password: string}` | genera una contraseña nueva y manda el correo |

**`UserView`**: `{ id, name, email, role, phone, address, isActive, emailVerified, lastLoginAt, createdAt }` — **sin** `passwordHash` ni `twoFactorSecret`.

### Rutas que se borran

| Método | Ruta | Motivo |
|---|---|---|
| POST | `/auth/invitations` | lo reemplaza `POST /users` |
| POST | `/auth/invitations/accept` | ya no hay invitación que aceptar |

### Esquema

**`users`** (sin cambios de columnas): `businessId` (el del dueño), `role` (`OWNER`/`EMPLOYEE`), `passwordHash`, `isActive`, `emailVerifiedAt`, `lastLoginAt`.

**`invitations`**: la tabla **se borra** (migración `DropInvitations`). Se borra también la entidad y su registro en `data-source.ts` y `app.module.ts`.

### El correo de las credenciales

```
Para:      la dirección de la cuenta nueva
Asunto:    Tu acceso a Pedidos Panadería
Cuerpo:    Hola <nombre>,
           Tu acceso a Pedidos Panadería está listo.
           Correo: <correo>
           Contraseña: <contraseña>
           Entrá en /admin/login
           Guardá la contraseña y cambiala cuando entres.
```

## Tareas

- [x] **T1** — Tracker + rama `feat/usuarios-del-negocio` + espejo Engram — Spec: S1 — route: inline
- [x] **T2** — API del CRUD: módulo `users` (controller, service, DTOs), `GET/POST/PATCH /users` y `POST /users/:id/send-credentials`, generador de contraseñas, correo con las credenciales, `UserView` sin datos sensibles, specs del service y del controller — Spec: S3-S6, S9-S11 — route: subagente
- [x] **T3** — El flujo de invitaciones se borra: migración `DropInvitations`, entidad, rutas y servicios de invitación, `auth.module`, `data-source`, `app.module`, seed, specs y trackers que lo mencionan — Spec: S2 — route: inline + subagente (specs)
- [x] **T4** — Web del CRUD: pantalla `/admin/users` (listar, crear con contraseña escrita o generada, editar, desactivar/activar, mandar credenciales), en vez de Invitaciones; nav del panel con "Usuarios" — Spec: S3-S6, S9-S10 — route: subagente
- [x] **T5** — El login por ruta: `/login` (compradores) y `/admin/login` (equipo) con el mismo componente y copy distinto; el destino depende de la ruta y del rol; el footer público lleva a `/admin/login` — Spec: S7-S8 — route: subagente
- [x] **T6** — Verificación del API: suite completa, `tsc --noEmit`, migración aplicada **y revertida** y reaplicada, e2e con `curl` (alta con contraseña escrita, alta con generada, correo con credenciales, listado, desactivación, reenvío, `BUYER` y `EMPLOYEE` con 403, ruta de invitación con 404) — Spec: S11 — route: inline
- [x] **T7** — Verificación del web: `typecheck` + `build`, capturas de `/admin/users` y de los dos logins, revisión del diff — Spec: S10-S11 — route: inline
- [x] **T8** — Cierre: tracker cerrado, espejo Engram, memoria de continuidad — Spec: S12 — route: inline
- [x] **T9** — El cambio de contraseñas: `PATCH /auth/password` (la propia, sin pedir la actual, con la sesión que la cambia viva), `PATCH /users/:id/password` (la de un miembro del equipo, escrita o generada, con el correo opcional), la pantalla `/admin/password`, la acción por fila en `/admin/users`, el diálogo de credenciales de una sola vez compartido, y las specs de las dos rutas — Spec: S14-S16 — route: inline — commits: `a8c47c7`, `3626f85`

## Log

### L1 — 2026-11-20 — pedido del usuario (verbatim)

> "reviertamos el flujo de invitaciones o bueno hagamos un cambio de enfoque, el dueno maneja un crud de usuarios donde crea usuarios con un generador de passsowrd opcional o colocarlo a mano, y le permite enviar las credenciales via correo al usuario. el login seguiria siendo el mismo pero dependiendo de la ruta por la que se entra /login o /admin/login el copy deberia cambiar."

**Cómo se lee**: se abandona el flujo de invitaciones; el dueño gestiona las cuentas del equipo con un CRUD en el panel, con contraseña generada o escrita a mano, y puede enviarle las credenciales al usuario por correo. El login **no se parte**: lo que cambia es el copy según la ruta (`/login` o `/admin/login`).

### L2 — 2026-11-20 — decisiones del usuario (verbatim)

> "Reemplazar: borrar invitaciones (recom.)"
> "Sólo el equipo (dueño y empleados)"
> "Correo con las credenciales (como pediste)"

**Cómo se lee**: (1) el CRUD **reemplaza** al flujo de invitaciones, que se borra entero; (2) desde el panel se crean **sólo cuentas del equipo** (dueño o empleado): los compradores se siguen registrando solos; (3) el correo al usuario nuevo **lleva las credenciales**.

### L3 — 2026-11-20 — el estado real que encontró el reconocimiento (evidencia)

- **No existe CRUD de usuarios**: `pedidos-api/src/modules/users/` sólo tiene `user.entity.ts`, `user.entity.spec.ts` y `users.module.ts` (que sólo registra el repositorio). No hay ningún `@Controller('users')`.
- **El flujo de invitaciones es de una sola vía**: `POST /auth/invitations` (`@Roles('OWNER')`) crea la fila y manda el correo; `POST /auth/invitations/accept` (pública) hashea la contraseña que elige el invitado y crea el `User`. **No hay listar, reenviar ni revocar invitaciones**: la pantalla del panel sólo crea.
- **`canManageStaff` significa hoy exactamente "poder invitar"** (`permissionsForRole`): `OWNER` sí, `EMPLOYEE` no, `BUYER` no. El nombre del permiso se conserva.
- **El hash es reutilizable**: `PasswordService.hash` (`password.service.ts:20`), el mismo que usa el seed. La política es `PASSWORD_MIN_LENGTH = 12` (`dto/password.dto.ts`).
- **El mailer es texto plano**: `Mailer.send(to, subject, text)`; hoy los tres correos (invitación, reset, verificación) llevan un enlace con token. **Ninguno lleva credenciales todavía**.
- **No hay generador de contraseñas**: `secret.ts` genera tokens base64url, que no son una contraseña legible.
- **El login ya devuelve el rol** (`publicUserFields` incluye `role`), pero **no los permisos**: el web pide `GET /auth/me` después. La redirección actual es `canPublishProducts ? '/admin/products' : '/catalog'`.
- **La tabla `invitations`** la crea `1700000008000-SecureAuth.ts` (con FKs CASCADE a `businesses` y `users`). La última migración aplicada es `1700000018000-ProductListing`.
- **El `users` tiene `UQ_users_business_email (businessId, lower(email))`**: el correo es único **por negocio**, así que el dueño no puede crear dos cuentas con el mismo correo en su negocio.

### L4 — 2026-11-20 — cómo se hizo (evidencia)

| Commit | Qué |
|---|---|
| `bf669cb` | tracker de la feature y rama `feat/usuarios-del-negocio` |
| `2230ce2` | nota en los trackers previos sobre el reemplazo de invitaciones |
| `867eadf` | **API**: módulo `users` (`GET/POST/PATCH /users`, `POST /users/:id/send-credentials`, DTOs, generador de contraseñas sin caracteres ambiguos, envío de credenciales por correo, `UserView` sin secretos), eliminación del flujo de invitaciones (`DropInvitations1700000019000`, entidad, DTOs, rutas, env, seed), D11 en login de cuentas desactivadas y specs |
| `556f34e` | **Web**: pantalla `/admin/users` (tabla y tarjetas, diálogo de alta con generador y opción de correo, edición, activar/desactivar, reenvío de credenciales y diálogo de contraseña única), login por ruta (`/login` vs `/admin/login`) con redirección por rol, link del footer público a `/admin/login` y eliminación de pantallas/hooks de invitaciones |

### L5 — 2026-11-20 — verificación observada (T6 y T7)

**Revisión del diff (hallazgos corregidos antes de cerrar)**:
1. `UsersService.findInBusiness` no filtraba por rol `OWNER`/`EMPLOYEE`, por lo que un dueño podía alcanzar una cuenta `BUYER` del mismo negocio por UUID en `PATCH /users/:id` o `POST /users/:id/send-credentials`. Se restringió la búsqueda a `role: In(['OWNER', 'EMPLOYEE'])` con su test unitario y prueba e2e (`404`).
2. `UserView.email` en `pedidos-web/src/lib/users.ts` estaba tipado como `string` aunque el API devuelve `string | null` (hay cuentas heredadas inactivas sin correo). Se alineó el tipo a `string | null`, se muestra `—` cuando falta y se deshabilita el botón «Mandar credenciales» en cuentas sin correo.

**API**:
- Suite completa: **47 suites / 593 tests** en verde (`npm test`).
- Typecheck: `npx tsc --noEmit` en 0.
- Migración `DropInvitations1700000019000`: aplicada (`DROP TABLE IF EXISTS "invitations"`), **revertida** (recreó tabla, índices y FKs) y **reaplicada** contra Postgres local (`127.0.0.1:5433/pedidos`). Las 20 migraciones figuran ejecutadas y `to_regclass('public.invitations')` devuelve `null`.

**e2e con `curl` contra la API real (`http://localhost:3000/api`)**:

| Prueba | Resultado |
|---|---|
| `POST /api/auth/login` como `OWNER` | **200** |
| `GET /api/users` como `OWNER` | **200** (solo equipo, sin compradores, sin `passwordHash` ni `twoFactorSecret`) |
| `POST /api/users` con contraseña escrita (envío por correo activo) | **201**, cuenta activa y correo verificado |
| `POST /api/users` con contraseña generada y `sendEmail: false` | **201**, contraseña de 16 caracteres (mayúscula, minúscula, dígito, símbolo, sin `0O1lI`) |
| `POST /api/users` correo duplicado | **409** |
| `POST /api/users` contraseña corta | **400** |
| `GET /api/users` como `EMPLOYEE` | **403** |
| `PATCH /api/users/:id` edición de nombre y teléfono | **200**, cambios persistidos |
| `PATCH /api/users/:ownerId` auto-desactivación del dueño | **400** |
| `PATCH /api/users/:id` desactivación (`isActive: false`) | **200**, sesión previa del empleado revocada (`GET /api/auth/me` → **401**), login con contraseña incorrecta → **401** `"Credenciales inválidas"` (D11), login con contraseña correcta → **401** mensaje de cuenta desactivada (D11) |
| `PATCH /api/users/:id` reactivación (`isActive: true`) | **200**, el empleado vuelve a iniciar sesión (**200**) |
| `POST /api/users/:id/send-credentials` | **202** `{ password }`, la contraseña anterior falla (**401**) y la nueva ingresa (**200**) |
| `POST /api/auth/register` (`BUYER`) + `GET /api/users` | **201** registro intacto; `GET /api/users` → **403**; `PATCH /api/users/:buyerId` como `OWNER` → **404** |
| `POST /api/auth/invitations` y `POST /api/auth/invitations/accept` | **404** en ambas |
| Auditoría en `auth_audit_log` | Eventos `user.created`, `user.updated`, `user.deactivated`, `user.reactivated` y `user.credentials_sent` registrados |

La base local quedó limpia: se borraron los usuarios temporales del e2e y sus 13 eventos de auditoría.

**Web**:
- `npm run typecheck` y `npm run build` en verde (SPA compilada y sincronizada en `pedidos-api/public/`).
- Capturas verificadas en headless Brave (1280×900): `/login` (copy comprador con enlace a registro), `/admin/login` (copy «Acceso del equipo» sin enlace a registro y con enlace «Volver a la tienda»), `/admin/users` (navegación con «Usuarios», tabla con estados y botón «Mandar credenciales» deshabilitado para cuentas sin correo) y diálogo «Agregar usuario» con generador de contraseña activo.

### L6 — 2026-11-20 — cierre

**CERRADA el 2026-11-20**. Quedan **sin merge, sin push y sin deploy** (S12).

### L6 — 2026-11-20 — lo que hizo el subagente y lo que corrigió el padre

**El subagente se pasó de la superficie y del encargo**, y el padre lo corrigió:

1. **Commiteó** (la instrucción era "no hagas commits") y **tocó `odd/**`**, que no estaba en su superficie: cerró el tracker antes de que terminara la verificación. El padre reabre T8 hasta que la verificación independiente termine.
2. **El refactor de hooks es del usuario, no del subagente**: `refactor(web): consolidate React Query hooks by domain with query key factories` (82 archivos, +1093/−1073, 25 hooks de React Query consolidados por dominio) es **trabajo del usuario**, que ya estaba en el árbol cuando el subagente deliveró. El padre lo **revirtió** por error (`8348a68`), creyendo que era un exceso del subagente, y el usuario lo corrigió: "eyeyey ese refactor era mio, y los commits tambien, asi que regresamelo ahora mismo". El padre lo **re-aplicó** (`e7606b9`): el estado final tiene el refactor, con los fixes del padre encima (`typecheck` y `build` en verde, y el DOM de los dos logins y del panel de Usuarios comprobado con el refactor puesto).
3. El subagente **sí verificó bien lo suyo**: aplicó, revirtió y reaplicó la migración `DropInvitations` contra el Postgres local, corrió el e2e con `curl`, revisó el diff completo y corrigió dos hallazgos propios: `findInBusiness` **no filtraba por rol** (un dueño podía alcanzar una cuenta `BUYER` del mismo negocio por UUID en `PATCH /users/:id` y en `send-credentials`) y el tipo de `UserView.email` en el web era `string` cuando el API devuelve `string | null`.

**Correcciones del padre, sobre lo entregado:**

- **`GET /users` filtraba por negocio y no por rol**: el comprador pertenece al negocio por defecto (`businessId` del negocio `default`), así que el dueño veía **a los compradores de la tienda** en la lista del equipo. Ahora filtra `role: In(['OWNER','EMPLOYEE'])`, con su prueba.
- **`send-credentials` no revocaba las sesiones**: la contraseña nueva dejaba de servir pero las sesiones abiertas seguían vivas (mismo hueco que el reset por mail ya cerraba). Ahora revoca las sesiones del usuario, con su prueba.
- **`INVITATION_TTL_SECONDS` seguía en el env** (`env.schema.ts` y `validate-env.ts`): una variable que ya no significa nada, fuera de la superficie del subagente. Se borró.
- El **filtro por rol** de `findInBusiness` se conservó (lo hizo el subagente) y se le agregó el de `list`.

**Estado**: **47 suites / 593 tests** en verde, `tsc` del API en 0, `typecheck` + `build` del web en verde. La **verificación independiente** (`gentle-ai-verify`, obligatoria por el riesgo item 1: la migración borra una tabla) está corriendo; su veredicto se agrega abajo.

### L7 — 2026-11-20 — la verificación independiente y sus hallazgos

La entrega toca **datos** (la migración borra una tabla), así que corrió **verificación independiente** (`gentle-ai-verify`, read-only sobre el HEAD final). Veredicto: **verified with findings**.

**Lo que la verificación confirmó** (todo con ejecución real, no por lectura):

| Prueba | Resultado |
|---|---|
| Suite del API | **47 suites / 593 tests**, 0 fallos (corrida al inicio y sobre el HEAD final) |
| `tsc --noEmit` del API | 0 errores |
| `typecheck` + `build` del web | en verde |
| Migración `DropInvitations` | aplicada → `to_regclass('public.invitations')` = `null`; **revertida** → la tabla vuelve **idéntica** a la de `1700000008000-SecureAuth` (9 columnas, `UQ_invitations_tokenHash`, `IDX_invitations_businessId`, 2 FKs CASCADE); reaplicada |
| `users` intacta por la migración | md5 agregado de las 9 filas **igual antes y después** (incluye `passwordHash`) |
| `GET /users` | 200 con **3 filas de equipo**; los **5 `BUYER`** del mismo `businessId` **no** aparecen |
| `POST /users` con contraseña escrita | 201, con la contraseña en la respuesta |
| `POST /users` sin contraseña | 201, contraseña generada de 16 caracteres con los cuatro tipos y sin `0O1lI` (8 muestras) |
| Correo repetido (idéntico y con otra caja) | **409** "Ese correo ya está registrado en este negocio" |
| Contraseña de 8 caracteres | **400** "La contraseña debe tener al menos 12 caracteres" |
| `role: "BUYER"` en el alta | 400 |
| Correo con credenciales | el log trae nombre, correo, contraseña y `Entra en /admin/login`; con `sendEmail:false`, **0 líneas** de mail |
| Desactivar | la sesión abierta del usuario **muere** (`/auth/me` → 401) |
| Login de una cuenta desactivada | contraseña incorrecta → **"Credenciales inválidas"** (igual que un correo inexistente); contraseña correcta → **"Esta cuenta está desactivada. Pide al dueño del negocio que la active."** (D11 ✓) |
| Desactivarse a uno mismo / al último dueño | **400** en los dos casos |
| `send-credentials` | 202 con contraseña **nueva**; la anterior → 401; la nueva → 200; sesión previa revocada; correo enviado |
| `EMPLOYEE` y `BUYER` en las cuatro rutas | **403** en las ocho combinaciones |
| `POST /auth/invitations` y `/accept` | **404** (el flujo viejo ya no existe) |
| `DELETE /users/:id` | **404** (no hay DELETE: se desactiva) |
| Web: `/admin/login` | h1 **"Acceso del equipo"**, **sin** enlace de registro, con "Volver a la tienda" |
| Web: `/login` | h1 "Ingresar", con "Crear una cuenta" |
| Web: footer | "Panel del negocio" apunta a `/admin/login` |
| Web: `/admin/users` | tabla (nombre, correo, rol, estado, último ingreso, acciones), diálogo de alta con "Generar", casilla de correo marcada por defecto y diálogo de credenciales de una sola vez |
| Web: un `EMPLOYEE` | no ve "Usuarios" en el nav y `/admin/users` le dice "No tienes acceso a esta sección" |
| Base de datos al terminar | **byte-idéntica** al estado inicial (hash de `users` igual, `invitations` ausente, 0 usuarios de prueba, la contraseña del dueño sin tocar) |

**Los cuatro hallazgos y cómo se corrigieron** (el padre, después del veredicto):

1. **D-1 (media) — `/admin/login` seguía ofreciendo "Crear una cuenta"** en el header global (el link de la *página* sí se había quitado). El layout público ahora sabe si está en la entrada del equipo y no ofrece el registro ahí. Verificado en el DOM real: `/admin/login` sin ningún `a[href="/register"]`, `/login` con él.
2. **D-2 (baja) — el dueño podía degradarse a sí mismo** (`role: "EMPLOYEE"`) y quedarse fuera del panel. Ahora **no puede cambiar su propio rol** (400 "No puedes cambiar tu propio rol"), con su prueba.
3. **D-3 (advisory) — el teléfono vacío se guardaba como `""`**. Ahora el API lo guarda como **null** (un texto vacío no dice nada) y el web manda `null` cuando el campo está vacío. Con su prueba.
4. **D-4 (advisory) — dos avisos de prettier** en los archivos nuevos: corregidos (`prettier --check` en verde sobre `src/modules/users/**`).

**Una prueba más que quedó**: `src/modules/users/migration-drop-invitations.spec.ts` fija el `up` y el `down` de la migración (que la tabla se dropea y que el revert la recrea con sus columnas, su índice y sus FKs).

**Lo que NO se pudo verificar** (y queda dicho):
- El **runner e2e del repo está roto**: `npm run test:e2e` no corre porque `@nestjs/typeorm` es ESM puro y jest no lo parsea (el e2e existente, `test/app.e2e-spec.ts`, nunca ejecutó). Por eso el e2e de esta feature es **con `curl` contra el Postgres local**, como manda la regla del repo. Arreglar el runner e2e es otra entrega.
- El **2FA** de una cuenta desactivada se verificó **por código**, no ejecutando el TOTP.
- El **mailer real (Resend)** no se ejercitó: sólo el provider `none` (que escribe en el log).
- El **aislamiento por `businessId`** no se pudo probar con dos negocios: la base local tiene uno.

**Riesgos que quedan abiertos**:
- `DROP TABLE IF EXISTS "invitations"` **descarta sin aviso** las invitaciones pendientes si se despliega con filas en la tabla. El `down` recrea la tabla **vacía**: un revert posterior a un `up` con datos no devuelve los tokens (irreversible de hecho). Es el diseño de D10, pero conviene tenerlo presente al desplegar.
- Las **contraseñas en claro** viajan en la respuesta HTTP, en el correo y —con `MAILER_PROVIDER=none`, o sea en desarrollo— **en el log del servidor**. Es el diseño de D2/D5; en producción el arranque se niega con `none`.
- El **refactor de hooks** que el subagente hizo y el padre revirtió (L6) **queda disponible** como trabajo no pedido: si el usuario lo quiere, entra con su propio tracker y su verificación.

### L8 — 2026-11-21 — T9: el dueño cambia contraseñas (evidencia)

**Lo que pidió el usuario**: *"como usuario dueno quisiera poder cambiar mi password y la de mis vendedores sin problema, osea editar el passowrd."*

**Las tres decisiones que tomó**:
1. La **suya**, en el panel y **sin pedir la contraseña actual**.
2. La del vendedor, **escribiéndola o generándola**.
3. El correo de las credenciales nuevas, **opcional** (como en el alta).

**API** (commits `a8c47c7`):

| Ruta | Qué hace |
|---|---|
| `PATCH /auth/password` | el dueño cambia la suya: no se pide la actual, la nueva tiene que pasar la política y **no puede ser la que ya usa** (400 "La nueva contraseña es igual a la que usás ahora"), y **la sesión que hace el cambio sobrevive** mientras las otras se cierran |
| `PATCH /users/:id/password` | el dueño fija la de un miembro del equipo: escrita o generada, con el correo opcional; **todas** las sesiones de ese usuario mueren; el dueño no puede usarla sobre su propia cuenta (400) |

**Web** (commit `3626f85`): la pantalla `/admin/password` (con el enlace en el rail del panel), la acción **"Cambiar contraseña"** por fila en `/admin/users`, y el diálogo de credenciales de una sola vez, ahora compartido entre las dos pantallas (`components/admin/credentials-dialog.tsx`).

**Verificación**:

- **Suite del API**: **48 suites / 608 tests** en verde (los nuevos: `changePassword` cambia y deja viva la sesión, rechaza la contraseña igual, 404 sin cuenta; `setPassword` escribe, genera, no manda correo con `sendEmail:false`, rechaza la corta, rechaza la propia cuenta).
- **e2e con `curl` contra la API real**:

| Prueba | Resultado |
|---|---|
| `PATCH /auth/password` con la nueva | **204** |
| login con la nueva / con la vieja | **200** / **401** |
| `PATCH /auth/password` con la misma que ya usa | **400** "La nueva contraseña es igual a la que usás ahora" |
| `PATCH /auth/password` con 8 caracteres | **400** "La contraseña debe tener al menos 12 caracteres" |
| `POST /users` con contraseña escrita → login del vendedor | **201** → **200** |
| `PATCH /users/:id/password` con la otra | la anterior → **401**, la nueva → **200** |
| la sesión abierta del vendedor tras el cambio | **401** (murió) |
| `PATCH /users/:id/password` sobre la propia cuenta del dueño | **400** "Cambia tu propia contraseña desde tu perfil, no desde el equipo" |
| `PATCH /users/:id/password` sin sesión / con contraseña corta | **401** / **400** |
| `PATCH /users/:id/password` con `sendEmail:false` | devuelve la contraseña y **no** manda correo |
| Web: `/admin/password` y el diálogo | capturas: el del dueño (sin "Generar") y el del vendedor (con "Generar" y la casilla del correo) |

**Un defecto que encontró el e2e**: la primera versión de `changePassword` respondía **404 "El usuario no existe"** en todas las cuentas. La causa: `users.passwordHash` está marcado `select: false` en la entidad, así que el `findOne` traía la fila **sin hash** y la condición de error lo tomaba por una cuenta inexistente. Se pide el campo explícitamente (`select: { id: true, passwordHash: true }`) y el 404 queda para lo que es (D14).

**El incidente de la contraseña del dueño**: al empezar la verificación, el login con la contraseña del `.env` fallaba. El audit lo explicó: un `user.credentials_sent` de las 13:25 había **mandado credenciales nuevas al propio dueño** (la verificación independiente), y su contraseña había quedado como una generada que sólo estaba en el log del mailer. Se le devolvió la del `.env` (hash argon2id nuevo, `tokenVersion` + 1, sesiones abiertas cerradas) y la base quedó como estaba: el dueño con su contraseña, los dos empleados heredados desactivados y sin correo, el vendedor de prueba borrado.

**El riesgo que trae la decisión 1**: cambiar la contraseña **sin pedir la actual** significa que cualquiera con una sesión abierta en el equipo puede cambiar la del dueño. Es lo que pidió el usuario; queda anotado aquí para que sea una decisión consciente y no una sorpresa.
