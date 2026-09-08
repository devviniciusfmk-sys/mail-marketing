# Card do Produto — DATA CONTRACT (H1 GATE)

> **This is the locked contract that lets backend and frontend proceed in parallel next phase.**
> Everything below — entity fields, enum values, screen list, flow list — is **frozen**. Downstream
> builders code against these names and values verbatim. Changing an enum value or field name after
> this point is a breaking change and must be raised with the owner.
>
> Product: **open-source, self-hosted email-marketing sender** ("disparador"). Node + Next.js +
> Postgres, generic SMTP, MIT. Reference DNA: Listmonk (structure) + Mailchimp (vocabulary). See
> `feature-map.md`.

---

## 0. Global assumptions (locked)

- **Single-instance, single-tenant, multi-tenant-free.** There is exactly one organization per
  deployment. No `org_id` / `tenant_id` / `workspace_id` on any table. Every admin sees all data.
  This is a deliberate simplification for a self-hosted OSS tool — a team that wants isolation runs
  a second instance.
- **Primary keys:** every table has `id uuid PK default gen_random_uuid()` unless stated otherwise.
- **Timestamps:** every table has `created_at timestamptz not null default now()` and
  `updated_at timestamptz not null default now()` (app or trigger maintains `updated_at`).
  These two are implied everywhere below and not repeated per table.
- **Enums:** implemented as Postgres `TEXT` columns with a `CHECK (col IN (...))` constraint (not
  native PG enum types — cheaper to evolve, and portable). The allowed set is the contract.
- **Soft vs hard delete:** v1 uses hard deletes (plain row delete) except where a status flip is the
  documented behavior (unsubscribe → status flip + suppression row, never physical delete of the
  contact).
- **Tokens:** all public-facing tokens (`tracking_token`, `unsubscribe_token`, per-send token) are
  opaque, unguessable, URL-safe random strings (≥ 22 chars, e.g. base62 of 128 bits). They are the
  only auth for public endpoints (pixel / redirect / unsubscribe) — no login there.

### Premise refinements (owner-visible, per the premise-correction rule)

1. **PR-1 — Single opt-in only for v1 (double opt-in reserved).** Listmonk supports single & double
   opt-in per list. Double opt-in requires a confirmation-email round trip and a confirmation
   landing page — real extra surface. For a v1 "disparador" the mandatory piece is *unsubscribe*,
   not *confirmed subscription*. **Decision:** ship **single opt-in** (imported/added contacts land
   `enabled`); keep the `unconfirmed` contact status and `lists.opt_in='double'` value **reserved
   in the schema** so v2 can turn on double opt-in without a migration. Reasoning: zero data-model
   cost to reserve, avoids shipping a half-built confirmation flow.
2. **PR-2 — SMTP settings stored in DB *and* seedable from env.** Owner's premise is "SMTP via env
   vars." We keep env vars as the **bootstrap/override** source, but also persist a `smtp_settings`
   row so the setting is editable in the admin panel and testable ("send test") without a redeploy.
   Env values seed/override the row on boot. Reasoning: matches Listmonk (SMTP is a settings screen)
   while honoring the clone-and-run env-first promise.
3. **PR-3 — `bounced` is a contact status, no separate blocklist table.** Mailchimp has a "Cleaned"
   status; Listmonk has a global blocklist. For v1, suppression = (contact.status in
   {`unsubscribed`,`bounced`}) plus rows in `unsubscribes`. Reasoning: one fewer table; the send
   step already checks contact status.
4. **PR-4 — `users.role` keeps a single value `admin` but the column stays.** Owner said admin login
   is mandatory and there is only an admin. We keep the `role` enum column (values `{admin}`) rather
   than dropping it, so v2 can add `editor`/`viewer` without a migration. Reasoning: free future-proofing.

---

## A. ENTITIES (fields, types, nullability, defaults, enums)

Legend: `type` · `NULL?` (Y = nullable) · `default`. `id`, `created_at`, `updated_at` implied (§0).

### A.1 `users` — admin panel accounts (login mandatory)

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `email` | citext / text (unique, lower) | N | — | login identifier, unique |
| `name` | text | Y | null | display name |
| `password_hash` | text | N | — | bcrypt/argon2 hash; **never** plaintext |
| `role` | text enum | N | `'admin'` | **∈ {`admin`}** (PR-4: column reserved for future roles) |
| `is_active` | boolean | N | `true` | disabled login without deleting the row |
| `last_login_at` | timestamptz | Y | null | |

- First admin is bootstrapped from `ADMIN_EMAIL` / `ADMIN_PASSWORD` env on first run (see
  repo-requirements). Unique on `lower(email)`.

### A.2 `contacts` — people who can receive email (global identity)

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `email` | citext / text (unique, lower) | N | — | unique across instance |
| `name` | text | Y | null | |
| `status` | text enum | N | `'enabled'` | **∈ {`enabled`, `unconfirmed`, `unsubscribed`, `bounced`}** |
| `attributes` | jsonb | N | `'{}'` | arbitrary merge fields (from CSV `attributes` column) |
| `unsubscribe_token` | text (unique) | N | random | opaque token; global unsubscribe link uses it |
| `tracking_token` | text (unique) | N | random | stable per-contact token for tracking correlation |

- **`contacts.status` enum meaning:** `enabled` = can receive (default for single opt-in imports);
  `unconfirmed` = added but not confirmed (reserved for v2 double opt-in, PR-1); `unsubscribed` =
  opted out globally (suppressed); `bounced` = hard/repeat-soft bounce, undeliverable (suppressed).
- Suppression check at send time: skip if `status IN ('unsubscribed','bounced')`.

### A.3 `lists` — named audiences

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `name` | text | N | — | |
| `description` | text | Y | null | |
| `type` | text enum | N | `'private'` | **∈ {`public`, `private`}** (public = visible on public subscribe page) |
| `opt_in` | text enum | N | `'single'` | **∈ {`single`, `double`}** (`double` reserved, PR-1) |
| `tags` | text[] | N | `'{}'` | free tags for filtering |

### A.4 `list_members` — join contacts ↔ lists, **status per membership**

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `contact_id` | uuid FK→contacts | N | — | ON DELETE CASCADE |
| `list_id` | uuid FK→lists | N | — | ON DELETE CASCADE |
| `status` | text enum | N | `'confirmed'` | **∈ {`unconfirmed`, `confirmed`, `unsubscribed`}** |
| `subscribed_at` | timestamptz | N | `now()` | |
| `unsubscribed_at` | timestamptz | Y | null | set when status → `unsubscribed` |

- **UNIQUE (`contact_id`, `list_id`)** — one membership row per pair. This is the Listmonk
  borrow: a contact can be `confirmed` on list A and `unsubscribed` on list B.
- For single opt-in (v1 default) new members land `confirmed`. `unconfirmed` reserved for double
  opt-in (PR-1).

### A.5 `templates` — reusable content wrappers

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `name` | text | N | — | |
| `type` | text enum | N | `'campaign'` | **∈ {`campaign`, `transactional`}** (v1 uses `campaign`) |
| `subject` | text | Y | null | optional default subject |
| `body_html` | text | N | — | HTML with merge placeholders + `{{ content }}` slot |
| `body_text` | text | Y | null | optional plain-text alternative |
| `is_default` | boolean | N | `false` | the fallback template for new campaigns |

- Placeholders locked for v1: `{{name}}`, `{{email}}`, `{{unsubscribe_url}}`, `{{tracking_pixel}}`,
  and `{{ content }}` (where the campaign body is injected into the template).

### A.6 `campaigns` — a scheduled/sent blast to one or more lists

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `name` | text | N | — | internal name |
| `subject` | text | N | — | email subject line |
| `from_name` | text | Y | null | overrides SMTP default |
| `from_email` | text | Y | null | overrides SMTP default |
| `template_id` | uuid FK→templates | Y | null | null = raw body, no wrapper |
| `body_html` | text | N | — | campaign content (injected into template `{{ content }}`) |
| `body_text` | text | Y | null | plain-text alternative |
| `content_type` | text enum | N | `'html'` | **∈ {`html`, `markdown`, `plain`}** |
| `status` | text enum | N | `'draft'` | **∈ {`draft`, `scheduled`, `sending`, `sent`, `paused`, `failed`}** |
| `scheduled_at` | timestamptz | Y | null | required when status = `scheduled` |
| `started_at` | timestamptz | Y | null | when sending began |
| `finished_at` | timestamptz | Y | null | when sending completed |
| `track_opens` | boolean | N | `true` | inject tracking pixel |
| `track_clicks` | boolean | N | `true` | rewrite links through redirect |
| `sent_count` | int | N | `0` | denormalized counter (recomputable from campaign_sends) |
| `fail_count` | int | N | `0` | denormalized counter |

- **`campaigns.status` transitions (locked):**
  `draft → scheduled` (schedule set) · `scheduled → sending` (scheduler fires / manual send) ·
  `draft → sending` (send now) · `sending → sent` (all recipients terminal) ·
  `sending → paused` (admin pause) · `paused → sending` (resume) ·
  `sending → failed` (unrecoverable, e.g. SMTP config broken). No transition out of `sent`.
- **`campaign_lists`** — implicit join (uuid pk, `campaign_id` FK, `list_id` FK, UNIQUE pair) holds
  the target lists of a campaign. (Listed here rather than as its own top-level entity because it is
  a trivial link table; builders may inline it. Recipients are materialized into `campaign_sends`
  at send time from the union of members of these lists whose contact/membership is sendable.)

### A.7 `campaign_sends` — one row per (campaign, recipient); queue + retry bookkeeping

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `campaign_id` | uuid FK→campaigns | N | — | ON DELETE CASCADE |
| `contact_id` | uuid FK→contacts | N | — | ON DELETE CASCADE |
| `email` | text | N | — | snapshot of address at enqueue time |
| `status` | text enum | N | `'queued'` | **∈ {`queued`, `sending`, `sent`, `failed`, `skipped`}** |
| `send_token` | text (unique) | N | random | per-send opaque token — keys pixel/redirect/unsub to this exact send |
| `attempts` | int | N | `0` | retry counter |
| `max_attempts` | int | N | `3` | give-up threshold (config-driven) |
| `last_error` | text | Y | null | last SMTP error string |
| `next_attempt_at` | timestamptz | Y | `now()` | queue picks rows where this ≤ now and status=`queued` |
| `sent_at` | timestamptz | Y | null | set on success |
| `skipped_reason` | text | Y | null | e.g. `suppressed`, `unsubscribed`, `bounced`, `duplicate` |

- **UNIQUE (`campaign_id`, `contact_id`)** — a contact is enqueued once per campaign even if in
  multiple target lists (dedupe on materialization).
- **`campaign_sends.status` meaning/transitions:** `queued` → `sending` (worker picks it) →
  `sent` (SMTP accepted) | `failed` (attempts ≥ max_attempts). On a **retryable** SMTP failure:
  stay `queued`, increment `attempts`, set `last_error`, set `next_attempt_at = now() + backoff`.
  `skipped` = never attempted because contact/membership was suppressed at materialization (records
  why in `skipped_reason`). This table is the **rate-limit + retry ledger**.

### A.8 `events` — open/click tracking events

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `campaign_send_id` | uuid FK→campaign_sends | N | — | which send this event belongs to |
| `campaign_id` | uuid FK→campaigns | N | — | denormalized for fast per-campaign rollups |
| `contact_id` | uuid FK→contacts | N | — | denormalized |
| `type` | text enum | N | — | **∈ {`open`, `click`}** |
| `url` | text | Y | null | required for `click`, null for `open` |
| `user_agent` | text | Y | null | from the tracking request |
| `ip` | inet / text | Y | null | coarse; privacy-configurable |
| `occurred_at` | timestamptz | N | `now()` | |

- Opens recorded via the 1×1 pixel; clicks via the redirect endpoint (which logs then 302s to `url`).
  `id` + `created_at` implied; `updated_at` may be omitted for this append-only table.

### A.9 `unsubscribes` — suppression ledger

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `contact_id` | uuid FK→contacts | N | — | who unsubscribed |
| `campaign_id` | uuid FK→campaigns | Y | null | which campaign's link they used (null = manual/global) |
| `list_id` | uuid FK→lists | Y | null | null = global unsubscribe (all lists) |
| `scope` | text enum | N | `'global'` | **∈ {`global`, `list`}** |
| `reason` | text | Y | null | optional free text / `complaint` / `bounce` |
| `unsubscribed_at` | timestamptz | N | `now()` | |

- On unsubscribe: insert a row here **and** flip state — if `scope=global`, set
  `contacts.status='unsubscribed'`; if `scope=list`, set that `list_members.status='unsubscribed'`.
  v1 default from the campaign unsubscribe link is **global** (safest for compliance).

### A.10 `smtp_settings` — outbound mail config (PR-2: DB row, env-seeded)

| field | type | NULL? | default | notes |
| --- | --- | --- | --- | --- |
| `host` | text | N | — | e.g. `smtp.gmail.com` |
| `port` | int | N | `587` | 587 (STARTTLS) / 465 (SSL) / 25 |
| `username` | text | Y | null | |
| `password` | text | Y | null | stored encrypted at rest where possible |
| `security` | text enum | N | `'starttls'` | **∈ {`none`, `starttls`, `ssl`}** |
| `from_name` | text | Y | null | default sender name |
| `from_email` | text | N | — | default sender address |
| `max_connections` | int | N | `2` | pool size |
| `rate_per_minute` | int | N | `60` | rate limit (env `SEND_RATE_PER_MINUTE` seeds this) |
| `is_active` | boolean | N | `true` | |

- Single meaningful row (single-instance). Env vars seed/override on boot (PR-2). A `security`
  value plus `port` fully describes the TLS mode for nodemailer (`secure=true` for `ssl`,
  STARTTLS upgrade for `starttls`).

### A.11 Relationships / FK summary

```
users            (standalone; auth only)
contacts 1 ──< list_members >── 1 lists          (M:N, status on the join)
lists    1 ──< campaign_lists >── 1 campaigns     (M:N target lists)
templates 1 ──< campaigns                          (optional wrapper)
campaigns 1 ──< campaign_sends >── 1 contacts      (per-recipient row, UNIQUE campaign+contact)
campaign_sends 1 ──< events                        (opens/clicks)
contacts 1 ──< unsubscribes                        (suppression ledger; optional campaign_id/list_id)
smtp_settings    (single-row config)
```

Tracking columns: `contacts.tracking_token` + `contacts.unsubscribe_token` (stable per person) and
`campaign_sends.send_token` (per send) drive the public pixel / redirect / unsubscribe endpoints.
Rate-limit/retry bookkeeping lives entirely on `campaign_sends`
(`attempts`, `max_attempts`, `last_error`, `next_attempt_at`, `status`).

---

## B. SCREENS (flat list for the builder fan-out)

Admin panel (all behind mandatory login) + public endpoints. `name — purpose — reads/writes`.

**Admin (authenticated):**

1. **Login** — email+password auth, session start — reads/writes `users`.
2. **Dashboard** — headline counters (contacts, lists, campaigns, sent, opens/clicks) — reads
   `contacts`, `campaigns`, `campaign_sends`, `events`.
3. **Contacts list** — searchable/filterable table of all contacts + status — reads `contacts`,
   `list_members`.
4. **Contact detail** — one contact: profile, attributes, per-list memberships, event history —
   reads/writes `contacts`, `list_members`, reads `events`.
5. **Contacts import (CSV)** — upload CSV, choose target list(s) + assigned status, run background
   import job with progress — writes `contacts`, `list_members` (reads target `lists`).
6. **Lists** — table of lists with member counts by status — reads `lists`, `list_members`;
   writes `lists`.
7. **List detail** — one list: settings + its members + add/remove — reads/writes `lists`,
   `list_members`.
8. **Templates list** — table of templates — reads `templates`.
9. **Template editor** — create/edit HTML template with merge placeholders + `{{ content }}` slot,
   set default — reads/writes `templates`.
10. **Campaigns list** — table of campaigns with status + headline stats — reads `campaigns`,
    `campaign_sends`.
11. **Campaign editor / compose** — name, subject, from, target lists, template, body,
    content_type, tracking toggles — reads/writes `campaigns`, `campaign_lists`, reads `lists`,
    `templates`.
12. **Campaign schedule / send** — schedule datetime or send-now, send test, pause/resume —
    writes `campaigns.status`/`scheduled_at`, materializes `campaign_sends`.
13. **Campaign report (opens/clicks)** — per-campaign delivery + open/click/unsub/bounce stats and
    per-recipient status — reads `campaign_sends`, `events`, `unsubscribes`.
14. **Settings / SMTP** — SMTP host/port/auth/security/from + rate limit, send test — reads/writes
    `smtp_settings`.
15. **Settings / Users** — manage admin users (optional in v1, single admin) — reads/writes `users`.

**Public (token-authed, no login):**

16. **Public unsubscribe page** — landing from `{{unsubscribe_url}}`, confirms opt-out —
    reads `contacts`/`campaign_sends` by token, writes `unsubscribes` + flips
    `contacts.status`/`list_members.status`.
17. **Tracking pixel endpoint** (`GET /t/o/:send_token`) — returns 1×1 GIF, logs open —
    writes `events` (type=`open`).
18. **Click redirect endpoint** (`GET /t/c/:send_token?url=...`) — logs click, 302-redirects to
    original URL — writes `events` (type=`click`), reads original `url`.

> **17 & 18** are endpoints, not visual screens, but they are on the builder list because they are
> first-class deliverables of the tracking feature.

---

## C. FLOWS (end-to-end, for QA — one line each with state transitions)

1. **Admin login** — POST credentials → verify `password_hash` → session issued → redirect to
   Dashboard. (`users.last_login_at` updated; bad creds → error, no session.)
2. **Import CSV into a list** — upload CSV (`email,name,attributes`) → background job
   `pending → processing → done|failed` → each row: upsert `contacts` (status `enabled`), upsert
   `list_members` (status `confirmed`) → report added/updated/skipped counts.
3. **Create list & add members** — create `lists` row → members added via import or manual →
   `list_members` rows created (`confirmed`).
4. **Compose + schedule a campaign** — create `campaigns` (`draft`) → pick target lists
   (`campaign_lists`) + template + body → set `scheduled_at` → status `draft → scheduled`.
5. **Send now** — from `draft` (or scheduler firing on a `scheduled` campaign): materialize
   `campaign_sends` (one per unique sendable contact, suppressed → `skipped` with reason) →
   campaign `scheduled|draft → sending`.
6. **Queue drains with rate limit + retry** — worker polls `campaign_sends WHERE status='queued'
   AND next_attempt_at ≤ now()` at ≤ `rate_per_minute` → per row `queued → sending` → SMTP send →
   success `→ sent` (`sent_at` set) | retryable failure: stay `queued`, `attempts++`, set
   `last_error`, `next_attempt_at = now()+backoff` | `attempts ≥ max_attempts` `→ failed`. When no
   rows remain non-terminal, campaign `sending → sent` (or `→ failed` if config broken).
7. **Pause / resume campaign** — admin pauses `sending → paused` (worker stops picking its rows);
   resume `paused → sending` (worker resumes remaining `queued` rows).
8. **Recipient opens email** — mail client loads pixel `GET /t/o/:send_token` → insert `events`
   (`open`) → return 1×1 GIF. (Idempotent-ish; multiple opens allowed.)
9. **Recipient clicks a link** — `GET /t/c/:send_token?url=…` → insert `events` (`click`, with
   `url`) → 302 redirect to original URL.
10. **Recipient unsubscribes** — clicks `{{unsubscribe_url}}` → public page → confirm → insert
    `unsubscribes` (scope `global`) → flip `contacts.status → unsubscribed` → future sends `skipped`
    (reason `unsubscribed`).
11. **Bounce handling (v1 minimal)** — an SMTP hard-failure that is clearly a bad address sets that
    `campaign_sends → failed` and may flip `contacts.status → bounced` → future sends `skipped`
    (reason `bounced`). (Full bounce-inbox parsing is out of v1 scope.)
12. **View campaign report** — open Campaign report → aggregate `campaign_sends` by status + count
    `events` by type + `unsubscribes` → show sent / opened / clicked / unsubscribed / failed.
13. **Configure & test SMTP** — edit `smtp_settings` → "send test" delivers a test email using the
    current config → surface success or the SMTP error string.
