# CONTRACT-SUMMARY — read this VERBATIM before you build

> The interface every downstream worker codes against. Produced by the FOUNDATION
> worker. Derived from `card-do-produto.md` (data), `repo-requirements.md` (infra),
> `tokens.css` (design). **Do not invent entities, fields, enum values, env vars, or
> routes not listed here.** `package.json` and `prisma/schema.prisma` are owned by
> the FOUNDATION worker — do **not** edit them; add a new migration for schema
> changes and coordinate first.

---

## 1. Stack (locked)

Node ≥ 20 · Next.js 14 App Router (TypeScript) · PostgreSQL 16 · Prisma ORM ·
nodemailer (generic SMTP) · iron-session (cookie sessions) · bcryptjs · zod ·
papaparse (CSV). CSS = **plain CSS + CSS Modules** consuming the design tokens in
`docs/tokens.css` (imported once in `src/app/globals.css`). MIT. No Supabase, no BaaS.

---

## 2. Prisma models (exact names → table, fields, enums)

Model names are **PascalCase**; DB tables/columns are snake_case (via `@@map`/`@map`).
Every model has `id` (uuid, `gen_random_uuid()`), `createdAt`, `updatedAt`
(timestamptz, default now()) — **except `Event`, which omits `updatedAt`**
(append-only). Fields below are the extras. **Enums are TEXT + CHECK constraints,
not native PG enums** — import the union types from `src/lib/enums.ts`; never hardcode
enum strings.

| Model | table | key fields (camelCase → column) |
| --- | --- | --- |
| **User** | `users` | `email`(unique, lowercased) · `name?` · `passwordHash`→`password_hash` · `role`(enum, default `admin`) · `isActive`→`is_active` · `lastLoginAt?`→`last_login_at` |
| **Contact** | `contacts` | `email`(unique, lowercased) · `name?` · `status`(enum, default `enabled`) · `attributes`(Json, default `{}`) · `unsubscribeToken`(unique)→`unsubscribe_token` · `trackingToken`(unique)→`tracking_token` |
| **List** | `lists` | `name` · `description?` · `type`(enum, default `private`) · `optIn`(enum, default `single`)→`opt_in` · `tags`(String[]) |
| **ListMember** | `list_members` | `contactId`→`contact_id` · `listId`→`list_id` · `status`(enum, default `confirmed`) · `subscribedAt`→`subscribed_at` · `unsubscribedAt?`→`unsubscribed_at` · **UNIQUE(contactId, listId)** |
| **Template** | `templates` | `name` · `type`(enum, default `campaign`) · `subject?` · `bodyHtml`→`body_html` · `bodyText?`→`body_text` · `isDefault`→`is_default` |
| **Campaign** | `campaigns` | `name` · `subject` · `fromName?`→`from_name` · `fromEmail?`→`from_email` · `templateId?`→`template_id` · `bodyHtml`→`body_html` · `bodyText?`→`body_text` · `contentType`(enum, default `html`)→`content_type` · `status`(enum, default `draft`) · `scheduledAt?` · `startedAt?` · `finishedAt?` · `trackOpens`(default true) · `trackClicks`(default true) · `sentCount`(default 0) · `failCount`(default 0) |
| **CampaignList** | `campaign_lists` | `campaignId`→`campaign_id` · `listId`→`list_id` · **UNIQUE(campaignId, listId)** — the campaign↔target-list join (contract's inline table) |
| **CampaignSend** | `campaign_sends` | `campaignId`→`campaign_id` · `contactId`→`contact_id` · `email`(snapshot) · `status`(enum, default `queued`) · `sendToken`(unique)→`send_token` · `attempts`(0) · `maxAttempts`(3)→`max_attempts` · `lastError?`→`last_error` · `nextAttemptAt?`(default now())→`next_attempt_at` · `sentAt?`→`sent_at` · `skippedReason?`→`skipped_reason` · **UNIQUE(campaignId, contactId)** |
| **Event** | `events` | `campaignSendId`→`campaign_send_id` · `campaignId`→`campaign_id` · `contactId`→`contact_id` · `type`(enum) · `url?` · `userAgent?`→`user_agent` · `ip?` · `occurredAt`→`occurred_at` · (no `updatedAt`) |
| **Unsubscribe** | `unsubscribes` | `contactId`→`contact_id` · `campaignId?`→`campaign_id` · `listId?`→`list_id` · `scope`(enum, default `global`) · `reason?` · `unsubscribedAt`→`unsubscribed_at` |
| **SmtpSetting** | `smtp_settings` | `host` · `port`(587) · `username?` · `password?` · `security`(enum, default `starttls`) · `fromName?`→`from_name` · `fromEmail`→`from_email` · `maxConnections`(2)→`max_connections` · `ratePerMinute`(60)→`rate_per_minute` · `isActive`→`is_active` (single meaningful row) |

### 2.1 Enum values (LOCKED — from `src/lib/enums.ts`)

| Enum | Field(s) | Values |
| --- | --- | --- |
| `UserRole` | `User.role` | `admin` |
| `ContactStatus` | `Contact.status` | `enabled` · `unconfirmed` · `unsubscribed` · `bounced` |
| `ListType` | `List.type` | `public` · `private` |
| `ListOptIn` | `List.optIn` | `single` · `double` *(double reserved, PR-1)* |
| `ListMemberStatus` | `ListMember.status` | `unconfirmed` · `confirmed` · `unsubscribed` |
| `TemplateType` | `Template.type` | `campaign` · `transactional` |
| `CampaignContentType` | `Campaign.contentType` | `html` · `markdown` · `plain` |
| `CampaignStatus` | `Campaign.status` | `draft` · `scheduled` · `sending` · `sent` · `paused` · `failed` |
| `CampaignSendStatus` | `CampaignSend.status` | `queued` · `sending` · `sent` · `failed` · `skipped` |
| `EventType` | `Event.type` | `open` · `click` |
| `UnsubscribeScope` | `Unsubscribe.scope` | `global` · `list` |
| `SmtpSecurity` | `SmtpSetting.security` | `none` · `starttls` · `ssl` |

**Campaign status transitions:** `draft→scheduled` · `scheduled→sending` ·
`draft→sending` · `sending→sent` · `sending→paused` · `paused→sending` ·
`sending→failed`. No transition out of `sent`.

**Template placeholders (v1):** `{{name}}`, `{{email}}`, `{{unsubscribe_url}}`,
`{{tracking_pixel}}`, `{{ content }}`.

**Suppression rule:** at send-materialization, a contact is `skipped` (with
`skippedReason`) if `Contact.status IN (unsubscribed, bounced)` or its membership is
`unsubscribed`.

---

## 3. Environment variables (names LOCKED — see `.env.example`, read via `src/lib/env.ts`)

`NODE_ENV` · `APP_URL` · `PORT` · `DATABASE_URL` · `SESSION_SECRET` · `ADMIN_EMAIL` ·
`ADMIN_PASSWORD` · `SMTP_HOST` · `SMTP_PORT` · `SMTP_USER` · `SMTP_PASS` ·
`SMTP_SECURE`(`none|starttls|ssl`) · `SMTP_FROM_NAME` · `SMTP_FROM_EMAIL` ·
`SEND_RATE_PER_MINUTE` · `SEND_MAX_ATTEMPTS` · `SEND_RETRY_BACKOFF_SECONDS` ·
`SMTP_MAX_CONNECTIONS`. `SMTP_*` + rate/backoff seed/override the `smtp_settings` row on boot.

---

## 4. Folder conventions

```
src/app/
  layout.tsx, globals.css, page.tsx        # root; page.tsx redirects to /dashboard
  (auth)/login/page.tsx                     # login (no admin shell)
  (admin)/layout.tsx                        # admin shell + requireAdmin() gate
  (admin)/<resource>/...                    # authenticated screens (see §6)
  (public)/unsubscribe/[token]/page.tsx     # public token page
  t/o/[token]/route.ts                      # open pixel      (token = send_token)
  t/c/[token]/route.ts                      # click redirect  (token = send_token)
  api/health/route.ts                       # liveness
  api/**/route.ts                           # other route handlers (see §5)
src/components/ui/                           # shared UI (design tokens only)
src/lib/                                     # db, auth, mailer, queue, env, enums
prisma/                                      # schema.prisma (OWNED), migrations/, seed.ts
docker/entrypoint.sh                         # migrate + seed + start (auto on boot)
```

Import alias: `@/*` → `src/*`. Design tokens: consume `var(--token)` from
`docs/tokens.css` (imported in `globals.css`) — never redefine token values.

---

## 5. API / server-action NAMING CONVENTION (so backend & screens agree)

**Primary pattern for admin screens = Next.js Server Actions**, colocated per
resource at `src/app/(admin)/<resource>/actions.ts` and marked `"use server"`.
Action names: `create<Entity>`, `update<Entity>`, `delete<Entity>`, `get<Entity>`,
`list<Entity>s`. Examples: `createContact`, `updateCampaign`, `listLists`,
`deleteTemplate`. Each action validates input with a **zod** schema named
`<action>Schema` and returns `{ ok: true, data } | { ok: false, error }`.

**Route Handlers** (`src/app/**/route.ts`) are used for: public token endpoints
(`/t/o/:token`, `/t/c/:token`, unsubscribe submit), health, and any programmatic /
long-running endpoints. RESTish shape when used as an API:
`/api/<resource>` (GET list, POST create) · `/api/<resource>/[id]` (GET, PATCH, DELETE).
Reserved non-CRUD action endpoints (owned by the backend/queue workers):

- `POST /api/contacts/import` — CSV import job (papaparse).
- `POST /api/campaigns/[id]/send` — materialize `campaign_sends` + start sending.
- `POST /api/campaigns/[id]/test` — send test email.
- `POST /api/campaigns/[id]/pause` · `POST /api/campaigns/[id]/resume`.
- `POST /api/settings/smtp/test` — SMTP send-test.

Auth: every `(admin)` action/handler calls `requireAdmin()` from `src/lib/auth.ts`.
Public token endpoints have **no** auth — the opaque token is the only credential.

---

## 6. The 18 screens (route + CRUD/COMPLEX tag)

**Admin (authenticated, under `(admin)`):**

| # | Screen | Route | Tag |
| --- | --- | --- | --- |
| 1 | Login | `/login` | CRUD |
| 2 | Dashboard | `/dashboard` | **COMPLEX** |
| 3 | Contacts list | `/contacts` | CRUD |
| 4 | Contact detail | `/contacts/[id]` | CRUD |
| 5 | Contacts import (CSV) | `/contacts/import` | CRUD |
| 6 | Lists | `/lists` | CRUD |
| 7 | List detail | `/lists/[id]` | CRUD |
| 8 | Templates list | `/templates` | CRUD |
| 9 | Template editor | `/templates/new`, `/templates/[id]/edit` | **COMPLEX** |
| 10 | Campaigns list | `/campaigns` | CRUD |
| 11 | Campaign editor / compose | `/campaigns/new`, `/campaigns/[id]/edit` | **COMPLEX** |
| 12 | Campaign schedule / send | `/campaigns/[id]/send` | CRUD |
| 13 | Campaign report (opens/clicks) | `/campaigns/[id]/report` | **COMPLEX** |
| 14 | Settings / SMTP | `/settings/smtp` | CRUD |
| 15 | Settings / Users | `/settings/users` | CRUD |

**Public (token-authed, no login):**

| # | Screen | Route | Tag |
| --- | --- | --- | --- |
| 16 | Public unsubscribe page | `/unsubscribe/[token]` | CRUD (public) |
| 17 | Tracking pixel endpoint | `GET /t/o/[token]` | **COMPLEX** (endpoint) |
| 18 | Click redirect endpoint | `GET /t/c/[token]` | **COMPLEX** (endpoint) |

> Note: login lives at `(auth)/login`, outside the `(admin)` shell. Screen 1 is
> counted among the 15 admin screens per the contract even though its page is public.
