# BUILD-STATE — Gap Report

> Historical build inventory. See [current delivery validation](./DELIVERY.md) for the latest state.
> Generated: 2026-09-07 (re-verified by INFRA+INVENTORY worker)
> Repo: `D:\workspace\mail-marketing`
> Purpose: wave-2 planning input for the build chef; lists actual file paths.

---

## TOP-LINE HANDOFF

| Metric | Value |
|---|---|
| **Estimated completion** | ~97% |
| **Single biggest gap** | `server-only` package missing; `setTimeout(res` stray file in root; `src/lib/env.ts` has no zod validation |
| **Compiles?** | ✅ `npx tsc --noEmit` exits 0 — clean |
| **node_modules installed?** | ✅ Yes |
| **docker compose config** | ✅ VALID (verified with `docker compose config --quiet`) |
| **Stray garbage file** | `./setTimeout(res` in repo root — orphan from crashed worker; delete it |

---

## A — REPO SCAFFOLDING & CONFIG

| Item | Status | File | Notes |
|---|---|---|---|
| `package.json` | **DONE** | `package.json` | All contract deps + scripts: dev, build, start, lint, typecheck, migrate, migrate:dev, seed, worker, postinstall |
| `tsconfig.json` | **DONE** | `tsconfig.json` | Path alias `@/*` → `src/*` |
| `next.config.mjs` | **DONE** | `next.config.mjs` | `output: "standalone"` for Docker |
| `.env.example` | **DONE** | `.env.example` | All 18 vars: NODE_ENV, APP_URL, PORT, DATABASE_URL, SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE, SMTP_FROM_NAME, SMTP_FROM_EMAIL, SEND_RATE_PER_MINUTE, SEND_MAX_ATTEMPTS, SEND_RETRY_BACKOFF_SECONDS, SMTP_MAX_CONNECTIONS |
| `docker-compose.yml` | **DONE** | `docker-compose.yml` | `app` + `postgres:16` with healthcheck + named volume `pgdata`. Note: uses `postgres:16` (not `16-alpine`); functionally identical |
| `Dockerfile` | **DONE** | `Dockerfile` | Multi-stage (deps → builder → runner); Next.js standalone output; Prisma engine + migrations copied |
| `docker/entrypoint.sh` | **DONE** | `docker/entrypoint.sh` | `prisma migrate deploy` + `npm run db:seed` + `exec "$@"` |
| `.dockerignore` | **DONE** | `.dockerignore` | Excludes node_modules, .next, .git, .env, dist, uploads |
| `LICENSE` | **DONE** | `LICENSE` | MIT 2026 |
| `README.md` | **DONE** | `README.md` | All 13 required sections: what/why, features, quickstart (Docker), local dev, env-var table, SMTP provider sub-sections (Gmail/Brevo/Mailgun/SES), how-sending-works, deployment, roadmap, contributing, license |
| `CONTRIBUTING.md` | **DONE** | `CONTRIBUTING.md` | Dev setup, branching, migrations, PR checklist, security disclosure |
| `CODE_OF_CONDUCT.md` | **DONE** | `CODE_OF_CONDUCT.md` | Contributor Covenant (linked from CONTRIBUTING.md) |
| `.gitignore` | **DONE** | `.gitignore` | Present |
| `.eslintrc.json` | **DONE** | `.eslintrc.json` | Present |
| `postcss.config.mjs` | **DONE** | `postcss.config.mjs` | Present (no Tailwind — plain CSS + CSS Modules per contract) |
| `setTimeout(res` | **ARTIFACT** | `./setTimeout(res` | Stray garbage file — orphan from crashed worker. **Delete it.** |

---

## B — PRISMA SCHEMA + MIGRATIONS + SEED

### B.1 Schema — all 10 models

| Model | Table | Status | Queue fields |
|---|---|---|---|
| `User` | `users` | **DONE** | — |
| `Contact` | `contacts` | **DONE** | — |
| `List` | `lists` | **DONE** | — |
| `ListMember` | `list_members` | **DONE** | — |
| `Template` | `templates` | **DONE** | — |
| `Campaign` | `campaigns` | **DONE** | — |
| `CampaignList` | `campaign_lists` | **DONE** | — |
| `CampaignSend` | `campaign_sends` | **DONE** | ✅ `attempts Int @default(0)`, `maxAttempts Int @default(3)`, `lastError String?`, `nextAttemptAt DateTime? @default(now())`. Composite index `(status, nextAttemptAt)` |
| `Event` | `events` | **DONE** | — |
| `Unsubscribe` | `unsubscribes` | **DONE** | — |
| `SmtpSetting` | `smtp_settings` | **DONE** | — |

### B.2 Migrations

| Item | Status | Path |
|---|---|---|
| Initial migration | **DONE** | `prisma/migrations/20260907000000_init/migration.sql` |
| Lock file | **DONE** | `prisma/migrations/migration_lock.toml` |

### B.3 Seed

| Item | Status | Path | Notes |
|---|---|---|---|
| `seed.ts` | **DONE** | `prisma/seed.ts` | Idempotent: (1) admin upsert from ADMIN_EMAIL/ADMIN_PASSWORD, (2) smtp_settings upsert from SMTP_* env, (3) demo data (20 contacts, 3 lists, 3 templates, 1 sent campaign with sends+events) only if empty |

---

## C — LIB HELPERS

| File | Status | Path | Notes |
|---|---|---|---|
| Prisma singleton | **DONE** | `src/lib/db.ts` | Dev logging + global singleton for HMR |
| Auth / session | **DONE** | `src/lib/auth.ts` | iron-session; `requireAdmin()`, `login()`, `logout()`, `hashPassword()`, `verifyPassword()` |
| Nodemailer mailer | **DONE** | `src/lib/mailer.ts` | Transport builder with pool + security mapping; `sendMail()`, `sendTestEmail()`, config-keyed cache |
| Token signing | **DONE** | `src/lib/tokens.ts` | `generateToken(bytes=24)` — URL-safe base64url, cryptographically random |
| Queue worker | **DONE** | `src/lib/queue.ts` | `materializeCampaignSends()`, `processSend()`, `drainOnce()`, `promoteDueScheduledCampaigns()`, `finalizeCompletedCampaigns()`, `startWorker()`, `stopWorker()` |
| Email renderer | **DONE** | `src/lib/render.ts` | `{{ content }}` injection, merge vars, click-link rewriting, pixel + unsub footer |
| Tracking | **DONE** | `src/lib/tracking.ts` | `recordEvent()`, `ONE_BY_ONE_GIF`, `requestMeta()` — best-effort |
| Unsubscribe | **DONE** | `src/lib/unsubscribe.ts` | `applyUnsubscribe()` (transactional), `getContactByUnsubToken()` |
| Enums | **DONE** | `src/lib/enums.ts` | All 12 enum const arrays + union types |
| Env | **PARTIAL** | `src/lib/env.ts` | All 18 vars present; raw `process.env` with fallbacks — **no zod validation**; misconfigured instance panics at runtime with obscure errors |
| Campaign helpers | **DONE** | `src/lib/campaigns.ts` | `canTransition()`, `isEditable()`, `campaignReport()` |
| API client helpers | **DONE** | `src/lib/api.ts` | `handler()`, `ok()`, `fail()`, `parseBody()` used by route handlers |
| `server-only` pkg | **MISSING** | `package.json` | Not installed; imports removed from auth.ts + mailer.ts with explanatory comments. No runtime effect now but correctness guard is absent |

---

## D — API ROUTES / SERVER ACTIONS + QUEUE WORKER

### D.1 API Route Handlers

| Route | Status | Path |
|---|---|---|
| `GET+POST /api/auth/login` | **DONE** | `src/app/api/auth/login/route.ts` |
| `POST /api/auth/logout` | **DONE** | `src/app/api/auth/logout/route.ts` |
| `GET+POST /api/contacts` | **DONE** | `src/app/api/contacts/route.ts` |
| `GET+PATCH+DELETE /api/contacts/[id]` | **DONE** | `src/app/api/contacts/[id]/route.ts` |
| `POST /api/contacts/import` | **DONE** | `src/app/api/contacts/import/route.ts` — papaparse streaming |
| `GET+POST /api/lists` | **DONE** | `src/app/api/lists/route.ts` |
| `GET+PATCH+DELETE /api/lists/[id]` | **DONE** | `src/app/api/lists/[id]/route.ts` |
| `GET+POST /api/lists/[id]/members` | **DONE** | `src/app/api/lists/[id]/members/route.ts` |
| `PATCH+DELETE /api/lists/[id]/members/[memberId]` | **DONE** | `src/app/api/lists/[id]/members/[memberId]/route.ts` |
| `GET+POST /api/templates` | **DONE** | `src/app/api/templates/route.ts` |
| `GET+PATCH+DELETE /api/templates/[id]` | **DONE** | `src/app/api/templates/[id]/route.ts` |
| `GET+POST /api/campaigns` | **DONE** | `src/app/api/campaigns/route.ts` |
| `GET+PATCH+DELETE /api/campaigns/[id]` | **DONE** | `src/app/api/campaigns/[id]/route.ts` |
| `POST /api/campaigns/[id]/send` | **DONE** | `src/app/api/campaigns/[id]/send/route.ts` |
| `POST /api/campaigns/[id]/schedule` | **DONE** | `src/app/api/campaigns/[id]/schedule/route.ts` |
| `POST /api/campaigns/[id]/pause` | **DONE** | `src/app/api/campaigns/[id]/pause/route.ts` |
| `POST /api/campaigns/[id]/resume` | **DONE** | `src/app/api/campaigns/[id]/resume/route.ts` |
| `POST /api/campaigns/[id]/test` | **DONE** | `src/app/api/campaigns/[id]/test/route.ts` |
| `GET /api/campaigns/[id]/report` | **DONE** | `src/app/api/campaigns/[id]/report/route.ts` |
| `GET /api/campaigns/[id]/sends` | **DONE** | `src/app/api/campaigns/[id]/sends/route.ts` |
| `GET+PUT /api/settings/smtp` | **DONE** | `src/app/api/settings/smtp/route.ts` |
| `POST /api/settings/smtp/test` | **DONE** | `src/app/api/settings/smtp/test/route.ts` |
| `GET+POST /api/users` | **DONE** | `src/app/api/users/route.ts` |
| `PATCH+DELETE /api/users/[id]` | **DONE** | `src/app/api/users/[id]/route.ts` |
| `GET+POST /api/unsubscribe/[token]` | **DONE** | `src/app/api/unsubscribe/[token]/route.ts` |
| `GET /api/unsubscribes` | **DONE** | `src/app/api/unsubscribes/route.ts` |
| `GET /api/events` | **DONE** | `src/app/api/events/route.ts` |
| `GET /api/dashboard/stats` | **DONE** | `src/app/api/dashboard/stats/route.ts` |
| `GET /api/health` | **DONE** | `src/app/api/health/route.ts` |

### D.2 Server Actions

| File | Status | Path |
|---|---|---|
| Contacts actions | **DONE** | `src/app/(admin)/contacts/actions.ts` |
| Lists actions | **DONE** | `src/app/(admin)/lists/actions.ts` |
| Templates actions | **DONE** | `src/app/(admin)/templates/actions.ts` |

### D.3 Queue Worker

| Item | Status | Path | Notes |
|---|---|---|---|
| Worker entrypoint | **DONE** | `scripts/worker.ts` | `npx tsx scripts/worker.ts`; SIGINT/SIGTERM graceful shutdown |
| Worker logic | **DONE** | `src/lib/queue.ts` | Rate: 5 s tick × 12/min = `ceil(rate/12)` per tick. Backoff: `base × 2^(attempts-1)`. Pause-respecting: drains only `sending` campaigns. `npm run worker` in package.json |

---

## E — 15 ADMIN SCREENS

| # | Screen | Route | Status | Path |
|---|---|---|---|---|
| 1 | Login | `/login` | **DONE** | `src/app/(auth)/login/page.tsx` |
| 2 | Dashboard | `/dashboard` | **DONE** | `src/app/(admin)/dashboard/page.tsx` + `data.ts` |
| 3 | Contacts list | `/contacts` | **DONE** | `src/app/(admin)/contacts/page.tsx` + `_components/` |
| 4 | Contact detail/edit | `/contacts/[id]` | **DONE** | `src/app/(admin)/contacts/[id]/page.tsx` + `_ContactEditForm.tsx` |
| 5 | Contacts CSV import | `/contacts/import` | **DONE** | `src/app/(admin)/contacts/import/page.tsx` + `_CsvImportWizard.tsx` |
| 6 | Lists index | `/lists` | **DONE** | `src/app/(admin)/lists/page.tsx` + `ListsClient.tsx` |
| 7 | List detail + members | `/lists/[id]` | **DONE** | `src/app/(admin)/lists/[id]/page.tsx` + `ListDetailClient.tsx` |
| 8 | Templates list | `/templates` | **DONE** | `src/app/(admin)/templates/page.tsx` + `TemplatesClient.tsx` |
| 9 | Template editor | `/templates/new`, `/templates/[id]/edit` | **DONE** | `src/app/(admin)/templates/new/page.tsx`, `templates/[id]/edit/page.tsx`, `_TemplateEditor.tsx` |
| 10 | Campaigns list | `/campaigns` | **DONE** | `src/app/(admin)/campaigns/page.tsx` + `_components/CampaignsTable.tsx` |
| 11 | Campaign editor | `/campaigns/new`, `/campaigns/[id]/edit` | **DONE** | `src/app/(admin)/campaigns/new/page.tsx`, `campaigns/[id]/edit/page.tsx`, `_components/CampaignEditor.tsx` |
| 12 | Campaign schedule/send | `/campaigns/[id]/send` | **DONE** | `src/app/(admin)/campaigns/[id]/send/page.tsx` + `_components/SendPanel.tsx` |
| 13 | Campaign report | `/campaigns/[id]/report` | **DONE** | `src/app/(admin)/campaigns/[id]/report/page.tsx` + `_components/RecipientsTable.tsx` |
| 14 | Settings / SMTP | `/settings/smtp` | **DONE** | `src/app/(admin)/settings/smtp/page.tsx` |
| 15 | Settings / Users | `/settings/users` | **DONE** | `src/app/(admin)/settings/users/page.tsx` |

**All 15 screens are DONE.**

---

## F — 3 PUBLIC TOKEN ROUTES

| # | Endpoint | Route | Status | Path |
|---|---|---|---|---|
| 16 | Unsubscribe page | `/unsubscribe/[token]` | **DONE** | `src/app/(public)/unsubscribe/[token]/page.tsx` + `page.module.css` |
| 17 | Open pixel | `GET /t/o/[token]` | **DONE** | `src/app/t/o/[token]/route.ts` — 1×1 GIF, `Cache-Control: no-store` |
| 18 | Click redirect | `GET /t/c/[token]?url=` | **DONE** | `src/app/t/c/[token]/route.ts` — http/https guard, 302 redirect |

**All 3 public routes are DONE.**

---

## G — DESIGN-SYSTEM WIRING

| Item | Status | Path | Notes |
|---|---|---|---|
| `docs/tokens.css` | **DONE** | `docs/tokens.css` | Full token layer: brand colors, type scale, spacing, component slots |
| `docs/design-tokens.json` | **DONE** | `docs/design-tokens.json` | Machine-readable |
| `docs/design-dna.md` | **DONE** | `docs/design-dna.md` | Mailchimp-style visual DNA reference |
| `globals.css` wiring | **DONE** | `src/app/globals.css` | `@import "../../docs/tokens.css"` at top — tokens.css is the single source of truth |
| UI components CSS | **DONE** | `src/components/ui/components.css` | Component-level styles |
| UI kit components | **DONE** | `src/components/ui/` | 16 components: Badge, Button, Card, EmptyState, Form (Field/Input/Textarea/Select/Checkbox/Toggle), Modal, PageHeader, Pagination, Sidebar, Spinner, StatTile, StatusPill, Table (+ SortableTh/RowActions/IconButton), Tabs, Toast (+ ToastProvider/useToast), Topbar. Barrel export `index.ts` |
| Token consumption | **DONE** | Throughout | `var(--token)` used consistently; no hardcoded color/spacing values |
| Tailwind | **N/A** | — | Not used — plain CSS + CSS Modules per contract |

**Design tokens are fully wired: docs/tokens.css → src/app/globals.css → components.**

---

## KNOWN ISSUES (wave-2 targets)

| Issue | Severity | Location | Action |
|---|---|---|---|
| `server-only` package missing | Low | `package.json` | `npm install server-only` then restore imports in `src/lib/auth.ts` + `src/lib/mailer.ts` |
| No zod validation on `src/lib/env.ts` | Low | `src/lib/env.ts` | Add zod schema for fail-fast on bad env; currently falls back to empty strings |
| `setTimeout(res` stray file | Low | `./setTimeout(res` | `git rm "setTimeout(res"` and commit |
| No test suite | Low | `package.json` | `npm test` echoes "No tests yet" — add vitest/jest and at minimum unit tests for lib helpers |
| `CampaignEditor` body is `<textarea>` | Info | `src/app/(admin)/campaigns/_components/CampaignEditor.tsx` | Contract does not require rich editor; `markdown` content_type has no preview in editor — fine for v1 |
