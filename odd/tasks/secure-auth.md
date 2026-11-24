# Feature: secure-auth

> **Estado al abrir**: trackeando, rama `feat/secure-auth` desde `main@38cd3b2`. Entrega 1 = núcleo de auth. Entrega 2 = 2FA TOTP. Entrega 3 = Google OAuth.

Reemplaza el login por DNI desnudo por un subsistema de autenticación seguro (email + contraseña argon2id, sesiones revocables, rate limiting, roles reales, invitaciones), con el schema ya preparado para multi-tenancy.

## Por qué

El nicho de la app cambió: ya no es "pedidos de un curso" sino **pedidos para un pequeño negocio**. El auth actual no es aceptable para eso: la credencial es un DNI de 8 dígitos (dato público, sin rate limiting, sin hash), el registro de vendedores es público, la sesión no se puede revocar y las credenciales del seed están publicadas en el README del repo.

El usuario pidió arrancar por esto y **ver los cambios del resto de funcionalidades después** — el alcance de este tracker es el subsistema de auth, no el rediseño de pedidos, productos ni catálogo.

## Specs

- **S1 — El encargo**: *"vamos a cambiar el enfoque de nicho de esta app, ya no sera para pedidos de un curso, sino pedidos para un pequeno negocio, por ende debemos ahora si implementar una autenticacion segura, define un plan para empezar por ello, luego vemos los cambios en el resto de funcionalidades."*
- **S2 — Tenancy**: *"Un negocio ahora, multi-tenant despues"*. El schema incluye `business_id` desde el día uno (siempre presente) y hay **un único tenant por defecto** en el seed. No hay multi-tenancy real todavía.
- **S3 — Credencial**: *"Email + contrasena + 2FA opcional"*. Email + contraseña con hash **argon2id**, reset por email con token de un solo uso, rate limiting con bloqueo por intentos, y **TOTP opcional** (activable por el usuario). Sin OTP por SMS ni magic link.
- **S4 — Roles**: *"dueno empleado y comprador, y le agregariamos autenticacon con google tambien para los compradores para que sea mas facil su acceso."* → roles **OWNER**, **EMPLOYEE**, **BUYER**, más autenticación con **Google** (que alcanza a compradores y empleados).
- **S5 — Email transaccional**: *"Resend (API)"*. Un solo proveedor para reset de contraseña, invitaciones a empleados y verificación de cuenta.
- **S6 — Alcance de Google**: *"Compradores y empleados"*. Todos pueden entrar con Google; email + contraseña queda disponible para todos. El backend hace el intercambio **authorization-code** (el `client_secret` nunca sale del server).
- **S7 — Corte de entregas**: *"Nucleo de auth primero"*. Entrega 1 = núcleo (schema + argon2id + sesiones revocables + throttle + invitaciones + roles + frontend). Entrega 2 = 2FA TOTP. Entrega 3 = Google OAuth (+ rol BUYER).
- **S8 — Copy de UI**: español **neutral, sin voseo**, tono recomendativo (regla de casa ya registrada en Engram).
- **S9 — Git**: sin atribución de IA (ni trailer `Co-Authored-By` ni identidad de autor IA), Conventional Commits, merges `--no-ff` con mensaje `Merge branch '<rama>'`.
- **S10 — Credenciales del seed actual**: las filas `users` actuales (DNI `11111111`, `33333333`, publicadas en el README) **no pueden sobrevivir** al cambio de credencial. Pasan a inactivas; el alta real la hace el dueño por invitación.

## Tareas

- [x] **T1** — Tracker + rama + espejo Engram — Spec: S1-S10 — route: inline — commit: `5a11453`
- [x] **T2** — Schema: tabla `businesses`, `users` con `business_id`/`email`/`password_hash`/`role`/`token_version`/`is_active`, tabla `sessions` (token hasheado, `revoked_at`, ip, user-agent); migración que crea el tenant por defecto y desactiva las filas legacy — Spec: S2, S10 — route: inline — commit: `c23f803`
- [x] **T3** — Núcleo de auth backend: argon2id (hash + verify + rehash), `POST /auth/login` (email + password), `POST /auth/logout` que **revoca** en DB, `POST /auth/logout-all`, `POST /auth/forgot-password` / `POST /auth/reset-password` (token de un solo uso, vía Resend), `POST /auth/invitations` (alta de empleados por el dueño), rate limiting con bloqueo por intentos — Spec: S3, S5, S7 — route: subagente (gentle-ai-worker) + revisión del parent — commit: `242d680`
- [x] **T4** — Guardas y revalidación: `JwtStrategy` revalida contra DB (rol + `token_version` + `is_active`), `RolesGuard` con `OWNER`/`EMPLOYEE`/`BUYER`, endpoints de catálogo base (ingredientes, recetas) con `@Roles('OWNER')`, `GET /auth/me` con user + business + permisos — Spec: S3, S4, S7 — route: subagente (gentle-ai-worker) + revisión del parent — commit: `df1842d`
- [x] **T5** — Frontend: login con email + contraseña, "olvidé mi contraseña", reset, sesión expirada (401 → limpiar y redirigir), "cambiar contraseña", pantalla de invitaciones del dueño; copy en español neutral sin voseo — Spec: S3, S7, S8 — route: inline — commit: `1b18b53`
- [x] **T6** — Hardening y cierre de la entrega 1: helmet + CSP, audit log de eventos de auth, seed sin credenciales por defecto (dueño desde env), `.env.example` con placeholders, runbook de rotación de secretos, suite de tests de seguridad (brute force, sesión revocada, RBAC, reset de un solo uso) y differential check de los endpoints tocados — Spec: S3, S5, S9, S10 — route: subagente (gentle-ai-worker) + revisión del parent — commit: `88307be`
- [x] **T7** — Correcciones de los hallazgos de la verificación independiente (no bloqueantes): README raíz con el login viejo, respuesta del login con la fila completa, reset que abría cookie en cuenta desactivada, seed que podía quedar sin dueño, lookups de email sin `lower()`, wiring de seguridad sin tests que lo fijen, notas de runbook — Spec: S3, S10 — route: subagente (gentle-ai-worker) + revisión del parent — commit: `ca76083`
- [x] **T8** — Cierre del review nativo: el mailer ya no cae en silencio a `NoopMailer` (el provider se valida como enum y en producción la app **no arranca** con `none` ni sin provider, porque los tokens de reset y las invitaciones quedaban en el log del servidor) — Spec: S5 — route: inline — commit: `c4c5b9e`
- [x] **T9** — Bloquear el lookup público de pedidos por DNI (`GET /api/orders?dni=` devuelve nombre, apellidos, carrera y deviceId de un comprador para cualquier DNI de 8 dígitos): decisión del usuario, **cerrado por la feature `buyer-account`** (`odd/tasks/buyer-account.md`, commit `cb4d2e4`): la ruta se eliminó (404) y el comprador ahora entra con su cuenta y ve sus pedidos en `GET /orders/mine` — Spec: S11 — route: subagente — commit: `cb4d2e4`
- [x] **T10** — Hacer explícita la política de visibilidad del catálogo base: el **empleado puede ver costos** (para poner precio a un producto), y por lo tanto las lecturas de recetas e insumos quedan en `@Roles('OWNER','EMPLOYEE')` (excluyendo a un futuro `BUYER`) mientras las escrituras siguen siendo solo del dueño; la UI habilita la pantalla al empleado y esconde crear/editar/borrar — Spec: S11 — route: inline — **cerrado por la feature `operacion-del-negocio`** (`odd/tasks/operacion-del-negocio.md`, commits `02f3900` y `e57a57d`): las lecturas quedaron en `@Roles('OWNER','EMPLOYEE')`, el permiso nuevo `canViewCatalog` abre las pantallas al empleado y `canManageCatalog` sigue siendo sólo del dueño

## Log

### L1 — 2026-11-07 — pedido del usuario (verbatim)

> "vamos a cambiar el enfoque de nicho de esta app, ya no sera para pedidos de un curso, sino pedidos para un pequeno negocio, por ende debemos ahora si implementar una autenticacion segura, define un plan para empezar por ello, luego vemos los cambios en el resto de funcionalidades."

### L2 — 2026-11-07 — respuestas del usuario a las decisiones de diseño

> Tenancy: "Un negocio ahora, multi-tenant despues"
> Credencial: "Email + contrasena + 2FA opcional"
> Roles: "dueno empleado y comprador, y le agregariamos autenticacon con google tambien para los compradores para que sea mas facil su acceso."
> Email: "Resend (API)"
> Alcance de Google: "Compradores y empleados"
> Corte de entregas: "Nucleo de auth primero"

### L3 — 2026-11-07 — diagnóstico del auth actual (evidencia)

| # | Hallazgo | Evidencia |
|---|---|---|
| 1 | Login sin contraseña: el DNI de 8 dígitos es la credencial | `pedidos-api/src/modules/auth/auth.service.ts:38-46`, `dto/login.dto.ts` |
| 2 | Registro público que crea `VENDEDOR` con DNI y nombre libres | `auth.service.ts:56-73`, `POST /auth/register` |
| 3 | Sin rate limiting en ningún endpoint (no hay `@nestjs/throttler` en el repo) | `auth.controller.ts`, `package.json` |
| 4 | Logout solo borra la cookie: el JWT de 7 días sigue válido | `auth.service.ts:81`, `auth.module.ts:23` (`JWT_EXPIRES_IN ?? '7d'`) |
| 5 | El rol se rehidrata del token, no de la fila en DB | `auth/strategies/jwt.strategy.ts:29-31` |
| 6 | `users` no tiene email ni teléfono: no hay canal de reset ni de aviso | `users/user.entity.ts` |
| 7 | No existe el concepto de negocio/tenant (`grep -riE 'tenant\|business\|negocio'` → 0 hits); `dni` es unique global | `users/user.entity.ts`, `migrations/1700000000000-InitUsers.ts` |
| 8 | Credenciales de producción publicadas: DNIs `11111111` y `33333333` en el README | `pedidos-api/README.md` |
| 9 | Sin CSP/helmet, sin audit log de auth, sin "mis sesiones", sin 2FA | `pedidos-api/src/main.ts` |

Lo que ya está bien y no se toca: cookie `httpOnly` + `sameSite=lax` + `secure` en prod, CORS a un origen con `credentials: true`, `ValidationPipe` global con `whitelist`, DTOs validados con `class-validator`.

### L4 — 2026-11-07 — decisiones de implementación derivadas de S2-S7

- Email **case-insensitive**: se guarda en minúsculas y se compara en minúsculas; la unicidad es `(business_id, email)`, de modo que la migración futura a multi-tenancy no cambie la semántica.
- `business_id` **NOT NULL** en `users`, con FK `ON DELETE RESTRICT`; el seed crea el tenant por defecto de forma idempotente (por slug).
- Las filas legacy (`dni`, sin email) quedan con `is_active = false` y `email = NULL`: no se borran en esta entrega (S10 dice "inactivas"), y una limpieza posterior las purga. `email` es nullable en DB pero obligatorio en DTO.
- El enum `users_role_enum` se recrea como `('OWNER','EMPLOYEE','BUYER')`. Postgres no permite quitar valores de un enum, así que la migración crea un tipo nuevo, castea la columna y dropea el viejo.
- La contraseña se hashea con **argon2id**; el login rehashea si el costo/algoritmo guardado ya no es el actual (rehash transparente).
- La sesión se modela como fila en `sessions` con el **hash** del token (nunca el token en claro), `expires_at`, `revoked_at`, `ip`, `user_agent`. El JWT lleva `sid` + `tv` (token version); la strategy valida contra la fila y contra `users.token_version` → el logout revoca de verdad y "cerrar todas las sesiones" es un update masivo.
- El intercambio de Google es **authorization-code** en el backend (`client_id` + `client_secret` + `redirect_uri` en env); el frontend solo recibe el `code`. Falla cerrada si las variables no están cargadas.
- Resend entra por detrás de una interfaz `Mailer` con una implementación HTTP (API key) y un modo `none` en dev que registra el link en el log — permite probar el flujo sin credenciales.

### L5 — 2026-11-07 — riesgos

Riesgo **item 1** (la migración reescribe credenciales y el modelo de `users`), **item 2** (seguridad: hashing, sesiones, throttle) e **item 3** (cambio de contrato compartido: `role` deja de ser `'VENDEDOR'`, el payload del JWT cambia, los endpoints de auth cambian de forma, y el frontend y los guards se actualizan en el mismo trabajo unit).

### L6 — 2026-11-07 — acciones humanas pendientes (fuera del alcance del agente)

1. Crear la cuenta de **Resend** y la API key → `RESEND_API_KEY`, `MAIL_FROM`.
2. Crear las credenciales de **Google OAuth** (client id/secret, URIs de redirect) → `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`.
3. Rotar `JWT_SECRET` (y definir `VAPID_*`) en Railway al desplegar la entrega 1.
4. Definir `OWNER_EMAIL` / `OWNER_PASSWORD` del seed para que exista la primera cuenta real del dueño.

### L7 — 2026-11-07 — T2 entregado (commit `c23f803`)

**Qué entró**: `businesses`, `sessions`, `password_reset_tokens`, `invitations`; `users` gana `businessId` (NOT NULL), `email`, `passwordHash` (`select: false`), `role` (`OWNER`/`EMPLOYEE`/`BUYER`), `tokenVersion`, `isActive`, `lastLoginAt`, y `dni` pasa a nullable con índice único parcial. El enum `users_role_enum` se recrea con los tres roles (mismo nombre de tipo: Postgres no permite quitar valores de un enum). Migración `1700000008000-SecureAuth`.

**Verificación observada**:
- RED primero: `src/modules/users/user.entity.spec.ts` falló 4 de 5 asserts antes de implementar; verde después (5/5).
- Suite completa: **16 suites / 156 tests** en verde (antes 15/151).
- `tsc --noEmit` del API en 0; `npm run typecheck` del web en 0.
- Migración aplicada contra la DB local (`127.0.0.1:5433/pedidos`): 4 tablas nuevas creadas, enum = `OWNER,EMPLOYEE,BUYER`, business por defecto `Mi negocio` (`00000000-0000-4000-8000-000000000001`), `users.businessId` NOT NULL, índices `UQ_users_business_email` (por `lower(email)`) y `UQ_users_dni` (parcial) creados, y las 2 filas legacy migradas a `role=EMPLOYEE`, `isActive=false`, `businessId` asignado.

**Frontera de slice**: el commit de T2 suma 597 líneas authored (la migración son ~270 de SQL). Queda registrado acá el corte de slice para que la revisión no lo lea como un cambio sin_bounds; el resto de la entrega 1 sigue en commits de ~400.

**Nota de contrato compartido (riesgo item 3)**: cambiar el enum de roles tocó los 4 controllers con `@Roles('VENDEDOR')` → `@Roles('OWNER', 'EMPLOYEE')`, el seed, `auth.service.ts` y 7 archivos del frontend (helper `isStaff` en `store/auth.ts`). El frontend ya no puede iniciar sesión con DNI: eso se resuelve en T3/T5, no antes.

### L8 — 2026-11-07 — T3 entregado (commit `242d680`)

**Cómo se hizo**: implementación delegada a `gentle-ai-worker` (T3 es una unidad de varios pasos) y **revisada por el parent** antes de commitear. El worker no commitea; el commit es del parent.

**Contrato público (prefijo global `api`)**:

| Método | Ruta | Body | Respuesta | Estados |
|---|---|---|---|---|
| POST | `/auth/login` | `{email, password}` | `200 {user}` + cookie | 400 dto, **401 `Credenciales inválidas` (idéntico para email inexistente / inactivo / password incorrecto)**, 429 |
| POST | `/auth/logout` | – | `204` (revoca la sesión en DB + limpia cookie) | 401, 429 |
| POST | `/auth/logout-all` | – | `204` (revoca todas las sesiones) | 401, 429 |
| POST | `/auth/forgot-password` | `{email}` | `202 {message}` siempre igual | 400, 429 |
| POST | `/auth/reset-password` | `{token, password}` | `200 {user}` + cookie | 400 token inválido/expirado/usado, 429 |
| POST | `/auth/invitations` | `{email, role}` | `201 {invitation}` (sin `tokenHash`) | 400, 401, 403 (no OWNER), 409 (email ya registrado) |
| POST | `/auth/invitations/accept` | `{token, password, name}` | `200 {user}` + cookie | 400, 409, 429 |
| GET | `/auth/me` | – | `200 user` (sin `passwordHash`) | 401 |
| POST | `/auth/register` | – | **eliminado** → 404 | – |

JWT: `{sub, role, businessId, sid, tv}`. Cookie `httpOnly`, `sameSite=lax`, `secure` en prod, `path=/`, `maxAge=SESSION_TTL_SECONDS`.

**Verificación observada por el parent**:
- Suite completa **21 suites / 200 tests** en verde (T2 dejó 16/156; las 16 originales siguen verdes).
- `npx tsc --noEmit` del API en 0; `npx nest build` OK; `npm run typecheck` del web en 0.
- Seed ejecutado en las dos formas que usa el deploy (`db:seed` con ts-node y `db:seed:dist` compilado): corre sin error, es idempotente, y deja a los 2 usuarios legacy en `role=EMPLOYEE, isActive=false, businessId` asignado. Esto importa porque el Pre-deploy Command de Railway corre el seed: si fallara, el deploy se cae.
- RED observado por el parent en el fix de la revisión: el test "no reactiva una cuenta desactivada" falló antes del fix (1 failed / 22 passed) y pasó después.

**Correcciones que el parent le hizo al trabajo del subagente**:
1. **`reset-password` reactivaba cuentas desactivadas** (`isActive: true` en el update). Un reset de contraseña no puede ser la vía para esquivar una baja de un empleado. Fix: el update solo toca `passwordHash`. Test RED/GREEN agregado.
2. **Unidad ambigua del TTL de rate limit**: las variables `RATE_LIMIT_TTL` / `AUTH_RATE_LIMIT_TTL` se leían en milisegundos sin decirlo en el nombre → un `60` capturado como "60 segundos" producía una ventana de 60 ms y un 429 global. Renombradas a `RATE_LIMIT_TTL_MS` / `AUTH_RATE_LIMIT_TTL_MS`.
3. **Límite global de 60/min por IP → 300/min**: el tracker es la dirección, y en Perú un operador móvil mete a cientos de suscriptores detrás de una sola IP; un comprador que recorre el catálogo gastaba el presupuesto de todos los demás. Mismo razonamiento para el límite de auth: **5 → 10/min**, porque en un negocio chico los empleados de una oficina comparten IP y se bloquearían entre sí.
4. **Newline final**: el subagente dejó 5 archivos sin newline final (`app.module.ts`, `env.schema.ts`, `validate-env.ts`, `seed.ts`, `main.ts`). Restaurado.
5. **`register.dto.ts` muerto**: la ruta pública de registro ya no existe, el DTO quedó sin uso. Borrado.

**Frontera de slice (registro explícito)**: T3 suma **2198 líneas authored** y el feature va por 2928 desde `origin/main`, muy por encima de la guía de ~400. No es un defecto de método sino de tamaño de la unidad: el cambio del contrato de login es atómico (si el backend acepta `{email,password}` y el frontend sigue mandando `{dni}`, el árbol queda roto), y partirlo dejaría el repo en un estado inconsistente. Para que la revisión sea manejable, el orden de lectura sugerido es: (1) `auth.service.ts` — mensaje de error único, hash fuera de la respuesta, token de un solo uso, revocación; (2) `session.service.ts` + `password.service.ts` — solo se guarda el digest; (3) `auth.controller.ts` — superficie y flags de la cookie; (4) los specs.

**Lo que T3 deja pendiente para T4 (importante)**: la fila de sesión se revoca, pero **el JWT sigue siendo aceptado hasta que expira** porque la `JwtStrategy` todavía no revalida contra la DB (eso es T4). O sea: "logout revoca" es cierto en la fila y falso en la puerta hasta que T4 cierre el circuito. **T3 y T4 tienen que caer juntos antes de cualquier despliegue.**

**No desplegar todavía**: el frontend sigue haciendo `POST /auth/login` con `{dni}` y usa `/auth/register` (que ahora da 404). La app en producción queda sin login hasta que T5 aterrice. El push a `main` no se hace en esta entrega.

### L9 — 2026-11-07 — T4 entregado (commit `df1842d`)

**Cómo se hizo**: la primera ejecución del subagente falló a mitad ("assistant reported an error") y dejó trabajo parcial sin commitear. El parent revisó ese trabajo parcial (era bueno: la revalidación de la strategy ya estaba), delegó el cierre en un segundo subagente y commiteó.

**Qué entró**:
- `JwtStrategy.validate()` ahora revalida contra la base en cada request autenticado: la fila de `sessions` existe, no está revocada, no venció, pertenece al `sub` del token, el usuario existe, está activo y su `tokenVersion` coincide con el claim `tv`. El **rol sale de la fila del usuario**, no de los claims del token: un cambio de rol surte efecto en el request siguiente, no cuando el token vence. El mismo mensaje (`La sesión ya no es válida`) para todos los rechazos.
- `lastUsedAt` se actualiza **como máximo una vez cada 5 minutos**, para no convertir cada request en una escritura.
- `JwtAuthGuard` borra la cookie cuando la sesión ya no sirve, para que el navegador no la siga mandando.
- Política de roles: `@Roles('OWNER')` para **escribir** insumos y recetas (el catálogo base con los costos es del dueño); `@Roles('OWNER', 'EMPLOYEE')` para publicar productos y gestionar pedidos (cualquier empleado); `POST /auth/invitations` es solo del dueño.
- `GET /auth/me` cambió de forma: `{ user: {id, name, email, role, businessId}, business: {id, name, slug}, permissions: {canManageStaff, canManageCatalog, canPublishProducts, canManageOrders} }`. No expone `passwordHash` ni el `dni`.
- Nuevos endpoints de "mis sesiones": `GET /auth/sessions` (solo las vivas, con `current`) y `DELETE /auth/sessions/:id` (revoca una propia; la de otro usuario es 404, no 403, para no confirmar que el id existe).
- Módulos nuevos: `auth-context.ts` (permisos derivados en un solo lugar) y `auth-cookie.ts` (flags de la cookie extraídos).

**Verificación observada por el parent**: suite **27 suites / 247 tests** en verde (T3 dejó 21/200), `tsc --noEmit` en 0, `nest build` OK. Los 6 decoradores `@Roles` revisados uno por uno en el diff. La spec de la strategy cubre: sesión viva aceptada, rol tomado de la fila, sesión revocada / vencida / inexistente / de otro usuario, usuario inactivo / inexistente, token version distinta, y el `lastUsedAt` con y sin escritura.

**Frontera de slice**: T4 suma 1230 líneas authored; el feature va por 4213 desde `origin/main`. Mismo criterio que en L8: el cambio del contrato de autenticación es atómico y partirlo deja el repo inconsistente.

**Con T3 + T4 juntos se cierra el circuito**: la revocación por fin se aplica en la puerta (una sesión revocada deja de servir en el request siguiente, no cuando el token vence). **Lo que sigue bloqueando el despliegue es T5**, no el backend.

**Dos pendientes que dejó T4 para T5 (frontend)**:
1. El frontend usa `isStaff()` para decidir qué mostrar. Ahora un **empleado va a recibir 403** al escribir insumos o recetas, porque el catálogo base es del dueño. La UI tiene que pasar a `permissions` (que ya devuelve el backend) en lugar de mirar el rol.
2. `GET /auth/me` cambió de forma: el cliente tiene que leer `data.user` y `data.permissions` en lugar de `data.id` / `data.role`.

### L10 — 2026-11-07 — T6 entregado (commit `88307be`) y cierre de la entrega 1

**Qué entró**:
- **Audit trail**: migración `1700000009000-AuthAuditLog` (tabla `auth_audit_log`, **sin FK a users** a propósito: un evento tiene que sobrevivir al borrado del usuario), entidad `AuthEvent` y `AuthAuditService.record()`, que **nunca lanza** (una falla de auditoría no puede convertirse en una falla de login) y **redacta** claves de password/hash/token del metadata. Eventos: `login.success`, `login.failure`, `logout`, `logout_all`, `password_reset.requested`, `password_reset.completed`, `invitation.created`, `invitation.accepted`, `session.revoked`.
- **helmet + CSP** en `main.ts`, con `useDefaults: false` (el default trae `upgrade-insecure-requests`, que rompería el dev local en http) y HSTS **solo en producción**. CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. El `style-src` lleva `unsafe-inline` porque React y Radix ponen estilos en atributos.
- **Bootstrap del dueño**: `owner-bootstrap.ts` (función testeable) + `seed.ts` reescrito. Crea el dueño desde `OWNER_EMAIL` / `OWNER_PASSWORD` / `OWNER_NAME`; si faltan, **no crea a nadie** y avisa qué setear. Los vendedores legacy (`11111111`, `33333333`) **salieron del seed**: sus credenciales están publicadas en el README, o sea comprometidas.
- **`password-hash.ts`** sin dependencias de Nest, para que el seed (script plano) pueda hashear con argon2id igual que el login; `PasswordService` delega ahí y su API pública no cambió.
- **`.env.example`** con las 13 variables nuevas y el bloque de DB alineado con la configuración local que funciona.
- **Runbook** en `pedidos-api/README.md`: alta del dueño, Resend, rotación de `JWT_SECRET` (invalida todas las sesiones de una), pantalla de sesiones, y la restricción del monolito (`SameSite=lax` ⇒ SPA y API en el **mismo origen**; si el frontend se muda a Netlify, la cookie no viaja y el login entra en bucle).

**Verificación observada por el parent**:
- Suite **30 suites / 267 tests** en verde (T4 dejó 27/247), `tsc --noEmit` en 0, `nest build` OK, bundle del web **sin scripts inline** (verificado con grep sobre `dist/index.html`), lo que sostiene el `script-src 'self'`.
- Migración `1700000009000` **aplicada** contra la DB local y verificada (tabla `auth_audit_log` creada).
- Seed probado en los tres modos: sin variables (avisa y no crea a nadie), con variables (crea el dueño con hash argon2id, `role=OWNER`, `isActive=true`) y repetido (**idempotente**: "already exists: nothing was changed"). El owner de prueba se borró después, así que la DB local quedó con las 2 filas legacy inactivas.
- El subagente además levantó la app compilada y comprobó los headers: CSP presente y **sin** `Strict-Transport-Security` en desarrollo, con HSTS en producción.

**Corrección del parent**: el subagente copió el **password real del Postgres local** al `.env.example` (que está trackeado en git). Detectado con una comparación de hashes antes de commitear y reemplazado por un placeholder. El archivo nunca llegó al historial: se corrigió en el working tree antes del commit.

**Lo que el subagente declaró sin adornos** (importante para la revisión):
- **No hubo ciclo RED primero real**: las specs nuevas se escribieron junto con la implementación. En su lugar hizo una *mutation check* (hacer que `record()` re-lance rompe el test de "nunca lanza"; quitar la búsqueda del owner existente rompe el de idempotencia).
- **No hubo differential check contra el commit base**: la verificación de no-regresión se apoya en que la suite completa sigue verde.
- No agregó una suite nueva de brute force / RBAC / reset de un solo uso: esas specs **ya existen** de T3 y T4 (y siguen verdes).

**Frontera de slice**: T6 suma 1240 líneas authored; el feature va por **7001 líneas** en 8 commits desde `origin/main`. La guía era ~400 por commit: la entrega 1 completa no entra en ese número. Queda registrado acá para que la revisión sepa que esto es un subsystem entero y no un cambio acotado, y para que el orden de lectura sea: T2 (schema) → T3 (núcleo) → T4 (revalidación) → T5 (frontend) → T6 (hardening). La revisión de fondo corresponde al **RDD nativo** (lentes `risk` y `resilience`), no a un recorrido línea por línea.

**Estado de la entrega 1**: completa en la rama `feat/secure-auth`. **No mergeada, no pusheada, no desplegada** — esas decisiones son del usuario.

**Secuencia de deploy (para cuando el usuario la autorice)**:
1. En Railway: setear `OWNER_EMAIL`, `OWNER_PASSWORD`, `MAIL_FROM`, `MAILER_PROVIDER=resend`, `RESEND_API_KEY` (y opcionalmente rotar `JWT_SECRET`, que invalida todas las sesiones).
2. Mergear `feat/secure-auth` a `main` y pushear (el build de Railway corre `migration:run` + `seed` en el Pre-deploy Command: aplica las 2 migraciones nuevas y crea el dueño).
3. Verificar el login del dueño en `https://pedidos-panaderia-production.up.railway.app/login` y que el catálogo público siga igual.
4. **Ojo**: sin el paso 1, el deploy deja la app **sin ninguna cuenta que pueda entrar** (las legacy están desactivadas a propósito).

### L11 — 2026-11-07 — verificación de seguridad (T7, commit `ca76083`)

**La revisión nativa NO pudo correr**: con el switch de RDD en `on`, `assess` devolvió `risk: high` / `nativeRisk: high` / `reviewDue: true`, pero el `START` fue rechazado en el preflight con `lens_context_budget_exceeded`: la evidencia completa del candidato (94 paths, 7137 líneas) no entra en el presupuesto de contexto del reviewer. **No se creó ninguna autoridad** y reintentar el mismo candidato no puede funcionar: la continuación que devuelve el provider es reducir el alcance y revisar commits más chicos (cada commit de la rama es un candidato posible; eso requiere revisar el estado de cada commit por separado).

**En su lugar corrió un verificador independiente** (`gentle-ai-verify`, read-only, sobre una copia scratch): pruebas reales contra la base y contra HTTP, no solo mocks. Veredicto: **verified with findings**, sin blockers. Confirmó con probes reales: el `DUMMY_HASH` es un digest argon2id válido (sin oracle de timing: 26,0 ms vs 24,1 ms), el consumo único de tokens e invitaciones se resuelve con un `UPDATE ... WHERE usedAt IS NULL` real (no solo con mocks), los headers de helmet llegan, y el login por HTTP devuelve cookie `HttpOnly; Secure; SameSite=Lax` sin `passwordHash` ni token en el body.

**Hallazgos corregidos en T7**:
1. El **README de la raíz** seguía publicando el login por DNI y los DNIs `11111111`/`33333333` como cuentas usables, y mencionaba `/register` (hoy 404). Era exactamente el problema que S10 quería cerrar, y seguía en la portada del repo.
2. `POST /auth/login` devolvía la fila completa del usuario (`dni`, `pushSub`, `tokenVersion`, `isActive`); ahora usa la misma lista blanca que `/auth/me`.
3. Un reset de contraseña sobre una cuenta **desactivada** respondía 200 y seteaba cookie de una sesión que no puede usarse. Ahora responde 400 con el mensaje genérico del token inválido, sin cookie.
4. El seed podía quedar **sin dueño**: si `OWNER_EMAIL` era una cuenta invitada antes como `EMPLOYEE`, decía "already exists" y no creaba ningún owner. Ahora distingue los dos casos y avisa con una razón clara (sin promover la cuenta).
5. Los lookups de email comparaban `email = :email` contra un índice único sobre `lower(email)`: el índice no se usaba y una fila con mayúsculas no se encontraba (con un 500 al insertar). Ahora todos los lookups son case-insensitive y la violación del índice único es un 409 limpio.
6. **Tests que faltaban**: nada fijaba que `@AuthRateLimit()` estuviera en las rutas reales de credenciales, ni que `@Roles`/`@UseGuards(JwtAuthGuard)` estuvieran donde deben. Borrar cualquiera de esos decoradores dejaba la suite en verde. Ahora hay un `security-wiring.spec.ts` que los fija sobre los controllers reales, más tests del trabajo constante (dummy verify con email inexistente) y del hecho de que una falla de auditoría no rompe el login.
7. Runbook: nota de que `trust proxy = 1` asume **un** proxy delante (si el servicio se expone directo, el límite por IP se puede falsear con `X-Forwarded-For`) y nota de que la tabla de auditoría crece sin límite (falta una política de retención).

**Verificación**: suite **31 suites / 292 tests** en verde (T6 dejó 30/267), `tsc --noEmit` en 0, `nest build` OK, typecheck del web en 0.

**Pendientes que el verificador señaló y que NO se corrigieron, con el motivo**:
- **Exposición de costos**: `GET /recipes` (y `/recipes/:id`) exige solo una sesión, así que un **empleado puede leer las recetas con `totalCost`/`utilidad`/`manoObra` por la API**, aunque la UI limite la pantalla al dueño. Es una **decisión de producto** (un empleado necesita las recetas para poner precio a un producto), no un defecto: la define el usuario.
- **`GET /api/orders?dni=` sigue siendo público** y devuelve nombre, apellidos, carrera y deviceId de un comprador para cualquier DNI de 8 dígitos. Es preexistente (verificado en `origin/main`), pero en el modelo de "pequeño negocio" es la última lectura de PII sin autenticar: pertenece a la fase de "el resto de las funcionalidades".
- `SessionService.findByToken` quedó sin uso (la strategy busca por id); se deja.
- La tabla `auth_audit_log` necesita política de retención.
- No hay test de integración contra una base real: las specs de la suite son unitarias con repos mockeados. El consumo único se verificó a mano, no está fijado por un test del repo.

### L12 — 2026-11-07 — review nativo por commit (T8) y hallazgos que dejó

**Por qué el diff acumulado no se pudo revisar**: con RDD en `on`, `assess` dio `nativeRisk: high` / `reviewDue: true`, pero el `START` se rechazó en el preflight con `lens_context_budget_exceeded` (3 intentos: diff completo, worktree en T4 y `baseRef` explícito). **No se crea autoridad** y reintentar el mismo candidato no puede funcionar. La continuación del provider es dividir en commits más chicos.

**Cómo se dividió**: el `baseRef` del input **no** reduce el candidato (queda atado a la proyección `origin/main`), así que el tamaño depende del **árbol del worktree**: se creó un worktree del mismo clone en `.atl/review-t4` (dentro del proyecto, en una ruta git-ignored) y se lo movió al commit a revisar. Así el candidato es el prefijo acumulado: `origin/main..<commit>`.

| Candidato | Tamaño | Lineage | Resultado |
|---|---|---|---|
| T2 (schema) | 24 paths, 683 líneas | `review-442bace8d9bee6b5` | cerrado **escalado** |
| T2+T3 (núcleo de auth) | 53 paths, 2878 líneas | `review-7cf9001242fb2e3b` | cerrado **escalado** |
| T2+T3+T4 | ~4000 líneas | — | **rechazado** por el presupuesto de contexto |

**Findings del candidato T2** (refutados por el refuter salvo los dos corroborados):
- `R3-EMPLOYEE-CATALOG` (corroborado): el catálogo base (insumos, recetas) era escribible por empleados → **ya corregido en T4** (`@Roles('OWNER')` en las escrituras). La **lectura** de `GET /recipes` con los costos sigue abierta: es la decisión de producto pendiente.
- `R3-INACTIVE-LOGIN` (corroborado): con el login viejo por DNI, una cuenta desactivada por la migración podía entrar → **ya corregido en T3** (el login nuevo exige `isActive`).
- `R3-REGISTRATION-NULL` (refutado).

**Findings del candidato T2+T3** (6 corroborados):
- `R1-001` (la strategy no revalidaba la sesión contra la base) → **ya corregido en T4**.
- `R1-002` (insumos y recetas escribibles por empleados) → **ya corregido en T4**.
- `R3-owner-bootstrap` (el seed no creaba ningún dueño) → **ya corregido en T6** (`owner-bootstrap.ts`).
- `R1-003`, `R3-mail-provider-fallback` y `R4-MAILER-SILENT-FALLBACK` (los tres el mismo problema): **`MAILER_PROVIDER` era opcional y sin validar**, así que cualquier valor desconocido caía en silencio a `NoopMailer`, y en producción eso escribía **los enlaces de reset y las invitaciones en el log del servidor** mientras la API respondía "listo". **Este sí estaba abierto y se corrigió en T8**.

**T8 (el fix)**: `MAILER_PROVIDER` se valida como enum (`none` | `resend`) en `env.schema.ts`, y `createMailer` (extraído del `useFactory` para poder testearlo) **se niega a arrancar en producción** con `none` o sin provider, y rechaza un provider desconocido. El deploy ahora **falla ruidosamente** en vez de dejar credenciales en el log. Tests: 6 del comportamiento del factory + 2 de la validación del env. Suite: **31 suites / 300 tests** en verde, `tsc` y `nest build` limpios.

**Consecuencia operativa**: el deploy de la entrega 1 **requiere** `MAILER_PROVIDER=resend` + `RESEND_API_KEY` + `MAIL_FROM` en Railway; sin ellos el servicio no arranca (a propósito).

**Tercer intento sobre el candidato acumulado** (ya con T8 y el commit del tracker, 105 paths): el preflight vuelve a fallar con `lens_context_budget_exceeded`. El presupuesto es **por lente** (la evidencia congelada por reviewer): ~180 KB por lente entra (T2+T3), ~250 KB no (T2+T3+T4). Bajar la cantidad de lentes **no** sirve, porque el prompt por lente lleva la misma evidencia.

**Consecuencia**: con la base fijada en `origin/main`, la cadena de prefijos se agota en T2+T3. Los commits T4..T8 **no pueden tener receipt nativo** con esta base. La unica forma de que vuelvan a ser revisables es que **la base avance**: si T2+T3 se mergea y se pushea a `main`, el siguiente candidato (T4..T8) queda chico y entra. El merge y el push son decisiones del usuario.

Alternativa: `gentle-ai review mode disable --scope clone` (la vía `D` del maintainer), que apaga el recordatorio para este clon. También es decisión del usuario, porque el switch es suyo (hoy está en `on` global).

### L13 — 2026-11-07 — disposición final del review (decisión del usuario)

**Decisión tomada por el usuario**: cerrar el review de T4-T8 con la verificación independiente **y apagar el switch de review para este clon** (la vía `D` del maintainer). Ejecutado: `gentle-ai review mode disable --scope clone --cwd /home/artidev/dev/pedidos-panaderia` → `receipt-driven development: off (decided by clone_local)`, con el switch **global en `on`** (no se toca para otros repos). Reversible: `gentle-ai review mode enable --scope clone --cwd /home/artidev/dev/pedidos-panaderia`.

**Estado del review de la entrega 1**:

| Tramo | Receipt | Resultado |
|---|---|---|
| T2 (schema) | nativo, lineage `review-442bace8d9bee6b5` | cerrado escalado: 2 corroborados (corregidos en T3/T4) + 1 refutado + 1 escalado por causaliad desconocida (el seed sin dueño, corregido en T6) |
| T2+T3 (núcleo de auth) | nativo, lineage `review-7cf9001242fb2e3b` | cerrado escalado: 6 corroborados — 3 ya corregidos (T4/T6) y 3 del fallback del mailer, abiertos y corregidos en T8 |
| T4-T8 (revalidación, roles, frontend, hardening, fixes) | verificación independiente (`gentle-ai-verify`) + suite de 300 tests + revisión del parent | 0 blockers, 7 hallazgos minor, todos corregidos en T7 |

**Por qué T4-T8 no tiene receipt nativo**: con la base fijada en `origin/main`, el presupuesto del reviewer (~180 KB de evidencia por lente entra, ~250 KB no) agota la cadena de prefijos en T2+T3, y la evidencia congelada nunca se trunca. Conseguirlo exigía un deploy intermedio que rompía la producción; el usuario eligió no pagarlo.

**Cómo se reactivaría**: si este repo vuelve a necesitar receipt nativo, hay dos caminos honestos: (a) avanzar la base (`origin/main` avanza con un merge+push) para que el siguiente chunk entre chico, o (b) volver a encender el switch del clon y partir el trabajo en commits más chicos desde el principio.

### L15 — 2026-11-18 — T10 cambió después del cierre (anotación, no reescritura)
El usuario corrigió la política de escritura del catálogo base el 2026-11-18: *"la recete puede ser editada por cualquier empleado o dueno con acceso"* y, ante la pregunta del alcance, *"Todo el catálogo base y los productos"*.

**Lo que T10 sigue cerrando**: el empleado **ve** los costos del catálogo base (las lecturas quedan en `@Roles('OWNER','EMPLOYEE')`, el `BUYER` fuera) y el dueño conserva la gestión del equipo y las invitaciones.

**Lo que T10 dejó de exigir**: que "las escrituras siguen siendo solo del dueño". A partir de la feature `catalogo-permanente` (`odd/tasks/catalogo-permanente.md`), las escrituras de recetas, insumos y productos las puede hacer cualquier empleado o dueño. Consecuencias: `canManageCatalog` pasa a ser de todo el personal, `canViewCatalog` se elimina del contrato de `/auth/me`, las escrituras de recetas e insumos pasan a `@Roles('OWNER','EMPLOYEE')` y `RecipesService.update/remove` dejan de exigir que quien edita sea el creador.

Esta anotación **no reescribe** T10: deja registro de qué cambió, cuándo y por qué.

### L16 — 2026-11-18 — dónde quedó el cambio

La feature que lo implementó es `odd/tasks/catalogo-permanente.md` (rama `feat/catalogo-permanente`), tareas T6 (`canManageCatalog` para todo el personal, `canViewCatalog` eliminado, escrituras de recetas e insumos abiertas al personal, `RecipesService` sin exigir ser el creador) y T5 (se eliminó el cierre diario). La verificación de que el `BUYER` sigue sin ver el catálogo base y de que el empleado sí escribe está en el log L6 de ese tracker.

### L14 — 2026-11-07 — decisiones del usuario y paso a la entrega 2 (verbatim)

> "1- si el empleado puede ver los costos para poner un precio a un producto. 2- si tenemos que bloquearlo tambien, 3- merge aun pendiente, sigamos con la entrega 2 pero guarda en engram para seguir en otra sesion estas implementaciones."

**Qué se decidió**:
1. **El empleado PUEDE ver los costos** (recetas e insumos) para poner precio a un producto. La lectura del catálogo base queda abierta al personal; las **escrituras** siguen siendo solo del dueño. Por lo tanto la separación que hace falta es de lectura vs escritura, y además hay que **excluir explícitamente a un futuro `BUYER`** (hoy las lecturas no tienen `@Roles`, así que cualquier autenticado las ve: con el rol BUYER de la entrega 3, un comprador vería costos). Queda como **T10**.
2. **El lookup público de pedidos por DNI hay que bloquearlo** (era la lectura de PII sin autenticar que había quedado abierta). Queda como **T9**, **pendiente de implementación**. El mecanismo propuesto para el comprador: un **código de pedido** corto, y la consulta pasa a pedir *código + DNI* en lugar de solo DNI; así el comprador puede seguir viendo su pedido y nadie puede enumerar compradores. La alternativa (que el comprador tenga cuenta) pertenece a la entrega 3 (Google OAuth). Queda anotado como decisión pendiente para la próxima sesión.
3. **El merge a `main` sigue pendiente**: la entrega 1 no se mergea, no se pushea y no se despliega hasta que el usuario lo diga.
4. **Se sigue con la entrega 2 (2FA TOTP)**, y las implementaciones pendientes quedan guardadas en Engram para continuar en otra sesión.

**Dónde quedó guardado**: la memoria `pedidos-panaderia/session-continuation` (estado para retomar) y esta entrada. El tracker de la entrega 2 es `odd/tasks/two-factor-auth.md`.

### L17 — 2026-11-20 — cambio de requisito: el CRUD de usuarios reemplaza a las invitaciones

El usuario cambió el enfoque del alta del equipo (tracker `odd/tasks/usuarios-del-negocio.md`): el dueño **crea la cuenta** en un CRUD de usuarios del panel, con la contraseña **escrita a mano o generada**, y le **manda las credenciales por correo**. El flujo de invitaciones (tabla `invitations`, `POST /auth/invitations`, `POST /auth/invitations/accept` y las pantallas correspondientes) **se borra**.

**Qué NO se reescribe acá**: los specs de este tracker se dejan como están; esta anotación dice qué cambió y por qué.

**Lo que cambia en este tracker**: el alta del personal por invitación (`POST /auth/invitations` y `POST /auth/invitations/accept`, la tabla `invitations`, el correo con token y la pantalla de Invitaciones) se borra y la reemplaza el CRUD de usuarios (`GET/POST/PATCH /users` y `POST /users/:id/send-credentials`), con la contraseña escrita o generada y el correo con las credenciales. Los eventos de auditoría `invitation.created` y `invitation.accepted` desaparecen con la tabla.

**Lo que NO cambia**: la arquitectura de auth que este tracker entregó: argon2id, sesiones revocables, rate limiting, roles, 2FA, verificación de correo, reset de contraseña y el contrato de `/auth/me` con sus permisos. `canManageStaff` conserva el nombre y el significado (gestionar el equipo): lo que cambia es el mecanismo, y sigue siendo exclusivo del dueño.
