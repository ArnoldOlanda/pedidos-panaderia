# Feature: mail-provider-mailtrap

> **Estado al abrir**: trackeando, rama `feat/mail-provider-mailtrap` desde `main@660dfe5`. Entrega única: el proveedor de mail pasa a ser configurable entre **consola**, **SMTP (Mailtrap)** y **Resend**, con la arquitectura de puerto y adapters que ya existe, apoyada en el módulo community `@nestjs-modules/mailer`.

Agrega Mailtrap como proveedor de correo para desarrollo y pre-producción, deja la consola como proveedor de desarrollo y mantiene Resend como proveedor de producción, sin tocar los flujos de correo (reset de contraseña, credenciales del equipo, verificación de cuenta).

## Por qué

El correo transaccional hoy tiene un solo proveedor real (Resend, por API HTTP) y un modo de desarrollo que escribe el mensaje en el log del servidor. En desarrollo no hay forma de ver el correo como lo ve el usuario: hay que leer el log. Mailtrap da un buzón de pruebas con las credenciales SMTP del sandbox, y a la vez sirve de proveedor real cuando haga falta.

La decisión de arquitectura la fijó el usuario: *clean architecture con adapter pattern*, y pidió que se siga lo que recomienda la documentación de Nest. Se evaluaron tres paquetes y se eligió el community:

| Paquete | Veredicto |
|---|---|
| `@nestjs/mail` (oficial, `0.0.2`) | Peer deps de **NestJS 11–12**: no instala en nuestro NestJS 10. Además su API es de mails HTML con clases `Mailable` (obligaría a reescribir los tres correos de texto plano). |
| `@nestjs-modules/mailer` (community) | **Elegido.** Creado en 2020, `4.0.0` (2026-10-23), MIT. La **v3.0.2** soporta NestJS 7–12 → entra en nuestro NestJS 10. La v4 exige NestJS 11–12. |
| Transports propios con `nodemailer` | Funciona, pero es reinventar lo que el paquete ya da (transports nombrados, módulo con DI, módulo de tests). |

## Specs

- **S1 — Quitar `OWNER_NAME`**: *"cual es el uso real que se le da a la env variable OWNER_NAME? realmente nos sirve?"* → *"si quitemoslo"*. La variable se borra del bootstrap del dueño, del schema de env, del `.env.example` y de los README. El nombre inicial de la cuenta es `"Dueño"` y el dueño lo renombra desde el panel.
- **S2 — El encargo de mail**: *"luego defineme un plan para manejar variables de entorno de mail para usar mailtrap, aparte de consola y resend en produccion, consideremos usar clean architecture con adapter pattern"*. Tres proveedores: consola (desarrollo), SMTP/Mailtrap (desarrollo y pre-producción), Resend (producción). El provider se elige por variable de entorno y la app **no arranca** con una configuración inválida.
- **S3 — Las credenciales son SMTP**: *"pero en mailtrap se manejan estas variables, no se de donde me sacas inbox id o api token"* (captura de la pantalla de credenciales del Email Sandbox: host `sandbox.smtp.mailtrap.io`, puerto 25/465/587/2525, usuario, password, auth PLAIN/LOGIN/CRAM-MD5, TLS opcional con STARTTLS). El camino es **SMTP**: no hay `inbox id` ni `api token` (esos son de la API HTTP de Mailtrap, que no es la vía elegida).
- **S4 — Nodemailer**: *"y para el envio no estamos usando nodemailer?"*. En el repo no lo hay: el correo sale por `fetch` crudo contra la API HTTP de Resend (`src/modules/mail/resend.mailer.ts`). Nodemailer entra como dependencia del módulo community, no como algo que ya se usara.
- **S5 — Seguir la documentación de Nest**: *"no seria mejor usar lo que recomienda la docu? https://docs.nestjs.com/application/mail"*. La doc define el patrón a seguir: un transporte inyectable, seleccionado por variable de entorno, que falla al arrancar nombrando la variable que falta.
- **S6 — El módulo community**: *"uhmmm puede que sea muy nuevo, y que me dices de este modulo de la comunidad?: https://www.npmjs.com/package/@nestjs-modules/mailer"*. Se adoptó `@nestjs-modules/mailer@3.0.2` (compatible con NestJS 10) + `nodemailer`.
- **S7 — La authorization**: *"dale"*. Se implementa el plan aprobado.

## Reglas de configuración (una sola fuente de verdad)

1. `MAILER_PROVIDER` ∈ `log` | `smtp` | `resend`. El valor legado `none` se acepta como alias de `log`.
2. `MAILER_PROVIDER` desconocido → error al arrancar, nombrando los valores válidos.
3. `log` (o `none`) con `NODE_ENV=production` → error al arrancar (los tokens de reset y las credenciales del equipo quedarían en el log del servidor).
4. Sin `MAILER_PROVIDER` en producción → error al arrancar.
5. `smtp` sin `SMTP_URL` → error al arrancar.
6. `resend` sin `RESEND_API_KEY` → error al arrancar.
7. `SMTP_URL` con formato `smtp://user:password@host:port` (o `smtps://`, que activa TLS implícito). Sin usuario, sin password o sin host → error al arrancar.

## Tareas

- [x] **T1** — Quitar `OWNER_NAME`: schema de env, `validate-env`, `OwnerEnv`, seed, spec del bootstrap, `.env.example` y los dos README — Spec: S1 — route: inline — commit: pendiente
- [ ] **T2** — Config de mail: `src/config/mail.config.ts` con `resolveMailConfig()` (puro, con las 7 reglas), integración en `validate-env` (fase de mail, agregada a los issues de env y de base), `SMTP_URL` y el enum de `MAILER_PROVIDER` en `env.schema.ts`. RED primero: un test por regla — Spec: S2, S3, S5, S7 — route: inline
- [ ] **T3** — Dependencias: `@nestjs-modules/mailer@3.0.2` + `nodemailer` (+ `@types/nodemailer` de dev) y adapter SMTP (`SmtpMailer`) sobre `MailerService`, con el `from` por defecto — Spec: S3, S4, S6 — route: inline
- [ ] **T4** — Wiring: `MailModule` registra el transport elegido por env y expone el token `MAILER` según el provider (`log` → `LogMailer` con el mensaje en el log, `smtp` → `SmtpMailer`, `resend` → `ResendMailer` sin cambios). El puerto `Mailer` y los tres servicios que lo inyectan no cambian — Spec: S2, S5, S7 — route: inline
- [ ] **T5** — Docs: `.env.example`, README raíz (tabla de variables de Railway) y `pedidos-api/README.md` con la nueva variable, sus reglas y el ejemplo de Mailtrap — Spec: S2, S3, S7 — route: inline
- [ ] **T6** — Verificación: suite completa del API, `tsc --noEmit`, y **differential check** del contrato que consume el deploy (`MAILER_PROVIDER=none` y `=resend`) contra el código base — Spec: S2, S7 — route: inline

## Log

### L1 — 2026-11-27 — pedido del usuario (verbatim)

> "cual es el uso real que se le da a la env variable OWNER_NAME? realmente nos sirve?"

### L2 — 2026-11-27 — decisión del usuario sobre `OWNER_NAME` (verbatim)

> "si quitemoslo, y luego defineme un plan para manejar variables de entorno de mail para usar mailtrap, aparte de consola y resend en produccion, consideremos usar clean architecture con adapter pattern"

### L3 — 2026-11-27 — corrección sobre las credenciales de Mailtrap (verbatim)

> "pero en mailtrap se manejan estas variables, no se de donde me sacas inbox id o api token"

Captura adjunta: credenciales SMTP del Email Sandbox (`sandbox.smtp.mailtrap.io`, puertos 25/465/587/2525, usuario, password, auth PLAIN/LOGIN/CRAM-MD5, TLS opcional con STARTTLS en todos los puertos).

### L4 — 2026-11-27 — pregunta sobre nodemailer (verbatim)

> "y para el envio no estamos usando nodemailer?"

### L5 — 2026-11-27 — propuesta de seguir la documentación de Nest (verbatim)

> "no seria mejor usar lo que recomienda la docu? https://docs.nestjs.com/application/mail"

### L6 — 2026-11-27 — propuesta del módulo community (verbatim)

> "uhmmm puede que sea muy nuevo, y que me dices de este modulo de la comunidad?: https://www.npmjs.com/package/@nestjs-modules/mailer"

### L7 — 2026-11-27 — autorización (verbatim)

> "dale"

### L8 — 2026-11-27 — investigación: por qué `@nestjs-modules/mailer` y no el oficial

| Paquete | Datos verificados | Veredicto |
|---|---|---|
| `@nestjs/mail` | `0.0.2` (creado 2026-09-29); peer deps `@nestjs/core`/`@nestjs/common` `^11 \|\| ^12`; `engines.node >=20.19.0`; API de mails HTML con clases `Mailable` | No entra en NestJS 10 |
| `@nestjs-modules/mailer` | Creado 2020-02-25; `latest` 4.0.0 (2026-10-23); MIT; **v3.0.2 (2026-10-04) soporta NestJS 7–12**; v4 exige 11–12 | **Elegido (v3.0.2)** |

API de `v3.0.2` verificada descomprimiendo el tarball y leyendo los `.d.ts`:

- `MailerOptions.transport`: cualquier transport de nodemailer (`SMTPTransport`, `SMTPPool`, `Sendmail`, `Stream`, `JSON`, `SES`) o una instancia.
- `MailerOptions.transports: { [name]: TransportType }`: **transports nombrados**.
- `MailerService.sendMail(options)`: acepta `to`, `subject`, `text` (texto plano) y `html`.
- `MailerTestModule.register()` para tests; `MailerHealthIndicator`; eventos; cola (BullMQ); plantillas con adaptadores opcionales.
- **Lo que v3 no tiene** (es de v4): transports HTTP sin dependencias (`ResendTransport`), `LogTransport`/`FileTransport`, `TestMailbox`, failover, retries por default y errores tipados con flag `permanent`.

### L9 — 2026-11-27 — decisiones de implementación

1. **Resend queda como está**: sigue por su API HTTP con `fetch` (`ResendMailer`). En v3 no hay transport HTTP nativo de Resend, y pasarlo a SMTP cambiaría el camino de correo de producción sin que nadie lo pidiera. Cuando el repo suba a NestJS 11/12 y el módulo a v4, se puede migrar a `ResendTransport` nativo sin tocar los flujos.
2. **Una sola variable de provider**: se conserva `MAILER_PROVIDER` (la que ya está en Railway y en el `.env.example`) con los valores `log | smtp | resend`, y `none` queda como alias de `log`. No se agrega `MAIL_TRANSPORT`: dos variables para lo mismo son dos fuentes de verdad.
3. **Mailtrap entra por `SMTP_URL`**, no por variables sueltas: una sola variable con formato de URL (`smtp://user:password@host:port`), que es el formato que usa la propia documentación de Nest. El sandbox y el envío real se distinguen por el host (`sandbox.smtp.mailtrap.io` / `live.smtp.mailtrap.io`), no por el nombre del provider.
4. **El puerto `Mailer` no se toca**: los tres servicios que lo inyectan (`auth.service.ts`, `users.service.ts`, `email-verification.service.ts`) y los specs que mockean `{ send: jest.fn() }` quedan igual. Lo que cambia es quién implementa el puerto en cada provider.
5. **La validación de mail vive en la capa de config** (`src/config/mail.config.ts`, función pura), y se integra en `validate-env` como una fase más, al lado de la de base de datos: la app falla al arrancar con todos los problemas juntos y con el mismo formato de error. La factory del módulo pasa a ser total.

### L10 — 2026-11-27 — deuda conocida (no bloqueante)

Los correos se envían **dentro del request** (reset, credenciales, verificación). Tanto la documentación de Nest como la del módulo community recomiendan un outbox transaccional (`@nestjs/outbox`) con reintentos, idempotencia y dead letters. Queda fuera de este tracker.
