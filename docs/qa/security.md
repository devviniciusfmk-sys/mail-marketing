# Security QA Report — Minimum Security Checklist

**Date:** 2026-09-07  
**App:** mail-marketing (Next.js 14 + Prisma + Postgres)  
**Reviewer lane:** F-301..F-349  

---

## Check 1: Admin routes and API endpoints require a session

**Result: ✅ PASS**

All admin HTML routes redirect to `/login` (HTTP 307) and all API routes return HTTP 401 when accessed without a session cookie.

### Admin HTML pages (no cookie → 307 redirect to /login)

```
curl -sD- -o/dev/null http://localhost:3000/dashboard
→ HTTP/1.1 307 Temporary Redirect  Location: /login

curl -sD- -o/dev/null http://localhost:3000/contacts
→ HTTP/1.1 307 Temporary Redirect  Location: /login

curl -sD- -o/dev/null http://localhost:3000/campaigns
→ HTTP/1.1 307 Temporary Redirect  Location: /login

curl -sD- -o/dev/null http://localhost:3000/settings/smtp
→ HTTP/1.1 307 Temporary Redirect  Location: /login

curl -sD- -o/dev/null http://localhost:3000/settings/users
→ HTTP/1.1 307 Temporary Redirect  Location: /login

curl -sD- -o/dev/null http://localhost:3000/lists
→ HTTP/1.1 307 Temporary Redirect  Location: /login

curl -sD- -o/dev/null http://localhost:3000/templates
→ HTTP/1.1 307 Temporary Redirect  Location: /login
```

### API routes (no cookie → 401 + no data)

```
curl -s http://localhost:3000/api/contacts
→ HTTP 401  {"ok":false,"error":"Unauthorized"}

curl -s http://localhost:3000/api/campaigns
→ HTTP 401  {"ok":false,"error":"Unauthorized"}

curl -s http://localhost:3000/api/lists
→ HTTP 401  {"ok":false,"error":"Unauthorized"}

curl -s http://localhost:3000/api/templates
→ HTTP 401  {"ok":false,"error":"Unauthorized"}

curl -s http://localhost:3000/api/users
→ HTTP 401  {"ok":false,"error":"Unauthorized"}

curl -s http://localhost:3000/api/dashboard/stats
→ HTTP 401  {"ok":false,"error":"Unauthorized"}

curl -s http://localhost:3000/api/settings/smtp
→ HTTP 401  {"ok":false,"error":"Unauthorized"}
```

**Mechanism:** `requireAdmin()` (page routes, via `src/lib/auth.ts`) calls `redirect("/login")` when no session exists. `requireAdminApi()` (API routes, via `src/lib/api.ts`) throws `HttpError(fail("Unauthorized", 401))`. Both are called at the top of every protected handler. No `middleware.ts` exists — auth is enforced per-route (architectural note: any future route must include the auth call or it will be unprotected by default).

---

## Check 2: Unsubscribe & tracking tokens are NOT guessable

**Result: ✅ PASS**

All opaque tokens use `randomBytes(24).toString("base64url")` — 192 bits of cryptographic entropy. Tokens are not sequential DB IDs.

**Source:** `src/lib/tokens.ts`
```ts
import { randomBytes } from "crypto";
export function generateToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}
```

Token assignments:
- `contact.unsubscribeToken` — set in `POST /api/contacts` via `generateToken()` (`src/app/api/contacts/route.ts:63`)
- `contact.trackingToken` — set in `POST /api/contacts` via `generateToken()` (`src/app/api/contacts/route.ts:64`)
- `campaignSend.sendToken` — set in `materializeCampaignSends()` via `generateToken()` (`src/lib/queue.ts:69`)

All three token types are cryptographically random, not enumerable.

---

## Check 3: Unsubscribe works WITHOUT login

**Result: ✅ PASS**

The public unsubscribe page and API endpoint are accessible without authentication.

```
curl -s -w "\nHTTP_CODE:%{http_code}" http://localhost:3000/unsubscribe/test-token
→ HTTP_CODE:200  (renders "Invalid link" — correct for a non-existent token, page accessible without auth)
```

**Source:** `src/app/api/unsubscribe/[token]/route.ts` — no `requireAdminApi()` call; explicitly documented as a public route. Logic is in `src/lib/unsubscribe.ts`.

---

## Check 4: No committed secrets

**Result: ✅ PASS**

| Check | Result |
|---|---|
| `.env` tracked by git? | NO — `git ls-files .env` returns empty; `.gitignore` explicitly lists `.env` and `.env*.local` |
| `.env.example` has placeholder values? | YES — `SESSION_SECRET=change-me-to-a-long-random-string-min-32-chars`, `ADMIN_PASSWORD=change-me-now`, `SMTP_PASS=your-app-password` |
| Hardcoded API keys/secrets in source? | NONE found — grep for `sk-`, `pk-`, `ghp_`, `AIza`, `eyJ` patterns and value patterns returned no hits in `src/` |
| Git history contains `.env`? | NO — no commits exist yet in this repository |

> **Note:** `.env.example` contains `DATABASE_URL=postgres://mailer:mailer@db:5432/mailmarketing` — these are docker-compose default credentials (the `db` service hostname). They are development defaults and not real production credentials, but they should be documented clearly as such. Not a blocking finding.

---

## Findings

### F-301 — Open redirect on click-tracking endpoint (média)

**Status: aberto** | File: `src/app/t/c/[token]/route.ts`

The `/t/c/[token]?url=<target>` endpoint redirects to the caller-supplied URL without verifying that the `sendToken` is valid. An attacker can use the app's domain as an open redirector to phishing pages.

**Reproduction:**
```bash
curl -sD- -o/dev/null "http://localhost:3000/t/c/fakejunktoken?url=https://example.com"
# → HTTP/1.1 302 Found
# → location: https://example.com/
```

**Root cause:** `recordEvent()` is called best-effort and the redirect is issued regardless of whether the token resolves to a real `campaign_sends` row. The `safeTarget()` function correctly blocks `javascript:` and `data:` URIs, but it does not enforce that only URLs from known campaigns are served.

**Suspect code:** `src/app/t/c/[token]/route.ts:32` — redirect fires unconditionally using `target ?? APP_URL`.

---

## Summary

| Check | Status | Notes |
|---|---|---|
| (1) Admin routes require session | ✅ PASS | 7 pages → 307/login; 7 API → 401 |
| (2) Tokens not guessable | ✅ PASS | 192-bit crypto random via `randomBytes` |
| (3) Unsubscribe without login | ✅ PASS | Public page returns 200, no auth wall |
| (4) No committed secrets | ✅ PASS | .env gitignored, placeholders in .env.example |
| **F-301 Open redirect** | ⚠️ OPEN | Medium severity — click tracker redirects any URL with fake token |
