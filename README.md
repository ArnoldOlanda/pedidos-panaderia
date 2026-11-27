# pedidos-panaderia

PWA for a bakery/pastry course: daily catalog, time-windowed orders, and push notifications.

## Repository layout

```
pedidos-api/   # NestJS 10 backend (TypeScript strict)
pedidos-web/    # Vite + React frontend (PWA)
odd/tasks/     # Organic Driven Development task tracker
```

## Quick start

### Backend (`pedidos-api`)

```bash
cd pedidos-api
cp .env.example .env       # fill in values
npm install
npm run start:dev          # http://localhost:3000  (health: /api/health)
```

### Frontend (`pedidos-web`)

Vite + React + TypeScript + Tailwind scaffold. See [`pedidos-web/README.md`](./pedidos-web/README.md) for install / dev / build / proxy instructions (`VITE_API_PROXY_TARGET`).

## Deploy

Production is **one Railway service**. `pedidos-api` answers `/api/*` and also
serves the built SPA from `pedidos-web`, so there is no second frontend host.
The build is declared in [`railpack.json`](./railpack.json) at the repo root.

The repository is hosted at `github.com/ArnoldOlanda/pedidos-panaderia`, and
Railway builds from it on every push to `main`.

### 1. Create the project

1. **New Project → Deploy from GitHub repo**, pick this repository.
2. **Add the `Postgres` plugin** to the same project.
3. Leave **Root Directory** at `/`. Setting it would make Railway build from a
   subdirectory and miss the second `package.json`.

### 2. Environment variables

| Variable | Value | Notes |
|---|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | Railway reference variable, resolved from the Postgres plugin in the same project. It points at the private network, so no TLS is involved. |
| `JWT_SECRET` | `openssl rand -hex 32` | minimum 16 characters |
| `VAPID_SUBJECT` | `mailto:you@example.com` | |
| `VAPID_PUBLIC_KEY` | `npx web-push generate-vapid-keys` | never commit the private key |
| `VAPID_PRIVATE_KEY` | same command | |
| `WEB_ORIGIN` | `https://pedidos-panaderia-production.up.railway.app` | same origin as the API now, so CORS does not apply to it |
| `NODE_ENV` | `production` | |
| `TZ` | `America/Lima` | **required**, see below |
| `PORT` | injected by Railway | do not set |
| `TWO_FACTOR_ENCRYPTION_KEY` | `openssl rand -base64 32` | encrypts the second factor (TOTP). Optional to boot, mandatory to activate it, and **never rotate it** |
| `MAILER_PROVIDER` | `resend` | `log` writes the mail to the server log, `smtp` hands it to an SMTP server, `resend` sends it through the Resend API. **Required in production**: with `log` the application refuses to start |
| `RESEND_API_KEY` | `re_...` | only when `MAILER_PROVIDER=resend` |
| `MAIL_FROM` | `Pedidos <noreply@example.com>` | the sender of the transactional mail |
| `SMTP_URL` | `smtp://user:password@host:port` | only when `MAILER_PROVIDER=smtp` |

`TZ` is not optional. `products.closesAt` is a `timestamp without time zone`:
Node parses it using the process timezone and compares it against the current
time. Railway runs UTC by default, which shifts every closing time by five
hours and lets products close early or late. The durable fix is migrating the
column to `timestamptz`, which is a separate change.

### 4. Pre-deploy Command

Settings → Deploy → **Pre-deploy Command**:

```bash
cd pedidos-api && node dist/database/migrate.js && node dist/database/seeds/seed.js
```

It runs before the new version starts receiving traffic. Two details matter:
the `cd`, because commands run from the app root and the compiled files live in
`pedidos-api/dist`; and the compiled runner, because the runtime image carries
production dependencies only — there is no `ts-node` and no `src/` tree there.
The seed is idempotent and safe to re-run.

### 5. Health check

Settings → Deploy → **Healthcheck Path**: `/api/health`.

This lives in the service settings rather than in `railpack.json` because the
Railpack schema has no key for it — `deploy` accepts only `startCommand`,
`variables`, `paths`, `inputs`, `base` and `aptPackages`.

### 6. Verify the first deploy

```bash
curl https://<your-domain>/api/health        # JSON, no auth
```

Then in a browser: `/` renders the catalog, a deep link such as `/catalog`
returns the SPA instead of a 404, and you can sign in with the owner
account (email and password).

### Why `railpack.json` and not `railway.json`

Railway's Config as Code (`railway.json` / `railway.toml`) is deprecated: it is
only honoured for legacy services until 2026-12-01, and `NIXPACKS` is no longer
a valid `build.builder` at all. `railpack.json` is the builder's own
configuration format and carries no such deadline.

### Two build constraints that are easy to break

Both cost a failed deploy before they were understood.

**The repository root needs a `package.json`.** Railpack's node provider
initialises from a manifest at the build root, and this repo has two projects
in subdirectories with no workspaces. Without a root manifest the provider
never comes up:

```
Failed to initialize provider `node`: error reading root package.json:
open .../snapshot-target-unpack/package.json: no such file or directory
```

The root `package.json` and `package-lock.json` exist for that reason alone.
The root manifest holds no dependencies; the two projects keep their own.

**`steps` in `railpack.json` is a dependency graph, not a list of phases.** A
step without an `inputs` edge has no ordering guarantee, so `install` and
`build` ran a millisecond apart and the build hit files that did not exist yet.
The edges are explicit: `install` → `build` → `deploy`.

### Troubleshooting

| Symptom | Cause |
|---|---|
| Build fails with "Failed to initialize provider `node`" | the root `package.json` is missing or was deleted |
| Build fails with ENOENT on a subproject manifest | the `build` step lost its `inputs` edge to `install` |
| Blank page, API works | `pedidos-api/public/` never made it into the image; check the build log for the `prebuild` copy step |
| "Cannot find module .../migrate.js" | the Pre-deploy Command is missing the `cd pedidos-api` |
| Products close at the wrong hour | `TZ` is unset |
| App boots but every request 500s | `WEB_ORIGIN` does not match the deployed origin |

## Tooling

- Node 20+
- npm 10+
- Git (Conventional Commits)

## Accounts and access

The login is an **email and a password**, and the password is hashed with
argon2id. There is no public sign-up: `/register` was removed and answers
404.

**The first account is the owner, and the seed creates it.** The credentials
come from the environment, never from the repository:

```
OWNER_EMAIL=you@example.com
OWNER_PASSWORD=a-long-password-of-your-own
```

Set `OWNER_EMAIL` and `OWNER_PASSWORD` **before the first deploy**: the seed
runs on every release (it is part of the Pre-deploy Command), so the account
exists as soon as the variables are there. The seed is idempotent and it
never resets the password of an account that already exists.

**The staff joins by invitation.** The owner invites an employee from the
"invitaciones" screen; the invited person sets their password through the
link of the invitation email. There is no other way in.

**The legacy accounts are deactivated.** The course-era users (DNI
`11111111` and `33333333`) were published in this repository, so they are
compromised by definition: the migration deactivated them, they cannot log
in and they must not be used. The rows are still there with their order
history; a later cleanup can delete them.

The deployment runbook is in
[`pedidos-api/README.md`](./pedidos-api/README.md).
