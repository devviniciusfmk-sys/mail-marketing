# mail-marketing

**Open-source, self-hosted email marketing sender. Bring your own SMTP.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

---

## What it is / what it isn't

**mail-marketing** is a self-hosted app for sending bulk email to lists you own:
contacts, lists, templates, campaigns, scheduling, unsubscribe handling and
open/click tracking, all behind a mandatory admin login. I borrowed the structure
from [Listmonk](https://listmonk.app) and the vocabulary from Mailchimp.

It is:

- Self-hosted bulk email for lists you own.

It is not:

- A hosted SaaS.
- An SMTP relay or MTA. You bring the SMTP (Gmail, Brevo, Mailgun, Amazon SES and
  so on). The app connects to your provider and sends through it.

## Features

- Contacts and lists, with CSV import.
- Template editor and campaigns, with scheduling and sending to a list.
- Unsubscribe link on every email, plus open and click tracking.
- Send queue with a per-minute rate limit, retries and backoff.
- Admin login (session cookie) in front of everything.

## Screenshots

| Dashboard | Campaign editor |
| --- | --- |
| ![Dashboard](docs/screenshots/final-dashboard.png) | ![Campaign editor](docs/screenshots/final-campaign-editor.png) |

## Quickstart (Docker)

The fastest way to run it:

```bash
git clone https://github.com/devviniciusfmk-sys/mail-marketing && cd mail-marketing
cp .env.example .env      # then edit SMTP + APP_URL + admin creds
docker compose up -d      # app + postgres + worker, runs migrations on boot
# open http://localhost:3000 and log in with ADMIN_EMAIL / ADMIN_PASSWORD
```

Database migrations and the first-admin bootstrap run on first boot (see
`docker/entrypoint.sh`). Postgres starts first, and the app waits for its
healthcheck before migrating.

> **The `worker` service is required.** `docker compose up` starts it with the app.
> If you leave it out or it crashes, campaigns enqueue `campaign_sends` rows but
> nothing drains them, so no email is sent and campaigns stay in `sending`.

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

> **Run the queue worker in a second terminal:**
>
> ```bash
> npm run worker    # terminal 2, keep it running next to `npm run dev`
> ```
>
> The worker (`src/lib/queue.ts`) polls the database every 5 seconds and sends the
> `campaign_sends` queue through your SMTP provider. Without it, campaigns enqueue
> rows but no email goes out: they stay in `sending` with every send at
> `status=queued`.

To add a schema change during development: `npm run migrate:dev -- --name your_change`.

### Local email testing (MailHog)

To capture outgoing emails locally without hitting an external SMTP server, start
MailHog via the `dev` profile:

```bash
docker compose --profile dev up -d
```

- Inbox UI: **http://localhost:8025**
- In **Settings → SMTP**, set host `localhost` and port `1025`. No authentication is needed.

### Tests and acceptance checks

Run `npm test`, `npm run typecheck` and `npm run lint` for regressions and static checks.
I also keep a separate acceptance stack that runs the production image (ports 3100, 18025 and 55433):

```bash
docker build -t mail-marketing:delivery .
docker compose -p mail-marketing-qa -f docker-compose.qa.yml up -d
node scripts/acceptance.mjs
docker compose -p mail-marketing-qa -f docker-compose.qa.yml stop worker
node --import tsx scripts/queue-acceptance.ts
docker compose -p mail-marketing-qa -f docker-compose.qa.yml start worker
```

`scripts/acceptance.mjs` checks authentication, CSV merge and invalid lists, SMTP
delivery through the worker, tracking, redirect rejection and unsubscribe.
`scripts/queue-acceptance.ts` covers concurrent claiming, hard bounce, transient
retry, suppression after enqueue and a rate of one message per minute across
several ticks. It needs the stack's worker stopped, and it restores the SMTP
settings afterwards. Both scripts remove only their own database fixtures. The stack
uses local test credentials and is not meant for production. Stop it with the same
compose command and `down`.

Run one queue worker per installation: its sliding 60-second rate window reads the
SMTP setting saved in the UI. A restart resets this in-memory window. Permanent
recipient errors with SMTP enhanced status `5.1.x` mark contacts bounced; authentication
failures and exhausted transient retries do not suppress valid recipients.
Asynchronous provider bounce webhooks are not implemented.

## Configuration (env vars)

These match [`.env.example`](./.env.example). See [SMTP setup](#smtp-setup) for
provider values.

| Var | Purpose |
| --- | --- |
| `NODE_ENV` | `production` / `development`. |
| `APP_URL` | Public base URL, no trailing slash. It builds the tracking and unsubscribe links, so it must be the URL people can actually reach. |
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
- New accounts start in **sandbox mode** (verified identities only). Request
  production access to send to anyone else.

## How sending works

A campaign creates one `campaign_sends` row per unique recipient that can receive
it. The **worker** drains the queue at up to `SEND_RATE_PER_MINUTE`, sending through
your SMTP provider. Failures retry with exponential backoff
(`SEND_RETRY_BACKOFF_SECONDS × 2^attempt`) up to `SEND_MAX_ATTEMPTS`, after which
the send is marked `failed`. Every email carries a tracking pixel, click-redirect
links and an unsubscribe link. All of them are built from `APP_URL`, so it must be
the externally reachable URL or those links break.

## Deployment notes

- Put a reverse proxy (nginx/Caddy/Traefik) with TLS in front and set `APP_URL`
  to the public `https://` URL.
- Persist the Postgres named volume (`pgdata`) and back it up regularly.
- The `db` service is not exposed to the host by default.

## Roadmap

**Bounces:** in v1 they are handled at send time only. A contact is marked `bounced`
on a permanent SMTP error (5.x.x enhanced status) or when all retries are
exhausted. Asynchronous bounce handling (provider webhook or IMAP polling) is left
for v2.

- v2 double opt-in (schema already reserves it).
- Segments / advanced filtering.
- Async bounce handling: provider webhook / IMAP mailbox polling (v2).
- Multi-user roles (`role` column reserved).

## How I built it

Built with an AI agent workflow I designed and supervised: I wrote the spec,
reviewed every change and made the architecture decisions. Agents wrote the code
and tests on separate branches, and a different agent ran the tests from a clean
clone and reviewed each change before it could reach `main`.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). For anything else, write to
vinicius@ambern.dev.

## License

MIT, see [LICENSE](./LICENSE).
