# QA Map — mail-marketing (generated 2026-09-07)

> Source: docs/card-do-produto.md · docs/BUILD-STATE.md · code inspection.
> All 18 screens DONE per BUILD-STATE.

---

## 1. SMTP / FAKE-MAIL SETUP

| Item | Value |
|---|---|
| Fake SMTP container | `mm-mail` (mailhog/mailhog) — already running |
| SMTP host:port | `localhost:1025` |
| Security | `none` (no auth, no TLS) |
| From email | `qa@mailmarketing.local` |
| MailHog web UI | **http://localhost:8025** |
| Configured via | `PATCH /api/settings/smtp` (verified 2026-09-07) |
| Test email send | CONFIRMED — message arrived in MailHog inbox |

---

## 2. SESSION MECHANISM

| Item | Value |
|---|---|
| Library | **iron-session** (not NextAuth) |
| Cookie name | `mm_session` |
| Cookie flags | HttpOnly · SameSite=Lax · Secure only in prod |
| Expiry | 7 days |
| Credential tested | admin@example.com / change-me-now → `{"ok":true}` |

---

## 3. SCREENS — EXACT ROUTES

| # | Screen | Route | Layout |
|---|---|---|---|
| 1 | Login | `/login` | (auth) |
| 2 | Dashboard | `/dashboard` | (admin) |
| 3 | Contacts list | `/contacts` | (admin) |
| 4 | Contact detail/edit | `/contacts/[id]` | (admin) |
| 5 | Contacts CSV import | `/contacts/import` | (admin) |
| 6 | Lists index | `/lists` | (admin) |
| 7 | List detail + members | `/lists/[id]` | (admin) |
| 8 | Templates list | `/templates` | (admin) |
| 9 | Template editor (new) | `/templates/new` | (admin) |
| 9b | Template editor (edit) | `/templates/[id]/edit` | (admin) |
| 10 | Campaigns list | `/campaigns` | (admin) |
| 11 | Campaign editor (new) | `/campaigns/new` | (admin) |
| 11b | Campaign editor (edit) | `/campaigns/[id]/edit` | (admin) |
| 12 | Campaign schedule/send | `/campaigns/[id]/send` | (admin) |
| 13 | Campaign report | `/campaigns/[id]/report` | (admin) |
| 14 | Settings / SMTP | `/settings/smtp` | (admin) |
| 15 | Settings / Users | `/settings/users` | (admin) |
| 16 | Public unsubscribe | `/unsubscribe/[token]` | (public) |
| 17 | Open pixel (endpoint) | `GET /t/o/[token]` | — |
| 18 | Click redirect (endpoint) | `GET /t/c/[token]?url=` | — |

---

## 4. STATE TRANSITIONS — CAMPAIGN STATUS

```
draft ──→ scheduled    (set scheduled_at, not yet fired)
draft ──→ sending      (send-now clicked)
scheduled ──→ sending  (scheduler fires or admin sends immediately)
sending ──→ sent       (all campaign_sends reach terminal state)
sending ──→ paused     (admin pause)
paused ──→ sending     (admin resume)
sending ──→ failed     (unrecoverable SMTP config error)
```

No transition out of `sent` or `failed`.

### campaign_sends.status transitions

```
queued ──→ sending     (worker picks row)
sending ──→ sent       (SMTP accepted)
sending ──→ queued     (retryable failure: attempts++, last_error set, next_attempt_at = now()+backoff)
queued → failed        (attempts ≥ max_attempts=3)
(materialization time) → skipped  (contact suppressed; skipped_reason set)
```

---

## 5. FLOWS — STATE MAP (13 flows)

| # | Flow | Entry | Key state changes |
|---|---|---|---|
| 1 | Admin login | POST `/api/auth/login` | `users.last_login_at` updated; `mm_session` cookie set |
| 2 | Import CSV | POST `/api/contacts/import` | job pending→processing→done\|failed; upserts `contacts` (enabled) + `list_members` (confirmed) |
| 3 | Create list + add members | POST `/api/lists` + `/api/lists/[id]/members` | `lists` row; `list_members` rows (confirmed) |
| 4 | Compose + schedule campaign | POST `/api/campaigns` + `/api/campaigns/[id]/schedule` | `campaigns` draft→scheduled; `campaign_lists` rows; `scheduled_at` set |
| 5 | Send now | POST `/api/campaigns/[id]/send` | Materializes `campaign_sends` (queued/skipped); campaign draft\|scheduled→sending |
| 6 | Queue drain (rate + retry) | Worker tick every 5 s | `campaign_sends` queued→sending→sent\|queued(retry)→failed; rate = ceil(ratePerMin/12) per tick; backoff = base×2^(attempts-1) |
| 7 | Pause / resume | POST `/api/campaigns/[id]/pause` or `/resume` | campaign sending→paused or paused→sending |
| 8 | Open tracking | GET `/t/o/[token]` | inserts `events` (type=open); returns 1×1 GIF |
| 9 | Click tracking | GET `/t/c/[token]?url=` | inserts `events` (type=click, url saved); 302→original URL |
| 10 | Unsubscribe | GET+POST `/api/unsubscribe/[token]` | inserts `unsubscribes` (scope=global); flips `contacts.status→unsubscribed`; future sends skipped |
| 11 | Bounce (v1 minimal) | SMTP hard fail | `campaign_sends→failed`; may flip `contacts.status→bounced` |
| 12 | Campaign report | GET `/api/campaigns/[id]/report` | Aggregates `campaign_sends` by status + `events` counts + `unsubscribes` count |
| 13 | Configure & test SMTP | PATCH `/api/settings/smtp` + POST `/api/settings/smtp/test` | Updates `smtp_settings` row; sends test email via active transport |

---

## 6. EVENTS TABLE

| event.type | Trigger | Key field |
|---|---|---|
| `open` | Pixel `/t/o/:send_token` loaded | `occurred_at`, `user_agent`, `ip` |
| `click` | Redirect `/t/c/:send_token?url=` hit | `url`, `occurred_at` |

No `unsubscribe` event — unsubscribes stored in `unsubscribes` table (scope=global or list).

---

## 7. SUPPRESSION RULES (send-time skip)

A `campaign_send` is materialized as `skipped` if at send time:
- `contacts.status IN ('unsubscribed', 'bounced')`
- `list_members.status = 'unsubscribed'` (for that list)
- Duplicate contact in multiple target lists (deduped on `UNIQUE(campaign_id, contact_id)`)

`skipped_reason` values: `suppressed`, `unsubscribed`, `bounced`, `duplicate`

---

## 8. PUBLIC TOKENS

| Token | Scope | Where stored |
|---|---|---|
| `contacts.unsubscribe_token` | Global per contact | contacts table |
| `contacts.tracking_token` | Stable per contact | contacts table |
| `campaign_sends.send_token` | Per send | campaign_sends table |

All are URL-safe base62, ≥22 chars. Used for pixel / redirect / unsubscribe — no login required.

---

## 9. RATE LIMIT + RETRY CONFIG

| Setting | Default | Source |
|---|---|---|
| `smtp_settings.rate_per_minute` | 60 | env `SEND_RATE_PER_MINUTE` |
| Worker tick | 5 s | hard-coded in queue.ts |
| Sends per tick | `ceil(rate/12)` | queue.ts |
| `campaign_sends.max_attempts` | 3 | env `SEND_MAX_ATTEMPTS` |
| Backoff | `base × 2^(attempts-1)` | env `SEND_RETRY_BACKOFF_SECONDS` (base) |

---

## 10. API ROUTES (admin, all require mm_session cookie)

| Method | Path | Purpose |
|---|---|---|
| GET+POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout |
| GET+POST | `/api/contacts` | List / create contacts |
| GET+PATCH+DELETE | `/api/contacts/[id]` | Single contact |
| POST | `/api/contacts/import` | CSV import |
| GET+POST | `/api/lists` | List / create lists |
| GET+PATCH+DELETE | `/api/lists/[id]` | Single list |
| GET+POST | `/api/lists/[id]/members` | Members |
| PATCH+DELETE | `/api/lists/[id]/members/[memberId]` | Single member |
| GET+POST | `/api/templates` | Templates |
| GET+PATCH+DELETE | `/api/templates/[id]` | Single template |
| GET+POST | `/api/campaigns` | Campaigns |
| GET+PATCH+DELETE | `/api/campaigns/[id]` | Single campaign |
| POST | `/api/campaigns/[id]/send` | Send now |
| POST | `/api/campaigns/[id]/schedule` | Schedule |
| POST | `/api/campaigns/[id]/pause` | Pause |
| POST | `/api/campaigns/[id]/resume` | Resume |
| POST | `/api/campaigns/[id]/test` | Test email |
| GET | `/api/campaigns/[id]/report` | Stats |
| GET | `/api/campaigns/[id]/sends` | Per-recipient |
| GET+PATCH | `/api/settings/smtp` | SMTP config |
| POST | `/api/settings/smtp/test` | SMTP test send |
| GET+POST | `/api/users` | Admin users |
| PATCH+DELETE | `/api/users/[id]` | Single user |
| GET | `/api/dashboard/stats` | Dashboard counters |
| GET | `/api/health` | Health check |
| GET+POST | `/api/unsubscribe/[token]` | Public unsubscribe |
| GET | `/api/unsubscribes` | Unsubscribe list |
| GET | `/api/events` | Events list |

**Public (no auth):**
| Method | Path |
|---|---|
| GET | `/t/o/[token]` — open pixel |
| GET | `/t/c/[token]?url=` — click redirect |
| GET+POST | `/unsubscribe/[token]` — page |
