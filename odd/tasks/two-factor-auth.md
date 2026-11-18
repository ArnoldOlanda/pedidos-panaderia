# Feature: two-factor-auth

> **Estado al abrir**: trackeando, rama `feat/secure-auth` desde `main@38cd3b2`. Entrega 2 de la iniciativa `secure-auth` (ver `odd/tasks/secure-auth.md`).

Agrega el **segundo factor opcional (TOTP)** al login por email y contraseña que dejó la entrega 1: el usuario puede activarlo desde su cuenta, y al entrar tiene que confirmar un código de su app autenticadora.

## Por qué

El usuario pidió, al elegir el modelo de credencial, **"Email + contrasena + 2FA opcional"**, y después de cerrar la entrega 1 dijo **"sigamos con la entrega 2"**. La entrega 2 es ese segundo factor: hoy el login depende de una sola contraseña, que es exactamente el tipo de credencial que se filtra (la misma que estaba publicada en el README antes de la entrega 1).

El usuario también dejó dos decisiones que **no** son de esta feature y quedan registradas en `odd/tasks/secure-auth.md` (T9 y T10): el empleado puede ver los costos del catálogo base, y hay que bloquear el lookup público de pedidos por DNI.

## Specs

- **S1 — El encargo**: *"sigamos con la entrega 2"* → esta feature es el **2FA TOTP opcional**, la parte de credencial que el usuario eligió como *"Email + contrasena + 2FA opcional"*.
- **S2 — Opcional de verdad**: el 2FA **se activa y se desactiva** por el usuario, desde su cuenta. Nadie está obligado a usarlo; el login sigue funcionando sin él.
- **S3 — Merge pendiente**: *"merge aun pendiente"* → esta entrega tampoco se mergea, no se pushea y no se despliega sin que el usuario lo diga.
- **S4 — Continuidad**: *"guarda en engram para seguir en otra sesion estas implementaciones"* → el estado de la sesión va guardado en Engram (`pedidos-panaderia/session-continuation`) y en el `## Log` de este documento.
- **S5 — Copy de UI**: español **neutral, sin voseo**, tono recomendativo (regla de casa ya registrada). Para el segundo factor: *"Ingresá con tu correo y contraseña"* no; *"Ingresa con tu correo y contraseña"*, *"Ingresa el código de tu app"*, *"Activa la verificación en dos pasos"*.
- **S6 — Git**: sin atribución de IA (ni trailer `Co-Authored-By` ni identidad de autor IA), Conventional Commits, merges `--no-ff` con mensaje `Merge branch '<rama>'`.
- **S7 — Reglas del repo**: TypeORM 0.3/1.x, `class-validator` en los DTOs, `@nestjs/config` para el env, inyección por constructor, specs unitarias con repos mockeados (el repo **no** tiene suite contra una base real), mensajes al usuario en español neutral, código e identificadores en inglés, newline final en todos los archivos.

## Decisiones de diseño (tomadas por el parent, con su motivo)

- **D1 — El secreto se guarda cifrado, no en claro**: un TOTP necesita el secreto en claro para verificarlo, así que no se puede hashear como una contraseña. Se cifra con **AES-256-GCM** usando una clave del env (`TWO_FACTOR_ENCRYPTION_KEY`, 32 bytes en base64). Si la clave no está, **activar el 2FA falla con un mensaje claro** (no se desactiva silenciosamente la feature).
- **D2 — Login en dos pasos**: con 2FA activo, `POST /auth/login` **no** devuelve sesión: devuelve `{ mfaRequired: true, challengeToken }` y el cliente manda el código a `POST /auth/2fa/verify`, que sí devuelve la sesión.
- **D3 — El challenge es de un solo uso y expira**: fila en `two_factor_challenges` con el **hash** del token (sha256, igual que el resto de los tokens del proyecto), `expiresAt` de 5 minutos y `usedAt`. Se consume con un update condicional (`WHERE usedAt IS NULL`), que es el patrón que ya usan el reset de contraseña y las invitaciones.
- **D4 — Ventana de tolerancia ±1 paso** (30 segundos), que es lo estándar para tolerar la deriva del reloj del teléfono.
- **D5 — El código se valida con trabajo constante**: un código de 6 dígitos son un millón de combinaciones, así que `POST /auth/2fa/verify` lleva el límite estricto de 5 intentos por minuto y por dirección (el mismo `@AuthRateLimit()` que el login). La respuesta de un código inválido es siempre la misma.
- **D6 — Desactivar el 2FA pide la contraseña**: con solo una sesión abierta no alcanza; si alguien se apodera de una sesión, no puede dejar el segundo factor de lado.
- **D7 — El reset de contraseña desactiva el 2FA**: es el camino de recuperación. Quien tiene el correo puede tomar la cuenta, que es el mismo nivel de confianza que el propio reset.
- **D8 — El secreto se devuelve una sola vez**: en el setup (con su `otpauth://` URI). Después nunca más: ni la API lo devuelve ni el frontend lo guarda.
- **D9 — La auditoría también cubre esto**: `two_factor.setup`, `two_factor.enabled`, `two_factor.disabled`, `two_factor.verified`, `two_factor.failed`.
- **D10 — El QR**: el backend devuelve el secreto y el URI `otpauth://`; el frontend lo muestra como texto **y** como QR (con el paquete `qrcode`, que devuelve un data URL). El usuario puede tipear el secreto a mano si su app no lee el QR.

## Tareas

- [x] **T1** — Tracker + espejo Engram + memoria de continuidad de sesión — Spec: S1-S4 — route: inline — commit: `ecdce61`
- [x] **T2** — Esquema y migración: `users.twoFactorSecret` (cifrado, nullable), `users.twoFactorEnabled`, tabla `two_factor_challenges` (hash del token, `expiresAt`, `usedAt`) — Spec: S1, S7 — route: inline — commit: `14edb22`
- [x] **T3** — Servicio de segundo factor: generar el secreto, cifrarlo y descifrarlo (AES-256-GCM), construir el URI `otpauth://`, verificar el código (TOTP, ±1 paso) y verificar el secreto cifrado contra el código — Spec: S1, S7 — route: inline — commit: `34fa08e`
- [x] **T4** — Endpoints: `POST /auth/2fa/setup`, `POST /auth/2fa/enable`, `POST /auth/2fa/disable`, `POST /auth/2fa/verify`, el paso de challenge del login, rate limit del verify, reset de contraseña que desactiva el 2FA, auditoría de los eventos — Spec: S1-S3 — route: inline — commit: `f706981`
- [ ] **T5** — Frontend: paso del código en el login, pantalla de cuenta para activar/desactivar (con QR y secreto manual), copy en español neutral — Spec: S2, S5 — route: subagente — commit: `feat(web): two factor challenge and account screen`
- [ ] **T6** — Cierre: suite verde, typecheck, build, runbook (qué variable hay que setear y qué pasa si falta), y cierre de la entrega 2 — Spec: S1-S7 — route: inline — commit: `chore(api): two factor runbook and delivery close`

## Log

### L1 — 2026-11-07 — pedido del usuario (verbatim)

> "1- si el empleado puede ver los costos para poner un precio a un producto. 2- si tenemos que bloquearlo tambien, 3- merge aun pendiente, sigamos con la entrega 2 pero guarda en engram para seguir en otra sesion estas implementaciones."

**Cómo se lee**: el usuario respondió las dos preguntas abiertas de la entrega 1 (items 1 y 2), ya dejó el merge pendiente (item 3) y pide seguir con la entrega 2, guardando el resto en Engram para otra sesión.

**Decisiones que dejó, y que NO son de esta feature** (quedan en `odd/tasks/secure-auth.md`):
1. El empleado **puede ver los costos** del catálogo base → tarea T10 de `secure-auth.md`.
2. El lookup público de pedidos por DNI **hay que bloquearlo** → tarea T9 de `secure-auth.md` (pendiente de implementación, mecanismo propuesto: código de pedido + DNI).

### L2 — 2026-11-07 — alcance de esta entrega

La entrega 2 es el **2FA TOTP opcional** (S1, S2). Entra: esquema, servicio de TOTP con el secreto cifrado, endpoints, el paso de challenge en el login, el frontend y el runbook. **No entra**: el login con Google (entrega 3), el bloqueo del lookup público de pedidos (T9 de la entrega 1) ni la visibilidad de costos (T10).

### L3 — 2026-11-07 — variables de entorno nuevas

- `TWO_FACTOR_ENCRYPTION_KEY`: 32 bytes en base64. **Opcional** en la validación de arranque (para no romper el deploy pendiente), pero **obligatoria para activar el 2FA**: sin ella, `POST /auth/2fa/setup` responde con un error claro.

### L4 — 2026-11-07 — la implementación queda para la próxima sesión (y por qué)

El usuario pidió: *"sigamos con la entrega 2 pero guarda en engram para seguir en otra sesion estas implementaciones"*. El parent lo leyo mal y lanzó la implementación en esta sesión; el usuario lo corrigió. **La entrega 2 no se implementa acá**: queda el tracker, las decisiones y la memoria, y el trabajo arranca en otra sesión.

**Estado del repo al cerrar esta sesión**: `feat/secure-auth`, working tree limpio, **31 suites / 300 tests** en verde, typecheck y build limpios. La entrega 1 (T2-T8) está commiteada y revisada; **el merge a `main` sigue pendiente** (decisión del usuario).

**Residuo de un intento cancelado**: el worker de backend que se lanzó por error dejó la 2FA a medio hacer (14 archivos modificados + 9 nuevos). **No compilaba** (7 suites en rojo: el worker había cambiado el tipo `LoginResult` y las firmas de los constructores sin actualizar las specs existentes). Se preservó **sin ejecutarlo** en `stash@{0}` con el mensaje *"wip: 2FA TOTP partial attempt (cancelled worker, DOES NOT COMPILE - reference only)"*. Sirve como referencia de nombres (migración `1700000010000-TwoFactorAuth`, entidad `TwoFactorChallenge`, `TwoFactorService`), **no** como punto de partida: la próxima sesión debería rehacerlo desde este tracker.

**Para la próxima sesión**: leer este tracker entero, `odd/tasks/secure-auth.md` (L14) y la memoria `pedidos-panaderia/session-continuation` de Engram; después arrancar por T2 (esquema) con RED primero. La cadena de commits de la entrega 1 ya está en `main` de la rama, así que el trabajo de la 2FA puede seguir sobre la misma rama `feat/secure-auth` o sobre una rama nueva.

### L5 — 2026-11-18 — la entrega 2 arranca en esta sesión (verbatim del usuario)

> "continua con lo ultimo de engram."

**Cómo se lee**: el usuario retoma la entrega 2 (2FA TOTP) en la sesión nueva, tal como quedó planificado en L4. T2, T3 y T4 quedan implementadas y commiteadas en `feat/secure-auth`; T5 (frontend) y T6 (cierre) siguen.

**Decisiones que tomé al implementar (amplían D1-D10, no las contradicen)**:

- **D11 — El TOTP se implementa en la casa, sin dependencia nueva**: `two-factor-crypto.ts` hace base32 (RFC 4648), HMAC-SHA1 y el truncamiento dinámico de RFC 4226. El motivo: el backend ya tiene `crypto` de Node, y una dependencia más es una superficie más que revisar. La implementación está **verificada contra los vectores de prueba de RFC 6238** (appendix B), así que habla el mismo idioma que las apps autenticadoras.
- **D12 — El setup guarda el secreto pendiente en la misma columna, con el flag apagado**: `users.twoFactorSecret` guarda el secreto cifrado desde el setup y `users.twoFactorEnabled` decide si el login lo exige. El setup solo no activa nada: hace falta que la persona demuestre que el código de su app coincide (`POST /auth/2fa/enable`).
- **D13 — Endpoint de estado**: `GET /auth/2fa` responde `{ enabled }`, para que la pantalla de cuenta sepa qué mostrar sin adivinar.
- **D14 — Un evento de auditoría más**: `two_factor.challenge` registra que la contraseña fue aceptada y que el segundo factor quedó pendiente. Es el hueco que D9 dejaba abierto: sin él, un ataque de fuerza bruta contra la contraseña de una cuenta con 2FA no deja rastro. Los otros cinco eventos son los de D9.
- **D15 — La cookie no se abre hasta que el código llega**: `POST /auth/login` con 2FA activo responde `{ mfaRequired: true, challengeToken }` y **no** setea la cookie; la cookie la abre `POST /auth/2fa/verify`, que consume el challenge con un update condicional (`usedAt IS NULL`).

**Estrategia de entrega (slice)**: la rama `feat/secure-auth` ya carga la entrega 1 completa (sin mergear, por decisión del usuario). La entrega 2 va en **un commit por tarea**, para que se pueda revisar y entregar como una porción aparte, apilada sobre la entrega 1. No se mergea, no se pushea y no se despliega sin que el usuario lo diga (S3).

**Verificación hasta acá**: 34 suites / 366 tests en verde, typecheck limpio. Los endpoints nuevos tienen su wiring fijado en `security-wiring.spec.ts` (guard de sesión en setup/enable/disable/status, rate limit estricto en verify).
