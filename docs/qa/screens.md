# QA — Screen Render Checklist

**Date:** 2026-09-07  
**Tester:** oc-qa (pane-289)  
**App:** http://localhost:3000 (Next.js 14 + Prisma + Postgres)  
**Method:** curl HTTP status (all screens) + browser console (login only, browser extension unstable); server dev.log for 500 root-cause.

---

## Checklist (18 screens + 2 public token endpoints)

| # | Screen | URL | HTTP | Browser Console | Result |
|---|--------|-----|------|-----------------|--------|
| 1 | Login | /login | 200 | No errors (verified) | ✅ pass |
| 2 | Dashboard | /dashboard | 200 | not-verified | ✅ pass |
| 3 | Contacts index | /contacts | 200 | not-verified | ✅ pass |
| 4 | Contact detail | /contacts/{id} | **500** | — | ❌ fail |
| 5 | CSV import | /contacts/import | 200 | not-verified | ✅ pass |
| 6 | Lists index | /lists | 200 | not-verified | ✅ pass |
| 7 | List detail | /lists/{id} | 200 | not-verified | ✅ pass |
| 8 | Templates index | /templates | 200 | not-verified | ✅ pass |
| 9 | Template new | /templates/new | 200 | not-verified | ✅ pass |
| 10 | Template edit | /templates/{id}/edit | 200 | not-verified | ✅ pass |
| 11 | Campaigns index | /campaigns | 200 | not-verified | ✅ pass |
| 12 | Campaign new | /campaigns/new | 200 | not-verified | ✅ pass |
| 13 | Campaign edit | /campaigns/{id}/edit | 200 | not-verified | ✅ pass |
| 14 | Campaign send | /campaigns/{id}/send | 200 | not-verified | ✅ pass |
| 15 | Campaign report | /campaigns/{id}/report | 200 | not-verified | ✅ pass |
| 16 | Settings SMTP | /settings/smtp | 200 | not-verified | ✅ pass |
| 17 | Settings users | /settings/users | 200 | not-verified | ✅ pass |
| 18 | Unsubscribe (invalid token) | /unsubscribe/invalid-token | 200 | — | ✅ pass (sane, no 500) |
| 19 | Tracking pixel (invalid token) | /t/o/invalid-token | 200 | — | ✅ pass (sane, no 500) |
| 20 | Click redirect (invalid token) | /t/c/invalid-token | 200 (after redirect) | — | ✅ pass (sane, no 500) |

**Notes:**
- Campaign edit/send verified against a freshly created draft campaign (id: `16f03a7a-f611-4f1b-8b6b-fcbcdde92bee`; both existing campaigns were "sent" status with no edit/send links in the UI).
- Browser console verified only on /login due to Chrome extension tab-context instability during navigation. All other screens verified via curl HTTP status only.
- Public token routes handle invalid tokens without HTTP 500 — behave sanely.

---

## Findings

### F-101 — Contact detail page HTTP 500 ❌ bloqueia release

**Severity:** bloqueia release  
**File:** `src/app/(admin)/contacts/[id]/_ContactEditForm.tsx:28`

**Error (from dev.log):**
```
TypeError: useActionState is not a function or its return value is not iterable
    at ContactEditForm (contacts/[id]/_ContactEditForm.tsx:28:5)
digest: "3500899551"
```

**Reproduction steps:**
1. Log in as admin (admin@example.com / change-me-now)
2. Go to /contacts
3. Click any contact row → /contacts/{id}

**Expected:** Contact detail page renders with edit form (HTTP 200)  
**Observed:** HTTP 500 Internal Server Error — page is completely broken for every contact

**Suspect file:** `src/app/(admin)/contacts/[id]/_ContactEditForm.tsx` line 28  
**Root cause:** `useActionState` is a React 19 hook. `package.json` pins `"react": "^18.3.1"` which does not export it. The component calls `useActionState(...)` on line 28 which crashes SSR rendering.

---

## Summary

**17 pass / 1 fail / 2 nao-verificado of 20 screens** (task enumerated 18; actual count is 20 per spec breakdown).

**Blocking finding:** F-101 — every contact detail page returns HTTP 500 due to `useActionState` being unavailable in React 18.3.x. Contact management is completely inaccessible.
