<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://coveralls.io/github/nestjs/nest?branch=master" target="_blank"><img src="https://coveralls.io/repos/github/nestjs/nest/badge.svg?branch=master#9" alt="Coverage" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

## Web Push setup

Push notifications use VAPID. Generate a keypair once per environment:

```bash
npx web-push generate-vapid-keys
```

Copy the printed `publicKey` and `privateKey` into your `.env`:

```
VAPID_PUBLIC_KEY=<publicKey>
VAPID_PRIVATE_KEY=<privateKey>
VAPID_SUBJECT=mailto:admin@example.com
```

Clients subscribe via `POST /api/push/subscribe`; the browser will request this public key. Never commit the private key.

## Authentication and deployment

The login is an email and a password hashed with argon2id. The credential of
the course era (a DNI of eight digits) is gone: there is no public sign-up,
the staff joins by invitation and the only account the seed creates is the
owner.

### The first account: the owner

**There is no account to log in with until the owner is created.** The seed
is what creates it, and it reads the account from the environment:

```
OWNER_EMAIL=you@example.com
OWNER_PASSWORD=a-long-password-of-your-own
```

Set `OWNER_EMAIL` and `OWNER_PASSWORD` **before the first deploy**: the seed
runs on every release (it is part of the Pre-deploy Command), so the account
exists as soon as the variables are there. The seed is idempotent: if the
owner already exists, nothing is changed — the password of an existing
account is never reset by a deploy. Without those variables the seed creates
nobody and says so in the log.

If the email already belongs to an account that is **not** the owner (an
employee that was invited earlier), the seed creates nothing and says so:
the business would end up without an owner, and nobody could invite one.
Use a different `OWNER_EMAIL`, or change the role of that account to
`OWNER`. The seed never promotes an account on its own.

The password is hashed with argon2id, the same way the login verifies it, and
it is never written in clear.

### Transactional mail

The password reset, the credentials of the team and the verification of the
account leave the application through the provider that the environment
chooses:

| `MAILER_PROVIDER` | What it does | What it needs |
|---|---|---|
| `log` | writes the message to the server log | nothing (the default in development) |
| `smtp` | hands the message to an SMTP server (the Mailtrap sandbox, or a real one) | `SMTP_URL` |
| `resend` | sends it through the Resend API | `RESEND_API_KEY` |

`none` is the name `log` had before, and it is still accepted.

**Production with Resend:**

```
MAILER_PROVIDER=resend
RESEND_API_KEY=re_...
MAIL_FROM=Pedidos <noreply@example.com>
```

**Development with the Mailtrap sandbox** (the messages are captured in the
Mailtrap inbox; they never reach a real address):

```
MAILER_PROVIDER=smtp
SMTP_URL=smtp://<user>:<password>@sandbox.smtp.mailtrap.io:2525
MAIL_FROM=Pedidos <noreply@example.com>
```

`SMTP_URL` carries the host, the port, the user and the password in one
variable: `smtp://user:password@host:port`. With `smtps://` the connection
starts with the TLS already on (port 465 by default; `smtp://` uses 587).

With `MAILER_PROVIDER=log` (the default in development) the message is
written to the server log instead of being sent. That is a secret in the log:
the reset and the invitation links are credentials. **Never run that mode in
production** — a log is read by far more people than the application.

Since T8 that is not only a rule but a **refusal**: in production the
application does not start with the log provider (or without a
provider), and a provider name that does not exist is a configuration error
instead of a silent fallback. The deploy fails loudly instead of writing
credentials to the log. The rules live in one place,
[`src/config/mail.config.ts`](./src/config/mail.config.ts).

### Rotating `JWT_SECRET`

Rotating `JWT_SECRET` invalidates **every session at once**: everybody has
to sign in again. It is also the way to cut off a token that may be
compromised. The sessions can also be revoked one by one, from the "mis
sesiones" screen, without waiting for the token to expire.

### One origin, one cookie

The session cookie is `SameSite=lax`, so the SPA and the API have to be the
**same origin**. That is the case today: the API serves the built SPA from
its own `public/` directory.

If the frontend ever moves to another domain (the original plan was Netlify
+ Railway), the cookie stops travelling with the requests and the login
loops: the SPA calls `/auth/me`, the API answers "anonymous" because it
never receives the cookie, and the frontend keeps redirecting to the login
screen. Moving the frontend to its own host means changing the cookie to
`SameSite=none; Secure` (and therefore the CSRF posture) in the same change.

### Security headers

The API sends `helmet`'s headers and an explicit Content Security Policy:
`default-src 'self'`, `script-src 'self'`, `style-src 'self' 'unsafe-inline'`
(React and Radix set inline style attributes at runtime), `img-src 'self'
data:`, `font-src 'self' data:`, `connect-src 'self'`, `object-src 'none'`,
`frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`.

`Strict-Transport-Security` is only sent in production: its default value
would pin `http://localhost` to https and break the local development.

The policy assumes the built SPA has **no inline script and no inline style
block**. If the frontend ever adds one, the browser will block it and the
page will stay blank: fix the bundle, do not loosen the policy.

### The audit trail

The authentication events are written to the `auth_audit_log` table:
`login.success`, `login.failure`, `logout`, `logout_all`,
`password_reset.requested`, `password_reset.completed`, `invitation.created`,
`invitation.accepted` and `session.revoked`. The table has no foreign key to
`users` on purpose: an event has to survive the deletion of the account it
talks about. A password, a hash or a token never reaches it.

**The table grows without bound, and that is still open.** Every attempt to
sign in writes a row, including the failed ones, so an attacker that tries
to log in can fill the table with rows nobody reads. The table needs a
retention policy — for example, keeping the last 90 days and deleting the
rest with a scheduled job — but no such job exists yet. Until there is one,
watch the size of `auth_audit_log` and delete the old rows by hand if it
grows too much.

### One reverse proxy, and only one

The application sets `trust proxy = 1` (`src/main.ts`), which assumes there
is exactly **one** reverse proxy in front of it: the Railway one. That is
what makes the per-address rate limit see the real client address instead
of the address of the proxy.

**If the service is ever exposed directly**, that assumption breaks: the
per-address limit of the credential routes can be spoofed with the
`X-Forwarded-For` header, and a brute force would no longer be slowed down.
Keep the proxy in front, or make `trust proxy` match the real number of
proxies (and never `true`, which trusts any header from anybody).

### Migrations

The audit trail lives in the migration
`1700000009000-AuthAuditLog.ts`. It is applied with the rest:
```bash
npm run migration:run      # from a source checkout
node dist/database/migrate.js   # in the deploy image
```

### The legacy accounts

The course-era accounts (DNI `11111111` and `33333333`) were published in
the repository, so they are compromised by definition. The migration
deactivated them: they cannot log in and they must not be used. The rows are
still there with their order history; a later cleanup can delete them.


### The second factor (TOTP)

The login has an **optional** second factor: the user can turn it on from
the "Verificación en dos pasos" screen, and from then on the login asks for
the six-digit code of an authenticator app (Google Authenticator, Aegis,
1Password, and the rest).

**The secret is encrypted, never stored in clear.** A TOTP secret cannot be
hashed the way a password is: verifying a code needs it readable. It is
encrypted with AES-256-GCM, and the key of the encryption comes from the
environment:

```
TWO_FACTOR_ENCRYPTION_KEY=<32 bytes in base64>
```

Generate it with `openssl rand -base64 32`.

**The variable is optional at boot and mandatory to activate the second
factor.** A deployment without it starts normally and the accounts without
a second factor keep working; what fails is `POST /auth/2fa/setup`, which
answers with a clear message ("La verificación en dos pasos no está
configurada en este servidor") instead of quietly letting anybody in.

**Set it before the first user turns the second factor on, and never rotate
it.** The key decrypts the stored secret: rotating it leaves every account
with the second factor active unable to log in (the code check fails), and
the only way back is the password reset, which turns the second factor off.
If the key is lost, the same thing happens.

**The endpoints** (all under `/api`):

| Route | Session | What it does |
|---|---|---|
| `POST /auth/login` | no | Answers `{ mfaRequired: true, challengeToken }` when the account has the second factor active, instead of opening the session. |
| `POST /auth/2fa/verify` | no | Body `{ challengeToken, code }`. Opens the session and consumes the challenge. It carries the strict rate limit of the credential routes. |
| `GET /auth/2fa` | yes | `{ enabled }`: whether the second factor of the account is active. |
| `POST /auth/2fa/setup` | yes | Generates a secret and returns it, once, with the `otpauth://` URI. It does not activate anything yet. |
| `POST /auth/2fa/enable` | yes | Body `{ code, password }`. Activates the second factor once the code matches. The password is required: a stolen session must not be able to attach a secret of its own. |
| `POST /auth/2fa/disable` | yes | Body `{ password }`. Turns it off. The password is required, so a stolen session is not enough. |

**A code of the app is single-use.** The server remembers the last step of
the TOTP that it accepted for the account (`users.twoFactorLastStep`) and
claims it with a conditional update, so a code that was intercepted cannot
be used twice inside its thirty seconds of validity, not even in parallel.
A person whose phone clock runs ahead may have to wait for the next code
after correcting it.

**A challenge lives five minutes and is used once.** Only its hash is
stored, and it is consumed with a conditional update, so the same code
cannot open two sessions.

**A password reset turns the second factor off.** It is the way back in when
the phone is lost: whoever has the email can take the account, and that is
the same trust level as the reset itself.

The events of the second factor join the audit trail: `two_factor.setup`,
`two_factor.enabled`, `two_factor.disabled`, `two_factor.verified`,
`two_factor.failed` and `two_factor.challenge`. The last one records that a
password was accepted and the second factor is still pending, which is what
makes a brute force against the password of a protected account visible.

The schema of the second factor lives in the migration
`1700000010000-TwoFactorAuth.ts`, and the column that makes a code
single-use lives in `1700000011000-TwoFactorAntiReplay.ts`.
