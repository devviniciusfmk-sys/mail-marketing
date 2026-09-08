# Feature Map — Reference Snapshot (Listmonk & Mailchimp)

> **Purpose:** ground the v1 data contract and screen/flow lists in what the two category
> leaders actually do. This is a **reference snapshot for orientation, not a copy**. Scope is
> filtered to our v1 only: contacts/lists + CSV import, templates + campaigns with scheduling
> and send-to-a-list, unsubscribe + open/click tracking, and a send queue with rate limit + retry.
>
> **Method:** Listmonk was probed live on the public demo (`https://demo.listmonk.app`, v6.2.0,
> logged in as the pre-filled `admin` account) reading page **text** on each main screen.
> Mailchimp was probed via its public help/product docs (status pages and contact docs).
> Captured 2026-09-07.

---

## 1. Listmonk (self-hosted, open-source — our closest analogue)

Listmonk is the single most relevant reference: it is self-hosted, single-binary, Postgres-backed,
SMTP-sending, admin-auth'd — essentially the shape of product we are building. What follows is what
was observed live.

### 1.1 Information architecture (top nav)

A single left/top nav with a flat set of sections:

- **Dashboard** — headline counters only: total Subscribers (with *Blocklisted* and *Orphans*
  sub-counts) and *Messages sent*. Deliberately sparse.
- **Lists** — table of lists.
- **Subscribers** — table of all subscribers, global search + advanced query, import, export.
- **Campaigns** — expands to a sub-menu: **All campaigns**, **Create new**, **Media**,
  **Templates**, **Analytics**.
- **Users** — admin users & roles.
- **Settings** — grouped config (see below).

Density is low-to-medium: mostly dense data tables (list/table rows with inline status pills) and
one big multi-tab form for campaign compose. No dashboards-with-charts sprawl.

### 1.2 Screen-by-screen (what lives on each)

- **Lists** — columns: *Name*, *Type* (`Private` / `Public`), opt-in mode
  (`Single opt-in` / `Double opt-in`), *Subscribers* count broken down inline into
  **Confirmed / Unconfirmed / Unsubscribed**, tags, *Created*, *Updated*. Actions: *New*,
  *View archived*, and for double-opt-in lists a *Send opt-in campaign* shortcut. So a list carries
  both a visibility type and an opt-in policy, and membership counts are stateful per list.
- **Subscribers** — columns: *E-mail*, *Name*, *Lists* (each list the subscriber belongs to shown
  as a pill with **that membership's** status: `Confirmed` / `Unconfirmed` / `Unsubscribed`, or no
  pill for single-opt-in), *Created*, *Updated*. Actions: *New*, *Advanced* (raw SQL-ish query),
  *Export*. Key observation: **subscription status is per (subscriber, list) pair, not per
  subscriber** — one person can be Confirmed on one list and Unsubscribed on another.
- **Import subscribers** — *Mode* (`Subscribe` / `Blocklist`), *Status* to assign
  (`Unconfirmed` / `Confirmed`), *CSV delimiter*, *Overwrite user info*, *Overwrite subscription
  status*, target *Lists*, and a CSV/ZIP drop zone. Expected CSV headers: `email, name, attributes`
  where `attributes` is a JSON blob. Import runs as a background job (Listmonk shows a live
  progress log with pending/processing/done/failed style states while it ingests).
- **Campaigns → Create new / editor** — a multi-tab form: **Campaign** / **Content** /
  **Attributes** / **Archive**. Fields: *Name*, *Subject*, *From address*, *Lists* (multi-select,
  the send target), *Messenger* (`email`), *Format* (`Rich text` / `Raw HTML` / `Markdown` /
  `Plain text` / `Visual`), *Tags*, and **Send later** (schedule toggle + datetime). Also
  *Set custom headers*, *Send test message* (to existing subscribers only), and the primary *Send*.
- **Campaigns → All campaigns** — table of campaigns with their status and headline stats.
- **Campaigns → Analytics** — per-campaign views: sends, **views (opens)**, **clicks**, bounces,
  over time. This is the tracking read-model.
- **Templates** — columns *Name*, *Type*, *ID*. Types observed: `Campaign / HTML`,
  `Campaign / Visual`, `Transactional`. Templates use Go-template placeholders like
  `{{ .Subscriber.Name }}` and wrap campaign content.
- **Media** — uploaded images/assets for use in content.
- **Settings** — tabbed: *General*, *Performance*, *Privacy*, *Security*, *Media uploads*,
  **SMTP**, *Bounces*, *Messengers*, *Appearance*. General holds **Root URL** ("public URL of the
  installation, no trailing slash" — used to build tracking/unsubscribe links), **Default `from`
  email**, admin notification e-mails, and the opt-in toggles (*Enable public subscription page*,
  *Send opt-in confirmation*, *Ask for double opt-in confirmation*). **SMTP** holds host/port/auth/
  TLS/max-connections/retries — SMTP is server config, not per-campaign.

### 1.3 Key flows (as observed)

1. **Create list** → choose Public/Private + Single/Double opt-in.
2. **Import contacts** → upload CSV into one or more lists, assign initial status
   (Unconfirmed/Confirmed), background job processes rows.
3. **Build campaign** → pick lists, subject, from, format, write/select template content.
4. **Schedule / send** → either *Send* now or *Send later* at a datetime (status → scheduled).
5. **Track** → Analytics shows opens/clicks/bounces; individual subscribers show per-list status.
6. **Unsubscribe** → every campaign email carries an unsubscribe link to a public page that flips
   that (subscriber, list) membership to `Unsubscribed`; a global blocklist also exists.

### 1.4 Important STATES (Listmonk)

- **Campaign:** `draft` → `scheduled` → `running` → `finished`; plus `paused` (from running) and
  `cancelled`. (Listmonk labels the active state "running"; we rename to `sending` for v1 — see
  synthesis.)
- **Subscriber (global):** `enabled` / `disabled` / `blocklisted`.
- **Per-list membership (subscription):** `unconfirmed` / `confirmed` / `unsubscribed`.
- **List:** type `public` / `private`; opt-in `single` / `double`; plus archived flag.
- **Import job:** effectively `pending` → `processing` → `done` / `failed` (live progress log).
- **Template type:** `campaign`(html) / `visual` / `transactional`.

---

## 2. Mailchimp (SaaS, category leader — reference for polish & vocabulary)

Mailchimp is not self-hostable and is far larger in scope (automations, journeys, ads, commerce,
websites). We ignore all of that and take only the pieces that map to v1: its contact-status model,
its campaign-status model, and its campaign-builder step order. Probed via public help docs.

### 2.1 Information architecture (relevant slice)

- **Audience** (Mailchimp's word for a list) — contact table, with **tags**, **groups**, and
  **segments** layered on top; signup forms; import.
- **Campaigns** — the campaign list and the **campaign builder**.
- **Content Studio / templates** — reusable designs and a drag-and-drop editor.
- **Reports** — opens, clicks, bounces, unsubscribes per campaign.

Density is high and wizard-driven: Mailchimp leans on a **step-checklist campaign builder** ("To",
"From", "Subject", "Content", then "Schedule/Send") rather than one long form.

### 2.2 Contact / subscriber STATES (from Mailchimp docs)

Mailchimp's contact status model is richer than ours needs to be, but instructive:

| Mailchimp status | Meaning | Counts toward billing | Can receive marketing |
| --- | --- | --- | --- |
| **Subscribed** | Opted in to marketing | yes | yes |
| **Unsubscribed** | Previously opted in, opted out | yes | no (transactional only) |
| **Non-subscribed** | Interacted but never opted in | yes | no |
| **Pending / Unconfirmed** | Completed signup, not yet confirmed opt-in; auto-deleted after 60d | no | no |
| **Cleaned** | Hard-bounced / repeatedly soft-bounced, undeliverable | no | no |
| **Archived** | Removed from audience, data retained, cannot be contacted | no | no |
| **Deleted** | Permanently erased (GDPR) | n/a | n/a |

### 2.3 Campaign STATES (from Mailchimp docs)

- **Draft** — being edited, not sent.
- **Scheduled** — set to send at a future date/time (paid feature in MC; free for us).
- **Sending** — actively being delivered.
- **Sent** — delivery completed.
- **Paused** — held mid-send / mid-automation; resumable.
- (**Ongoing / Canceled** exist for automations, out of v1 scope.)

### 2.4 Campaign builder step order (what to schedule)

`To` (pick audience/segment) → `From` (name + email) → `Subject` → `Content` (design/template) →
`Schedule or Send now`. Mailchimp gates "Send" behind a completeness checklist (all steps green).

### 2.5 CSV import (Mailchimp)

Upload CSV → **map columns** to fields → choose target audience + tags + status to assign → import
runs and reports added/updated/skipped counts. Column mapping is the notable extra vs Listmonk's
fixed-header approach.

---

## 3. What we adopt for v1 (synthesis)

**From Listmonk (our backbone — self-hosted shape):**

- Flat nav: Dashboard, Contacts, Lists, Templates, Campaigns, Settings — no wizard sprawl.
- **Per-membership subscription status** (status lives on the `list_members` join, not on the
  contact) — this is the single most important structural borrow. One contact, many lists, each
  with its own state.
- List has an **opt-in policy** (single/double) but for v1 we ship **single opt-in only** and keep
  the `double` value reserved (see card-do-produto premise refinement).
- **SMTP is instance config**, not per-campaign — but we store it in DB (`smtp_settings`) so it's
  editable in the panel *and* overridable by env vars.
- **Root/App URL** is the anchor for building tracking + unsubscribe links → our `APP_URL` env.
- Templates **wrap** campaign content and expose merge placeholders (`{{name}}`, `{{unsubscribe_url}}`).
- Import as a **background job** with pending/processing/done/failed states and added/skipped counts.
- Analytics = opens + clicks + bounces per campaign.

**From Mailchimp (vocabulary & polish):**

- **Contact status vocabulary**: `enabled` (≈ Subscribed), `unconfirmed` (≈ Pending),
  `unsubscribed`, `bounced` (≈ Cleaned). We drop Non-subscribed / Archived / Deleted-as-status as
  out of scope (hard delete is a plain row delete).
- **Campaign status vocabulary**: `draft / scheduled / sending / sent / paused / failed` — we take
  Mailchimp's "sending"/"sent" wording over Listmonk's "running"/"finished" because it reads
  clearer, and add `failed` for the queue-exhausted case.
- **Builder step order** informs our Campaign editor UX (To → From → Subject → Content → Schedule),
  even though we implement it as one screen with sections rather than a gated wizard.
- **Column mapping on import** is a nice-to-have; v1 uses fixed headers (`email,name,attributes`)
  like Listmonk to keep it simple, with mapping deferred to v2.

**What we explicitly leave out of v1:** automations/journeys, segments/groups beyond flat lists,
ads/commerce/websites, multi-messenger (SMS), transactional API, A/B testing, and the global
blocklist as a separate concept (an `unsubscribed`/`bounced` contact status + `unsubscribes` table
covers suppression for v1).
