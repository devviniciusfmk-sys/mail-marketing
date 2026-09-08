# Build Decomposition — backend ∥ frontend (from H1 contract)

Source of truth: `docs/card-do-produto.md` (10 tables + locked enums, 18 screens, 13 flows). Visual contract: `docs/design-dna.md` + `docs/tokens.css` + `docs/design-tokens.json`. Repo hygiene: `docs/repo-requirements.md`.

## Lane 0 — Shared contract FIRST (blocks the A∥B fan-out until done)
Do this before parallelizing so both sides code against one seam:
- Scaffold the Next.js + TypeScript project + repo hygiene files (from `repo-requirements.md`: README, .env.example, docker-compose app+postgres, LICENSE MIT, CONTRIBUTING).
- Postgres schema + migrations for all 10 tables with the LOCKED enums from the card.
- Shared TypeScript types + API route signatures: contacts/lists/CSV-import, templates, campaigns/schedule, send-queue, tracking open/click, unsubscribe, smtp-settings, auth.

## Lane A — Backend (owns /api + db + queue + SMTP)
- CRUD for all entities.
- CSV import: streaming parse, dedup, contacts.status + import states (pending→processing→done/failed).
- Campaign scheduling (draft→scheduled).
- SEND QUEUE worker: rate limit + retry driving the campaign_sends state machine (queued→sending→sent/failed→retry) via attempts / last_error / next_attempt_at.
- SMTP send via nodemailer configured from env vars.
- Tracking: open pixel endpoint + click redirect endpoint recording `events`.
- Unsubscribe endpoint + suppression (contact.status→unsubscribed).
- Auth: admin session/login.

## Lane B — Frontend (owns UI, consumes tokens + shared types)
- Design system from `tokens.css` / `design-tokens.json`: base components — buttons, STATUS PILLS (draft/scheduled/sending/sent/paused/failed), data tables, forms, cards/stat tiles, modals, empty states.
- 15 admin screens + the public unsubscribe page (open pixel + click redirect are backend endpoints).
- Wired to the API contract (against mocks/types until backend lands).

## Anti-collision seam
`docs/card-do-produto.md` is the single source of truth for fields/enums/screens/flows — neither lane diverges from it. The 13 flows in the card are the QA acceptance targets. Lane 0 must finish before the A∥B fan-out to avoid collision on the contract.

## Suggested harness (builder chef decides final)
- Lane 0 + the send queue (the critical seam): opus / high.
- Routine CRUD + screens: sonnet / medium fan-out.
- Scaffolding / boilerplate: haiku / low.

---