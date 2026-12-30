# mail-marketing

**Open-source, self-hosted email marketing sender. Bring your own SMTP.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

---

## What it is / what it isn't

**mail-marketing** is a self-hosted app for sending bulk email to lists you own:
contacts, lists, templates, campaigns, scheduling, unsubscribe handling and
open/click tracking. The admin panel and its API require an admin login. The
open pixel, click redirect and unsubscribe links do not: they are opened by the
people who receive the email, so they are authorized by a per-recipient token in
the link. I borrowed the structure from [Listmonk](https://listmonk.app) and the
vocabulary from Mailchimp.

It is:

- Self-hosted bulk email for lists you own.

It is not:

- A hosted SaaS.
- An SMTP relay or MTA. You bring the SMTP (Gmail, Brevo, Mailgun, Amazon SES and
  so on). The app connects to your provider and sends through it.

## Features

- Contacts and lists, with CSV import.
- Template editor and campaigns, with scheduling and sending to a list.
- Unsubscribe link on campaign emails, with separate campaign settings for open and click tracking.
- Send queue with a per-minute rate limit, retries and backoff.
- Admin login (session cookie) for the panel and the API. Tracking and
  unsubscribe links work without a login and use the token in the link.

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

Migrations and the seed run every time the app container starts (see
`docker/entrypoint.sh`). Postgres starts first, and the app waits for its
healthcheck before migrating. The seed creates the admin from `ADMIN_EMAIL` if
no user has that email (an existing admin's password is never overwritten) and
writes the SMTP settings row. With an empty database it also creates demo data:
20 example contacts, 3 lists, 3 templates and a campaign named "Welcome blast"
that is already marked as sent.

> **The `worker` service is required.** `docker compose up` starts it with the app.
> If you leave it out or it crashes, campaigns enqueue `campaign_sends` rows but
> nothing drains them, so no email is sent and campaigns stay in `sending`.

## Local development

There are two ways to run it locally. In both, MailHog captures outgoing email, so
nothing leaves your machine. Its inbox is at `http://localhost:8025`.

### Everything in Docker

```bash
docker compose --profile dev up -d --build
```

Set these in `.env` first:

- A strong `ADMIN_PASSWORD` (12 characters or more) and a `SESSION_SECRET`.
- `SMTP_HOST=mailhog`, `SMTP_PORT=1025`, `SMTP_SECURE=none`, and a `SMTP_FROM_EMAIL` such as `newsletter@example.test`. Leave `SMTP_USER` and `SMTP_PASS` empty.

The `--profile dev` flag is what starts MailHog; without it only the app, worker and Postgres come up. The seed saves the SMTP values into **Settings → SMTP**. If you edit them by hand there, use host `mailhog`, not `localhost`: inside the compose network `localhost` is the container itself. The app is on port 3000.

This uses only `docker-compose.yml`. Do not add `-f docker-compose.local.yml`: it publishes the MailHog ports again, so ports 1025 and 8025 are listed twice and MailHog does not start.

### App on your machine, MailHog in Docker

Use Node.js 20 or later, Docker Compose for MailHog and a local PostgreSQL
database that the app can write to. From the repository root:

```bash
cp .env.example .env
```

Edit the copied `.env` before running the commands below:

- Set `NODE_ENV=development` and `APP_URL=http://localhost:3000`.
- Set `DATABASE_URL` to the connection string for your local database. The example uses the Docker hostname `db`.
- Set `ADMIN_EMAIL` to your login email and choose an `ADMIN_PASSWORD` of at least 12 characters. Set `SESSION_SECRET` to a random value of at least 32 characters.
- Set `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, `SMTP_SECURE=none` and `SMTP_FROM_EMAIL=newsletter@example.test`. Leave `SMTP_USER` and `SMTP_PASS` empty.

```bash
docker compose --profile dev up -d mailhog
npm ci --include=dev
npm run migrate
npm run seed
npm run dev
```

Open `http://localhost:3000` and sign in with the admin email and password.
The seed saves the MailHog settings in **Settings → SMTP**. The worker also
checks `SMTP_HOST` and `SMTP_FROM_EMAIL` in its environment at startup.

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

### Tests and acceptance checks

Run `npm test`, `npm run typecheck` and `npm run lint` for regressions and static checks.
I also keep a separate acceptance stack that runs the production image (ports 3100, 18025 and 55433):

```bash
docker build -t mail-marketing:delivery .
docker compose -p mail-marketing-qa -f docker-compose.qa.yml up -d
node scripts/acceptance.mjs
```

The acceptance script checks authentication, CSV merge and invalid lists, SMTP
delivery, tracking, redirect rejection and unsubscribe. Use the dedicated QA
stack for the following queue check. Run it from the repository root with the
development dependencies installed.

```bash
docker compose -p mail-marketing-qa -f docker-compose.qa.yml stop worker
node --import tsx scripts/queue-acceptance.ts
```

After the check exits, restart the QA worker if you want to keep using the stack:

```bash
docker compose -p mail-marketing-qa -f docker-compose.qa.yml start worker
```

To shut down the QA stack, run `docker compose -p mail-marketing-qa -f docker-compose.qa.yml down`.

### Queue worker and bounces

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

These match [`.env.example`](./.env.example). See [SMTP setup](#smtp-setup) for
provider values.

| Var | Purpose |
| --- | --- |
| `NODE_ENV` | `production` / `development`. |
| `APP_URL` | Public base URL, no trailing slash. It builds the tracking and unsubscribe links, so it must be the URL people can actually reach. |
| `PORT` | Port the app listens on (default `3000`). |
| `DATABASE_URL` | Postgres connection string. |
| `SESSION_SECRET` | Secret signing session cookies (≥ 32 chars). `openssl rand -hex 32`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Admin created by the seed if no user has that email. Required, 12 characters or more. An existing admin is never overwritten. |
| `SMTP_HOST` / `SMTP_PORT` | Your SMTP server host + port. |
| `SMTP_USER` / `SMTP_PASS` | SMTP credentials. |
| `SMTP_SECURE` | `none` \| `starttls` \| `ssl` (matches `smtp_settings.security`). |
| `SMTP_FROM_NAME` / `SMTP_FROM_EMAIL` | Default sender (overridable per campaign). |
| `SEND_RATE_PER_MINUTE` | Max emails dispatched per minute. |
| `SEND_MAX_ATTEMPTS` | Max delivery attempts before a send is `failed`. The worker reads it from the environment. |
| `SEND_RETRY_BACKOFF_SECONDS` | Base backoff seconds (exponential). The worker reads it from the environment. |
| `SMTP_MAX_CONNECTIONS` | SMTP connection pool size. |

The seed writes the `SMTP_*` vars (host, port, user, password, security, sender),
`SMTP_MAX_CONNECTIONS` and `SEND_RATE_PER_MINUTE` into the editable
`smtp_settings` row. It runs on every start of the app container, so those values
overwrite what you saved in the UI on the next restart. `SEND_MAX_ATTEMPTS` and
`SEND_RETRY_BACKOFF_SECONDS` are not stored in that row.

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
your SMTP provider. Retryable failures use exponential backoff
(`SEND_RETRY_BACKOFF_SECONDS × 2^(attempt-1)`, so the first retry waits the base
value) up to `SEND_MAX_ATTEMPTS`, after which the send is marked `failed`. See
[Queue worker and bounces](#queue-worker-and-bounces) for what happens to the
contact. Each campaign message includes an unsubscribe URL. When open tracking
is enabled, the HTML includes a tracking pixel. When click tracking is enabled,
eligible HTTP(S) links in the HTML go through the click redirect. The unsubscribe
URL stays direct. Set `APP_URL` to an address recipients can reach for these
links and the pixel to work.

## Deployment notes

- Put a reverse proxy (nginx/Caddy/Traefik) with TLS in front and set `APP_URL`
  to the public `https://` URL.
- Persist the Postgres named volume (`pgdata`) and back it up regularly.
- `docker-compose.yml` publishes the `db` service on port 5432 of all host
  interfaces, and the default `POSTGRES_PASSWORD` is `mailer`. On a server, remove
  the `ports` entry of `db` or bind it to `127.0.0.1`, and set your own password.

## Roadmap

**Bounces:** in v1 they are handled at send time only, with the rules listed under
[Queue worker and bounces](#queue-worker-and-bounces). Asynchronous bounce
handling (provider webhook or IMAP polling) is left for v2.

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
