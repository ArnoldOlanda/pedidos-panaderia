# Feature: buyer-account

> **Estado al abrir**: trackeando, rama `feat/buyer-account` (apilada sobre `feat/secure-auth`, que sigue sin mergear). Entrega 3 de la iniciativa `secure-auth`, **reemplazando** la entrega de Google OAuth, que queda *parked*.

Le da al **comprador** una cuenta propia (email + contraseña, verificada por correo) y ata sus pedidos a esa cuenta. Con eso, el lookup público de pedidos por DNI desaparece y se cierra T9 de `odd/tasks/secure-auth.md`.

## Por qué

El nicho de la app es "pedidos para un pequeño negocio", pero el comprador sigue siendo **anónimo**: `POST /orders` y `GET /orders?dni=` son públicos, sin sesión, y cada pedido guarda un snapshot con DNI, nombre, apellidos y "carrera" (concepto del curso, sin sentido en un negocio). El lookup por DNI es la última lectura de PII sin autenticar de toda la app.

El usuario decidió (2026-11-18) **no implementar todavía Google OAuth** y, en su lugar, **implementar el login clásico de usuario y contraseña** para el comprador; el login con Google queda para más adelante, como método adicional de acceso.

## Specs

- **S1 — El encargo**: *"hagamos un ajuste al plan, el oauyth con google aun no se implementara, despues de eso que nos quedaria pendiente? o ya pasariamos al refactor de la parte operativa."* → Google OAuth sale del plan inmediato; el plan sigue con el refactor operativo.
- **S2 — Sin despliegue todavía**: *"solo refactor"* → esta entrega **no** se mergea, **no** se pushea y **no** se despliega. El merge sigue siendo decisión del usuario.
- **S3 — La credencial del comprador**: *"amm porque no implementamos logueo por user y password de toda la vida?, ya luego veo el login con google"* → el comprador entra con **email y contraseña** (la credencial clásica, con argon2id y sesiones revocables, la misma que ya usan dueño y empleado). Google OAuth queda para después.
- **S4 — El alta**: *"Registro público con verificación por email"* → el comprador **se registra solo** y **confirma su correo** con un enlace. No hay invitaciones para el comprador.
- **S5 — Los datos**: *"nombre, email, telefono, direccion"* → el comprador da nombre, email, teléfono y dirección. **El DNI y la "carrera" salen** del formulario y del snapshot.
- **S6 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, `@nestjs/config` para el env, inyección por constructor, specs unitarias con repos mockeados (el repo **no** tiene suite contra una base real), mensajes al usuario en español neutral sin voseo, código e identificadores en inglés, newline final en todos los archivos.
- **S7 — T9 cerrado por construcción**: el lookup público de pedidos por DNI **desaparece**; nadie puede ver los pedidos de otro sin sesión.
- **S8 — Git**: sin atribución de IA (ni trailer `Co-Authored-By` ni identidad de autor IA), Conventional Commits, merges `--no-ff` con mensaje `Merge branch '<rama>'`.
- **S9 — Copy de UI**: español **neutral, sin voseo**, tono recomendativo (regla de casa ya registrada).

## Decisiones de diseño (tomadas por el parent, con su motivo)

- **D1 — El registro público crea un `BUYER`, no un `EMPLOYEE`**: el rol ya existe en el schema y en `permissionsForRole`; por primera vez tiene uso real. El personal del negocio sigue entrando **por invitación** del dueño.
- **D2 — El login es el mismo `POST /auth/login`**: no hay un flujo de login separado para compradores. La credencial es la misma (argon2id), la sesión es la misma (cookie httpOnly) y la verificación de email es un estado de la cuenta, no una puerta distinta.
- **D3 — `users.emailVerifiedAt`**: marca la verificación. Es nullable: una cuenta sin verificar existe, pero no puede pedir.
- **D4 — `email_verifications`**: tabla con **hash** del token (sha256, el patrón de `password_reset_tokens`), `expiresAt`, `usedAt` y el email al que se envió. TTL de 24 horas. El reenvío genera un token nuevo e invalida el anterior.
- **D5 — Verificar exige sesión**: el token se confirma dentro de la sesión del comprador. Así un atacante no puede verificar la cuenta de otro solo con el enlace.
- **D6 — Verificado es requisito para pedir, no para entrar**: el comprador entra y ve sus pedidos sin verificar (eso no filtra nada); para **pedir** hace falta la cuenta verificada, que es lo que evita las cuentas de basura.
- **D7 — `orders.buyerId`**: uuid nullable con FK a `users` (`ON DELETE SET NULL`) e índice. Null en los pedidos históricos.
- **D8 — El snapshot se conserva**: el pedido guarda `buyerName`, `buyerPhone`, `buyerAddress` y `buyerNote` tal como los dio el comprador el día del pedido, para que el negocio lo vea aunque el comprador después borre su cuenta o cambie su dirección.
- **D9 — `buyerDni` y `buyerCarrera` quedan nullable, no se borran**: la migración no borra columnas (histórico intacto); el código deja de leerlas y de pedirlas. Borrarlas es una migración posterior, cuando nadie las use.
- **D10 — `buyerDeviceId` sigue**: el push ("tu pedido está listo") sigue yendo al dispositivo del navegador que pidió. El comprador ahora tiene identidad, pero el push ya está cableado al device y no se toca.
- **D11 — `GET /orders?dni=` se elimina**: la ruta desaparece (404). No hay forma de listar pedidos por DNI, con sesión o sin ella. **T9 cerrado.**
- **D12 — `GET /orders/mine`**: la lista de pedidos del comprador autenticado (`buyerId = user.id`).
- **D13 — `POST /orders` exige sesión**: el comprador pide con su cuenta; el snapshot se arma con los datos del pedido que manda, **no** con los del perfil, para que el pedido sea un registro de lo que pidió en ese momento.
- **D14 — Los pedidos históricos quedan**: los anónimos (los que no tienen `buyerId`) los ve el negocio, no el comprador. No se intenta engancharlos a cuentas nuevas.
- **D15 — La pantalla "Pedidos" del frontend pasa a ser "Mis pedidos"**: la búsqueda por DNI (y el `localStorage` del último DNI) desaparece; la pantalla exige sesión y lista los pedidos del comprador. Para el personal, la gestión de pedidos sigue por producto (no cambia en esta entrega).

## Tareas

- [x] **T1** — Tracker + rama `feat/buyer-account` + espejo Engram + memoria de decisiones — Spec: S1-S5 — route: inline
- [ ] **T2** — Schema: `users.emailVerifiedAt`, tabla `email_verifications` (hash del token, `expiresAt`, `usedAt`, `email`), `orders.buyerId` (uuid nullable, FK `ON DELETE SET NULL`, índice), `orders.buyerPhone`/`buyerAddress`/`buyerNote`, `buyerDni`/`buyerCarrera` nullable + migración — Spec: S5, S6, S9 — route: subagente — commit: `feat(api): buyer accounts, email verification and order ownership`
- [ ] **T3** — Verificación de email: servicio que genera el token y lo hashea, envío por el mailer (Resend), `POST /auth/verify-email` (exige sesión), reenvío con rate limit, `POST /auth/register` (público: email + contraseña + nombre + teléfono + dirección → `BUYER` no verificado + correo de verificación) — Spec: S3, S4, S6, S9 — route: subagente — commit: `feat(api): buyer registration and email verification`
- [ ] **T4** — Pedidos: `POST /orders` exige sesión y guarda `buyerId` + snapshot; `GET /orders/mine`; **eliminar** `GET /orders?dni=`; `GET /orders/by-product/:id` sin cambios; auditoría y rate limit según corresponda — Spec: S7, S8 — route: subagente — commit: `feat(api): orders owned by the buyer account`
- [ ] **T5** — Frontend: pantalla de registro del comprador con verificación por correo, pantalla "Mis pedidos" autenticada (reemplaza la búsqueda por DNI), formulario de pedido con nombre/teléfono/dirección/nota, copy en español neutral — Spec: S4, S5, S9 — route: subagente — commit: `feat(web): buyer registration and my orders`
- [ ] **T6** — Cierre: suite verde, typecheck, build, e2e contra la base real, runbook (qué pasa con los pedidos históricos y con la verificación), cierre de T9 en `odd/tasks/secure-auth.md` y de esta feature — Spec: S1-S9 — route: inline — commit: `chore(odd): close the buyer account feature`

## Log

### L1 — 2026-11-18 — pedido del usuario (verbatim)

> "hagamos un ajuste al plan, el oauyth con google aun no se implementara, despues de eso que nos quedaria pendiente? o ya pasariamos al refactor de la parte operativa."

**Cómo se lee**: el usuario ajusta el plan. Google OAuth no se implementa ahora; después de eso, la pregunta es si queda pendiente algo o si se pasa al refactor de la parte operativa.

### L2 — 2026-11-18 — respuestas del usuario (verbatim)

> "amm porque no implementamos logueo por user y password de toda la vida?, ya luego veo el login con google"
> "solo refactor"

**Cómo se lee**: (1) la credencial del comprador es la clásica **email y contraseña**; el login con Google queda para más adelante. (2) En el orden de trabajo: **solo refactor** — sin merge, sin push y sin deploy antes de esto.

### L3 — 2026-11-18 — decisiones de alcance (verbatim)

> "Registro público con verificación por email"
> "nombre, email, telefono, direccion"

**Cómo se lee**: el comprador se registra solo y confirma su correo (S4). Los datos que da el comprador y que guarda el pedido son nombre, email, teléfono y dirección (S5): **el DNI y la "carrera" salen**.

### L4 — 2026-11-18 — el estado que hereda esta feature

- La entrega 1 (auth seguro) y la entrega 2 (2FA TOTP) están **completas y commiteadas** en `feat/secure-auth`, sin mergear: 37 suites / 403 tests verdes.
- **T9** (bloquear el lookup público por DNI) y **T10** (el empleado puede ver los costos) siguen pendientes en `odd/tasks/secure-auth.md`. **T9 se cierra acá, por construcción** (D11). **T10 sigue abierto** y no entra en esta feature: es un cambio de política de roles, no del modelo del comprador.
- El rol `BUYER` existía en el schema desde la entrega 1 sin uso: a partir de D1 tiene su primer consumidor real.
- `GET /orders?dni=` es preexistente en `origin/main`: esta entrega lo elimina, no lo reemplaza.

### L5 — 2026-11-18 — lo que esta entrega NO toca (y queda para el refactor operativo siguiente)

- El lado del negocio: **quién ve todos los pedidos** del negocio (hoy solo el creador del producto puede ver los de su producto), el ciclo de vida del pedido y el precio.
- La política de visibilidad del catálogo base (**T10**: el empleado puede ver los costos).
- **Google OAuth** como método de acceso adicional para el comprador (parked, no implementado).
- El merge, el push y el deploy de todo esto (decisión del usuario, S2).
