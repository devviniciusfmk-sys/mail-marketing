# QA Report — Flow #8: Click Event + Redirect (+ F-301 re-verify)

**Date:** 2026-09-07
**Reviewer lane:** F-231..F-235
**Status:** PASS (with one low-severity observation — F-231)

---

## Environment

| Item | Value |
|---|---|
| App | http://localhost:3000 |
| MailHog | http://localhost:8025 |
| Fixtures suffix | `-r8` |
| Contact | test-r8@example.com (id=bc15ba59-a5ae-4763-bb8e-66a1213fa20b) |
| List | List-r8 (id=67dcb332-0e78-43f6-899d-6bf4e57e74da) |
| Template | Template-r8 (id=b2959683-6146-4f58-aad4-b680c083655d) |
| Campaign | Campaign-r8 (id=913a1c29-d2be-46cc-8120-0f64be9ed9e6) |
| campaign_send | id=ca13aa46-211d-4fcc-878e-f5f370ee0caf, sendToken=avSoFjL4ZLJ3ILhf8grtXag4iE4_JdHJ |

---

## Pyramid Checks

### Layer 0 — Setup / Delivery

| Check | Result | Notes |
|---|---|---|
| Fresh login via POST /api/auth/login | ✅ PASS | 200 ok, mm_session cookie set |
| Create contact test-r8@example.com | ✅ PASS | 201 created |
| Create list + add member (confirmed) | ✅ PASS | 201 created, 201 member |
| Create template (bodyHtml with link) | ✅ PASS | 201 created |
| Create campaign with templateId | ✅ PASS | status=draft |
| Send campaign (POST /api/campaigns/[id]/send) | ✅ PASS | queued=1, skipped=0 |
| campaign_send reached status=sent | ✅ PASS | sentAt=2026-09-07T18:41:45Z |
| Email delivered to MailHog (test-r8@example.com) | ✅ PASS | 1 message found |

### Layer 1 — Click URL extraction + request

| Check | Result | Notes |
|---|---|---|
| /t/c/[sendToken]?url=[target] present in email HTML | ✅ PASS | Found on unsubscribe footer link (rewritten by trackClicks) |
| GET /t/c/[validToken]?url=[target] → HTTP 302 | ✅ PASS | Status 302 confirmed |
| Redirect Location is correct stored URL | ✅ PASS | Location: http://localhost:3000/unsubscribe/X0qDkQlru7YaZp0xtEpCMUFKbHZjMvly |
| CLICK event recorded in events table | ✅ PASS | type=click, campaignSendId=ca13aa46..., contactId=bc15ba59..., url=correct |

### Layer 2 — F-301 Re-verification (invalid token)

| Check | Result | Notes |
|---|---|---|
| Short fake token (FAKEJUNKTOKEN123456789ABC) + attacker URL | ✅ CLOSED | 302 → http://localhost:3000/ (NOT to attacker URL) |
| Structurally-plausible fake token (30 base62 chars) + attacker URL | ✅ CLOSED | 302 → http://localhost:3000/ (NOT to attacker URL) |
| Route logic confirmed | ✅ | src/app/t/c/[token]/route.ts:32 — only redirects to target when result.found=true |

---

## Findings

### F-231 — Unsubscribe footer link wrapped in click tracking

**Category:** funcional | **Severidade:** baixa | **Status:** aberto

- **Tela:** src/lib/render.ts:97
- **Passos:**
  1. Send any campaign with `trackClicks=true` (default).
  2. Observe the auto-added unsubscribe footer in the delivered email HTML.
  3. The unsubscribe `<a href="http://localhost:3000/unsubscribe/[token]">` is rewritten to `/t/c/[sendToken]?url=http%3A%2F%2Flocalhost%3A3000%2Funsubscribe%2F[token]`.
- **Esperado:** The unsubscribe link should be excluded from click-tracking rewrites so that unsubscribe actions are not counted as link clicks. Unsubscribes already have their own tracking in the `unsubscribes` table.
- **Observado:** `rewriteLinksForClickTracking` at render.ts:97 rewrites ALL `<a href="http(s)://...">` links including the auto-inserted unsubscribe footer, creating a click event for every unsubscribe action. Verified in events API: click event url=`http://localhost:3000/unsubscribe/X0qDkQlru7YaZp0xtEpCMUFKbHZjMvly` recorded for campaign_send ca13aa46. This inflates click metrics.

---

## F-301 — Re-verification Result

**Previous status:** `corrigido`
**New status:** `verificado`

**Evidence:**
- `GET /t/c/FAKEJUNKTOKEN123456789ABC?url=https%3A%2F%2Fattacker.com%2Fphishing` → `302 Location: http://localhost:3000/` ✅
- `GET /t/c/abcdefghijklmnopqrstuvwxyz1234?url=https%3A%2F%2Fattacker.com%2Fevil` → `302 Location: http://localhost:3000/` ✅
- Route code (src/app/t/c/[token]/route.ts:32) confirms: `destination = (result.found ? target : null) ?? APP_URL` — invalid token → `found=false` → redirects to home, not to caller-supplied URL. F-301 is CLOSED.

---

## Summary

| Metric | Result |
|---|---|
| Click event recorded? | YES — campaignSendId + contactId linked |
| Redirect correct (302 to stored URL)? | YES |
| F-301 closed? | YES — CLOSED (verificado) |
| Blocking finding? | NO |
| Observation | F-231 (low): unsubscribe link inflates click metrics |
