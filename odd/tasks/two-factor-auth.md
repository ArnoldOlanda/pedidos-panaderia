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
- **D5 — El código se valida con trabajo constante**: un código de 6 dígitos son un millón de combinaciones, así que `POST /auth/2fa/verify` lleva el límite de las rutas de credencial, que es el mismo del login: **10 intentos por minuto y por dirección** (`AUTH_RATE_LIMIT_MAX`, configurable desde el environment). El límite es más alto que el clásico "5 por minuto" a propósito: el contador es la dirección, y un negocio chico comparte una sola salida detrás del router, así que un límite más bajo dejaría fuera a los empleados de una misma oficina. La respuesta de un código inválido es siempre la misma.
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
- [x] **T5** — Frontend: paso del código en el login, pantalla de cuenta para activar/desactivar (con QR y secreto manual), copy en español neutral — Spec: S2, S5 — route: subagente — commit: `49eddef`
- [x] **T6** — Cierre: suite verde, typecheck, build, runbook (qué variable hay que setear y qué pasa si falta), y cierre de la entrega 2 — Spec: S1-S7 — route: inline — commit: `chore(odd): close the two factor delivery`
- [x] **T7** — Correcciones de la verificación independiente de seguridad: anti-replay del código TOTP, contraseña para activar el 2FA, mensaje uniforme cuando el descifrado falla, límite estricto en `enable`, rastro en la auditoría de un challenge inválido, filtro de metadata y filtro del timing de la ventana — Spec: S1, S3, S7 — route: subagente — commit: `cb528e0`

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

### L6 — 2026-11-18 — la verificación independiente de seguridad encontró dos huecos graves (T7)

La verificación independiente (subagente `gentle-ai-verify`, read-only, sobre `14edb22`, `34fa08e` y `f706981`) confirmó que el secreto nunca viaja en claro, que no hay IDOR, que el TOTP es correcto contra los vectores de RFC 6238 y que el challenge es de un solo uso. Pero encontró dos huecos que hay que cerrar antes de dar la entrega por terminada:

- **M1 — el código TOTP se podía reutilizar dentro de la ventana**: no se recordaba el último paso aceptado, así que un código interceptado servía dos veces en 90 segundos, y con dos challenges vivos abría dos sesiones. Se cierra con `users.twoFactorLastStep`: el paso aceptado se reclama con un update condicional (`WHERE twoFactorLastStep IS NULL OR twoFactorLastStep < :step`), así que el mismo paso no se puede reclamar dos veces ni en paralelo.
- **M2 — `setup` + `enable` no pedían la contraseña**: con una sesión secuestrada, un atacante generaba su propio secreto y lo activaba, dejando un 2FA "activo" que la víctima no puede usar. Se cierra pidiendo la contraseña en `enable`, igual que en `disable` (D6).

**Correcciones menores que entran en el mismo trabajo (T7)**:

- **L1**: el límite del `verify` es el mismo del login (10/min por dirección, no 5/min). Se actualiza D5 con el valor real y su motivo (la NAT de un negocio chico), en lugar de inventar un límite que bloquea a los empleados de una misma oficina.
- **L2**: `sanitizeMetadata` no cubría `code`, `challengeToken` ni `twoFactorSecret`.
- **L3**: si el descifrado falla (clave rotada o fila corrupta) la respuesta era un 500; ahora es el mismo 401 uniforme.
- **L4**: la ventana devolvía en el primer acierto, así que el tiempo revelaba el offset. Ahora calcula los tres pasos y compara sin salida temprana.
- **L6**: `enable` (y `setup`) llevan el límite estricto de las rutas de credencial.
- **L7**: un challenge desconocido o vencido no dejaba rastro; ahora escribe `two_factor.failed`.
- **L8**: `two_factor.setup` se audita con la ip y el user agent, como los otros eventos.
- **L9**: el índice de `userId` que crea la migración falta en la entidad.

**Verificación del revisor**: 34 suites / 368 tests verdes, typecheck y build limpios, y la migración de la entrega 2 figura **pendiente** en la base de desarrollo (nunca se aplicó en ningún entorno), así que se puede agregar la columna del anti-replay en una migración nueva sin historia que reescribir.

**Pendientes que quedan abiertos a propósito (no se implementan en esta entrega)**: la limpieza de las filas vencidas de `two_factor_challenges` (hace falta un job programado, como el de retención del audit trail), el borrado del setup pendiente cuando se empieza otro, y la revocación de las sesiones abiertas cuando se activa el 2FA (decisión de producto: el usuario no espera que activarlo lo desconecte de otros dispositivos).

### L7 — 2026-11-18 — los hallazgos de la verificación de seguridad quedan cerrados (T7)

El trabajo de T7 ya está en el working tree (sin commit: la entrega sigue pendiente de merge y el commit lo decide el parent).

- **M1 (anti-replay)**: `users.twoFactorLastStep` (integer, nullable, migración `1700000011000-TwoFactorAntiReplay`) guarda el último paso del TOTP aceptado. `matchTotpStep` devuelve el paso del código (comparando los tres pasos de la ventana sin salida temprana y gana el más antiguo) y `verifyTwoFactor` lo reclama con un update condicional (`twoFactorLastStep IS NULL OR twoFactorLastStep < :step`, `affected === 1`). El reclamo va **solo** en `verifyTwoFactor`: si el `enable` reclamara el paso, el login siguiente con el mismo código sería rechazado.
- **M2 (contraseña para activar)**: `POST /auth/2fa/enable` ahora pide `{ code, password }`; sin la contraseña correcta responde 401 con "La contraseña no es correcta" y no activa nada. `setup` sigue sin contraseña (sin `enable` no cambia nada) y `setup` y `enable` ya llevan el `@AuthRateLimit()` de las rutas de credencial.
- **L1**: D5 queda con el valor real del límite (10 por minuto y por dirección) y su motivo (la NAT de un negocio chico). El decorador no cambia.
- **L2**: `sanitizeMetadata` filtra `code`, `challengeToken`, `twoFactorSecret`, `otpauth` y `totpSecret`.
- **L3**: si el descifrado falla, la respuesta es el mismo 401 uniforme; el 503 queda reservado para el caso de que falte la clave en el environment.
- **L4**: el loop de la ventana no tiene salida temprana.
- **L6**: `enable` y `setup` llevan el límite estricto.
- **L7**: un challenge desconocido, vencido o ya usado escribe `two_factor.failed` antes del 401.
- **L8**: `two_factor.setup` se audita con la ip y el user agent.
- **L9**: el `@Index('IDX_two_factor_challenges_userId')` de `userId` queda declarado en la entidad.

**Verificación**: 36 suites / 401 tests en verde y typecheck limpio (`npx tsc --noEmit`).

### L7 — 2026-11-18 — T5 y T7 cerradas, y un bug que las specs no veían

**T5 (frontend)**: login en dos pasos, pantalla de cuenta con QR y secreto manual, rutas tipadas y `/auth/2fa/verify` en `ENDPOINTS_WITHOUT_SESSION` (sin eso, un 401 por código equivocado vaciaba la sesión y dejaba la pantalla en blanco). El mismo interceptor pasaba por `POST /auth/2fa/disable`: una contraseña mal escrita cerraba la sesión del usuario. Los dos endpoints quedaron fuera de esa regla.

**T7 (backend)**: los hallazgos de la verificación independiente, cerrados con RED primero (7 suites en rojo antes de implementar). 37 suites / 403 tests en verde, typecheck y build limpios.

**El bug que las specs con repos mockeados no podían ver**: `TwoFactorChallenge` estaba registrada en el data source de la CLI (`data-source.ts`, la que corre las migraciones) pero **no** en el de Nest (`app.module.ts`, la que corre la aplicación). La inyección del repositorio funcionaba y el fallo aparecía en runtime, en el primer login con segundo factor: un 500 con `No metadata for "TwoFactorChallenge" was found`. Se encontró con una prueba end-to-end contra la base real, no con la suite.

La corrección es una línea en `app.module.ts` más una spec de guarda, `src/app.module.spec.ts`, que lee las entidades del repositorio y verifica que ninguna falte en ninguna de las dos listas de entidades. Es la clase de bug que ningún test con repos mockeados detecta.

**Prueba end-to-end contra la base real** (el repo no tiene suite contra una base; esta corrida es la evidencia):

| Paso | Resultado |
|---|---|
| login sin segundo factor | `200` con el usuario |
| `GET /auth/2fa` | `{ enabled: false }` |
| `POST /auth/2fa/setup` | devuelve el secreto (32 caracteres base32) y el URI `otpauth://` |
| `enable` con contraseña incorrecta | `401`, el flag sigue apagado |
| `enable` con código y contraseña correctos | `200`, `{ enabled: true }` |
| login con el segundo factor activo | `{ mfaRequired: true, challengeToken }`, **sin cookie** |
| `verify` con código incorrecto | `401` |
| `verify` con el código correcto | `200` y cookie de sesión |
| replay del mismo challenge | `401` |
| replay del mismo código con un challenge nuevo | `401` (el anti-replay funciona) |
| `disable` con contraseña incorrecta | `401` "La contraseña no es correcta" |
| `disable` con la contraseña correcta | `200`, `{ enabled: false }` |
| login de nuevo | `200` con el usuario, ya sin código |

Las dos migraciones (`1700000010000-TwoFactorAuth` y `1700000011000-TwoFactorAntiReplay`) se aplicaron sin errores en la base de desarrollo.

**Estado al cerrar la entrega 2**: 37 suites / 403 tests verdes, typecheck y build limpios en backend y frontend, working tree limpio. La entrega **no** está mergeada, pusheada ni desplegada (S3, decisión del usuario). La entrega 1 sigue en la misma rama, sin mergear.

### L8 — 2026-11-20 — cambio de requisito: el CRUD de usuarios reemplaza a las invitaciones

El usuario cambió el enfoque del alta del equipo (tracker `odd/tasks/usuarios-del-negocio.md`): el dueño **crea la cuenta** en un CRUD de usuarios del panel, con la contraseña **escrita a mano o generada**, y le **manda las credenciales por correo**. El flujo de invitaciones (tabla `invitations`, `POST /auth/invitations`, `POST /auth/invitations/accept` y las pantallas correspondientes) **se borra**.

**Qué NO se reescribe acá**: los specs de este tracker se dejan como están; esta anotación dice qué cambió y por qué.

**Lo que cambia en este tracker**: la mención a las invitaciones como ejemplo del patrón de "consumo único con `UPDATE ... WHERE usedAt IS NULL`" queda sin objeto: la tabla `invitations` se borra. El patrón en sí sigue vigente para el reset de contraseña y la verificación de correo.

**Lo que NO cambia**: el 2FA tal como se entregó: el challenge de un solo uso, la ventana de cinco minutos, el anti-replay y el resto.
