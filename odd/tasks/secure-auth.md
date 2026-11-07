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

- [ ] **T1** — Tracker + rama + espejo Engram — Spec: S1-S10 — route: inline — commit: `chore(odd): track secure auth feature`
- [ ] **T2** — Schema: tabla `businesses`, `users` con `business_id`/`email`/`password_hash`/`role`/`token_version`/`is_active`, tabla `sessions` (token hasheado, `revoked_at`, ip, user-agent); migración que crea el tenant por defecto y desactiva las filas legacy — Spec: S2, S10 — route: inline — commit: `feat(api): business-scoped users and revocable sessions schema`
- [ ] **T3** — Núcleo de auth backend: argon2id (hash + verify + rehash), `POST /auth/login` (email + password), `POST /auth/logout` que **revoca** en DB, `POST /auth/logout-all`, `POST /auth/forgot-password` / `POST /auth/reset-password` (token de un solo uso, vía Resend), `POST /auth/invitations` (alta de empleados por el dueño), rate limiting con bloqueo por intentos — Spec: S3, S5, S7 — route: inline — commit: `feat(api): secure auth core with revocable sessions`
- [ ] **T4** — Guardas y revalidación: `JwtStrategy` revalida contra DB (rol + `token_version` + `is_active`), `RolesGuard` con `OWNER`/`EMPLOYEE`/`BUYER`, endpoints de catálogo base (ingredientes, recetas) con `@Roles('OWNER')`, `GET /auth/me` con user + business + permisos — Spec: S3, S4, S7 — route: inline — commit: `feat(api): role guards and db-revalidated sessions`
- [ ] **T5** — Frontend: login con email + contraseña, "olvidé mi contraseña", reset, sesión expirada (401 → limpiar y redirigir), "cambiar contraseña", pantalla de invitaciones del dueño; copy en español neutral sin voseo — Spec: S3, S7, S8 — route: inline — commit: `feat(web): password auth flows and session expiry handling`
- [ ] **T6** — Hardening y cierre de la entrega 1: helmet + CSP, audit log de eventos de auth, seed sin credenciales por defecto (dueño desde env), `.env.example` con placeholders, runbook de rotación de secretos, suite de tests de seguridad (brute force, sesión revocada, RBAC, reset de un solo uso) y differential check de los endpoints tocados — Spec: S3, S5, S9, S10 — route: inline — commit: `chore(api): auth hardening, audit log and security tests`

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
