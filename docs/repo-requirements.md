# Repo Requirements — clones-and-runs OSS package

> **Purpose:** define WHAT the open-source repo must contain so a stranger can
> `git clone`, set a `.env`, `docker compose up`, and have a working self-hosted email sender.
> This document specifies **requirements**, not the final files. The build phase produces the
> actual `README.md`, `.env.example`, `docker-compose.yml`, `LICENSE`, `CONTRIBUTING.md`.
>
> Stack: Node + Next.js (panel + API in one project) + Postgres. Sending via generic SMTP. MIT.

---

## 1. `README.md` — required sections (in order)

1. **Project name + one-liner** — "Open-source, self-hosted email-marketing sender (disparador).
   Bring your own SMTP." + a badge row (license MIT, build, docker pulls placeholder).
2. **What it is / what it isn't** — self-hosted bulk email for lists you own; **not** a hosted
   SaaS, not an SMTP relay/MTA (you bring Gmail/Brevo/Mailgun/SES via SMTP).
3. **Features** — bullet list mirroring v1 scope: contacts & lists + CSV import; template editor +
   campaigns with scheduling & send-to-a-list; mandatory unsubscribe + open/click tracking; send
   queue with rate limit + retry; mandatory admin login.
4. **Screenshots** — a placeholder section (`docs/screenshots/*.png`, "coming soon" note) with
   markdown image slots for Dashboard, Campaign editor, Report.
5. **Quickstart (Docker)** — the golden path, copy-pasteable:
   ```bash
   git clone <repo> && cd mail-marketing
   cp .env.example .env      # then edit SMTP + APP_URL + admin creds
   docker compose up -d      # app + postgres, runs migrations on boot
   # open http://localhost:3000 and log in with ADMIN_EMAIL / ADMIN_PASSWORD
   ```
   Must state that migrations + first-admin bootstrap run automatically on first boot.
6. **Local development (without Docker)** — `npm install`, run local Postgres, `npm run migrate`,
   `npm run dev`; Node version requirement (e.g. Node ≥ 20).
7. **Configuration (env vars)** — table of every var, mirroring `.env.example` (§2). Link to the
   SMTP-setup subsection.
8. **SMTP setup** — a subsection **per provider** with exact host/port/security values:
   - **Gmail** — `smtp.gmail.com:587` STARTTLS, requires an **App Password** (not the account
     password); note 2FA + daily send caps.
   - **Brevo (Sendinblue)** — `smtp-relay.brevo.com:587` STARTTLS, SMTP key as password.
   - **Mailgun** — `smtp.mailgun.org:587` STARTTLS, `postmaster@your-domain` + SMTP password.
   - **Amazon SES** — `email-smtp.<region>.amazonaws.com:587` STARTTLS (or 465 SSL), SES SMTP
     credentials (distinct from AWS keys); note sandbox mode / verified-identity caveat.
9. **How sending works** — brief: queue, rate limit (`SEND_RATE_PER_MINUTE`), retry/backoff, and
   the tracking/unsubscribe link model (needs correct `APP_URL`).
10. **Deployment notes** — reverse proxy + TLS for `APP_URL`, persisting the Postgres volume,
    backups.
11. **Roadmap** — short: v2 double opt-in, segments, bounce-inbox parsing, multi-user roles.
12. **Contributing** — link to `CONTRIBUTING.md`.
13. **License** — "MIT © contributors", link to `LICENSE`.

---

## 2. `.env.example` — full var list (example values + inline comments)

Must be committed with safe placeholder values and a comment per var. Required contents:

```dotenv
# ---------- App ----------
NODE_ENV=production
# Public base URL of THIS installation, no trailing slash. Used to build tracking
# pixel, click-redirect, and unsubscribe links that go into every email. MUST be the
# real externally reachable URL or links will break.
APP_URL=http://localhost:3000
PORT=3000

# ---------- Database ----------
# Postgres connection string. In docker-compose this points at the `db` service.
DATABASE_URL=postgres://mailer:mailer@db:5432/mailmarketing

# ---------- Auth / sessions ----------
# Secret used to sign session cookies / JWT. Generate a long random string:
#   openssl rand -hex 32
SESSION_SECRET=change-me-to-a-long-random-string

# First-run admin bootstrap. On first boot, if no users exist, an admin is created
# from these. Change the password immediately after first login.
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=change-me-now

# ---------- SMTP (outbound mail) ----------
# These SEED the smtp_settings row on first boot and override it on every boot.
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-address@gmail.com
SMTP_PASS=your-app-password
# Connection security: one of none | starttls | ssl
#   starttls -> port 587 (typical), ssl -> port 465, none -> port 25
SMTP_SECURE=starttls
# Default From shown on outgoing campaign emails (can be overridden per campaign).
SMTP_FROM_NAME=My Newsletter
SMTP_FROM_EMAIL=your-address@gmail.com

# ---------- Send queue ----------
# Max emails dispatched per minute (protects your SMTP provider's rate limits).
SEND_RATE_PER_MINUTE=60
# Max delivery attempts per recipient before marking the send `failed`.
SEND_MAX_ATTEMPTS=3
# Base backoff seconds between retries (exponential: base * 2^attempt).
SEND_RETRY_BACKOFF_SECONDS=60
# SMTP connection pool size.
SMTP_MAX_CONNECTIONS=2
```

Requirements on `.env.example`:
- **Never** commit a real `.env`; add it to `.gitignore`. `.env.example` holds only placeholders.
- Every var has a comment explaining purpose and the allowed values for enums (`SMTP_SECURE`).
- `SMTP_SECURE` values are the locked set `{none, starttls, ssl}` matching
  `smtp_settings.security` in the data contract.

---

## 3. `docker-compose.yml` — requirements

- **Services:**
  - `app` — the Next.js app (build from local `Dockerfile`). Depends on `db` **with a healthcheck
    condition** so it starts only after Postgres is ready. Runs DB migrations + admin bootstrap on
    entrypoint, then starts the server (and the send-queue worker — either in-process or as a
    second command). Reads all env from `.env` (`env_file: .env`).
  - `db` — official `postgres:16` (pinned). Env: `POSTGRES_USER`, `POSTGRES_PASSWORD`,
    `POSTGRES_DB` consistent with `DATABASE_URL`.
- **Ports:** `app` maps `${PORT}:3000` (default `3000:3000`). `db` **not** exposed to host by
  default (internal network only); optionally documented commented-out `5432:5432` for debugging.
- **Volumes:** named volume `pgdata:/var/lib/postgresql/data` so data survives restarts. (Optional
  `uploads` volume if media uploads land on disk.)
- **Healthcheck:** on `db` use `pg_isready -U $POSTGRES_USER`; interval ~5s, retries ~5. `app`
  should also expose a `/api/health` endpoint and (optionally) its own healthcheck.
- **restart:** `unless-stopped` on both.
- **networks:** default bridge is fine (single compose file); `app`→`db` by service name.
- Must work with **zero manual steps** after `cp .env.example .env` + editing SMTP/APP_URL/admin.

---

## 4. `LICENSE` — MIT

- Standard MIT license text, current year, copyright line "The mail-marketing contributors"
  (or owner's chosen name). No modifications to the OSI MIT wording.

---

## 5. `CONTRIBUTING.md` — outline

1. **Welcome / Code of Conduct** — link to `CODE_OF_CONDUCT.md` (Contributor Covenant).
2. **Ways to contribute** — bugs, features, docs, translations.
3. **Dev setup** — link to README local-dev; Node version; `npm install`; running Postgres;
   `npm run migrate`; `npm run dev`.
4. **Project layout** — one-paragraph map (Next.js app dir, API routes, DB migrations, queue
   worker) so newcomers orient fast.
5. **Branching & commits** — branch from `main`, Conventional Commits, one logical change per PR.
6. **Tests & linting** — `npm test`, `npm run lint`, `npm run typecheck` must pass before PR.
7. **Migrations** — how to add a DB migration; never edit a shipped migration.
8. **Pull-request checklist** — description, linked issue, tests, docs updated, `.env.example`
   updated if new env var added.
9. **Reporting security issues** — private disclosure address, do not open public issues for vulns.
10. **License of contributions** — contributions are MIT-licensed.

---

## 6. Also-required repo hygiene files (noted for completeness)

- `.gitignore` — `node_modules`, `.env`, `.next`, build output, local uploads.
- `.dockerignore` — mirror of above so build context stays small.
- `Dockerfile` — multi-stage Node build producing the production `app` image.
- `CODE_OF_CONDUCT.md` — Contributor Covenant.
- `docs/screenshots/` — placeholder dir referenced by the README.
