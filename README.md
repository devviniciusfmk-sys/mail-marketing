# mail-marketing

**Open-source, self-hosted email marketing sender. Bring your own SMTP.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

---

## What it is / what it isn't

**mail-marketing** is a self-hosted app for sending bulk email to lists you own —
contacts, lists, templates, campaigns, scheduling, unsubscribe handling, and
open/click tracking — all behind a mandatory admin login. Reference DNA:
[Listmonk](https://listmonk.app) (structure) + Mailchimp (vocabulary).

- ✅ Self-hosted bulk email for **lists you own**.
- ❌ **Not** a hosted SaaS.
- ❌ **Not** an SMTP relay / MTA — **you bring the SMTP** (Gmail, Brevo, Mailgun,
  Amazon SES, …). This app connects to your provider and sends through it.

## Features

- **Contacts & lists** with CSV import.
- **Template editor** + **campaigns** with scheduling and send-to-a-list.
- **Mandatory unsubscribe** + **open/click tracking**.
- **Send queue** with per-minute rate limit + retry/backoff.
- **Mandatory admin login** (session cookie).

## Screenshots

| Dashboard | Campaign editor |
| --- | --- |
| ![Dashboard](docs/screenshots/final-dashboard.png) | ![Campaign editor](docs/screenshots/final-campaign-editor.png) |

## Quickstart (Docker)

The golden path — copy-pasteable:

```bash
git clone https://github.com/devviniciusfmk-sys/mail-marketing && cd mail-marketing
cp .env.example .env      # then edit SMTP + APP_URL + admin creds
docker compose up -d      # app + postgres + worker, runs migrations on boot
# open http://localhost:3000 and log in with ADMIN_EMAIL / ADMIN_PASSWORD
```

Database **migrations** and the **first-admin bootstrap** run automatically on
first boot (see `docker/entrypoint.sh`). The Postgres service starts first and the
app waits for its healthcheck before migrating.

> **The `worker` service is mandatory.** `docker compose up` starts it automatically
> alongside the app. If you omit it or it crashes, campaigns will enqueue
> `campaign_sends` rows but **nothing drains them — no emails are ever sent** and
> campaigns sit in `sending` state forever.

## Local development (without Docker)

For a local SMTP inbox without sending external email, set the admin password and
session secret in `.env`, then run
`docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build`.
Open the app on port 3000 and MailHog on `http://localhost:8025`.
The override selects the local database and unauthenticated MailHog transport;
use the base compose file with your own SMTP configuration for deployment.

Requires **Node ≥ 20** and a local PostgreSQL.

```bash
npm install
cp .env.example .env            # point DATABASE_URL at your local Postgres
npm run migrate                 # apply migrations (prisma migrate deploy)
npm run seed                    # create first admin + SMTP settings row
npm run dev                     # http://localhost:3000
```

> **The queue worker is mandatory — run it in a second terminal:**
>
> ```bash
> npm run worker    # terminal 2 — must stay running alongside `npm run dev`
> ```
>
> The worker (`src/lib/queue.ts`) polls the database every 5 seconds and drains the
> `campaign_sends` queue via your SMTP provider. **If you skip this step, campaigns
> will enqueue rows but no emails are ever sent** — campaigns sit in `sending` state
> forever with all sends stuck at `status=queued`.

To add a schema change during development: `npm run migrate:dev -- --name your_change`.

### Local email testing (MailHog)

To capture outgoing emails locally without hitting an external SMTP server, start
MailHog via the `dev` profile:

```bash
docker compose --profile dev up -d
```

- Inbox UI: **http://localhost:8025**
- In **Settings → SMTP**, set host `localhost` and port `1025` — no authentication required.

### Acceptance checks

Run `npm test`, `npm run typecheck` and `npm run lint` for regressions and static checks.
For a separate production-image acceptance stack (ports 3100, 18025 and 55433):

```bash
docker build -t mail-marketing:delivery .
docker compose -p mail-marketing-qa -f docker-compose.qa.yml up -d
node scripts/acceptance.mjs
docker compose -p mail-marketing-qa -f docker-compose.qa.yml stop worker
node --import tsx scripts/queue-acceptance.ts
docker compose -p mail-marketing-qa -f docker-compose.qa.yml start worker
```

The acceptance script checks authentication, CSV merge and invalid lists, SMTP
delivery through the worker, tracking, redirect rejection and unsubscribe.
The queue checks exercise concurrent claiming, hard bounce, transient retry,
suppression after enqueue and a rate of one message per minute across multiple ticks.
They require the QA worker stopped and restore its SMTP settings afterwards.
Both scripts remove only their own database fixtures. The QA stack uses local test credentials;
it is not a production deployment. Stop it with the same compose command and `down`.

Run one queue worker per installation: its sliding 60-second rate window reads the
SMTP setting saved in the UI. A restart resets this in-memory window. A permanent
recipient-address rejection (`5.1.1`, `5.1.2`, `5.1.3`, `5.1.6` or `5.1.10` on `RCPT TO`)
marks that contact bounced. A wrong password, a saved username with an empty password,
a `5xx` on `MAIL FROM`, sender status `5.1.7` or `5.1.8`, or a refusal of the sending
account pauses the campaign. An account refusal names the sender or the mailbox:
`550 Sender verify failed`, `550 Sender verification failed`, `550 5.7.1 Sender not allowed`,
`553 5.7.1 Sender is not allowed to send from this account`, `550 5.7.1 Sender rejected`,
and, on `RCPT TO` or at the end of `DATA`, `SendAsDenied` (including `SendAsDeniedException`),
`Sender address rejected`, `Sender denied`, `not allowed to send as`, `permissions to send as`,
an unverified sender (`Email address is not verified` when the listed address is not only
this recipient, `sender you used is not valid`, `does not match a verified Sender Identity`).
The send stays queued, its attempt count returns to the value from before that try, and the
SMTP text is stored on that row in `campaign_sends.last_error`. The worker does not try the
other contacts while the campaign is paused. The campaign pauses only for the recognized
authentication and sender failures listed above, not for every permanent error. A recognized
recipient-policy refusal does not pause and does not bounce: that send fails and the campaign
continues. That includes `Sender not allowed to send to this recipient`,
`Sender not allowed by recipient policy`, `Sender blocked by this recipient`,
`Sender blocked by recipient` and `Sender rejected by recipient's personal block list`.
An unknown address is also one recipient: a permanent `RCPT TO` of `5.1.1`, `5.1.2`,
`5.1.3`, `5.1.6` or `5.1.10` can mark that contact bounced. Any other `5xx` ends that send
immediately and leaves the contact enabled. A `5.7.1` that rejects the message, such as
spam, is one of those. The status code alone does not decide. Only a failure that allows
another try waits `SEND_RETRY_BACKOFF_SECONDS × 2^(attempt-1)`. The first wait is the base.
An exhausted `450` fails the send and does not bounce the contact.
Asynchronous provider bounce webhooks are not implemented.

## Configuration (env vars)

Mirrors [`.env.example`](./.env.example). See [SMTP setup](#smtp-setup) for
provider values.

| Var | Purpose |
| --- | --- |
| `NODE_ENV` | `production` / `development`. |
| `APP_URL` | Public base URL (no trailing slash). Used to build tracking + unsubscribe links — must be the real reachable URL. |
| `PORT` | Port the app listens on (default `3000`). |
| `DATABASE_URL` | Postgres connection string. |
| `SESSION_SECRET` | Secret signing session cookies (≥ 32 chars). `openssl rand -hex 32`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | First-run admin bootstrap (only if no users exist). |
| `SMTP_HOST` / `SMTP_PORT` | Your SMTP server host + port. |
| `SMTP_USER` / `SMTP_PASS` | SMTP credentials. |
| `SMTP_SECURE` | `none` \| `starttls` \| `ssl` (matches `smtp_settings.security`). |
| `SMTP_FROM_NAME` / `SMTP_FROM_EMAIL` | Default sender (overridable per campaign). |
| `SEND_RATE_PER_MINUTE` | Max emails dispatched per minute. |
| `SEND_MAX_ATTEMPTS` | Max delivery attempts before a send is `failed`. |
| `SEND_RETRY_BACKOFF_SECONDS` | Base backoff seconds (exponential). |
| `SMTP_MAX_CONNECTIONS` | SMTP connection pool size. |

The `SMTP_*` and rate/backoff vars **seed** the editable `smtp_settings` row on
first boot and override it on every boot.

## SMTP setup

Use `SMTP_SECURE` = `starttls` for port 587, `ssl` for port 465, `none` for 25.

### Gmail
- Host/port: `smtp.gmail.com:587` (STARTTLS).
- Requires an **App Password** (not your account password); 2FA must be enabled.
- Note Gmail's daily send caps.

### Brevo (Sendinblue)
- Host/port: `smtp-relay.brevo.com:587` (STARTTLS).
- Password is your **SMTP key** from the Brevo dashboard.

### Mailgun
- Host/port: `smtp.mailgun.org:587` (STARTTLS).
- Username `postmaster@your-domain`, password is the SMTP password.

### Amazon SES
- Host/port: `email-smtp.<region>.amazonaws.com:587` (STARTTLS) or `:465` (SSL).
- Use **SES SMTP credentials** (distinct from your AWS access keys).
- New accounts start in **sandbox mode** (verified identities only) — request
  production access to send to arbitrary recipients.

## How sending works

Campaigns materialize one `campaign_sends` row per unique sendable recipient. A
background **worker** drains the queue at up to `SEND_RATE_PER_MINUTE`, sending via
your SMTP provider. Only a failure that allows another try waits
`SEND_RETRY_BACKOFF_SECONDS × 2^(attempt-1)`. The first wait is the base. After
`SEND_MAX_ATTEMPTS` the send is marked `failed`. An exhausted `450` does not bounce
the contact. The campaign pauses only for a recognized authentication or sender
failure: the send returns to the queue with its previous attempt count, and the SMTP
text is stored in `campaign_sends.last_error`. Any other permanent `5xx` ends that
send immediately. Every email carries a tracking pixel, click-redirect
links, and an unsubscribe link — all built from `APP_URL`, so it **must** be the
externally reachable URL or those links will break.

## Deployment notes

- Put a reverse proxy (nginx/Caddy/Traefik) with TLS in front and set `APP_URL`
  to the public `https://` URL.
- Persist the Postgres named volume (`pgdata`) and back it up regularly.
- The `db` service is not exposed to the host by default.

## Roadmap

**Bounce handling — v1 vs v2:** In v1 a contact is marked `bounced` only by the rule
above: a permanent `RCPT TO` whose enhanced status, immediately after the reply code,
is `5.1.1`, `5.1.2`, `5.1.3`, `5.1.6` or `5.1.10`. An exhausted `450` fails that send
and leaves the contact enabled. Asynchronous bounce handling (provider webhook / IMAP
mailbox polling) is deferred to v2.

- v2 double opt-in (schema already reserves it).
- Segments / advanced filtering.
- Async bounce handling: provider webhook / IMAP mailbox polling (v2).
- Multi-user roles (`role` column reserved).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

MIT © contributors — see [LICENSE](./LICENSE).
