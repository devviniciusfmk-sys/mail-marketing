# Flow #7 — Abertura → Evento OPEN

**Verifier:** oc-qa (pane-312) · 2026-09-07  
**Lane:** F-226..F-230  
**Verdict: PASS**

---

## Checklist

| # | Check | Result |
|---|---|---|
| 1 | Login fresh (admin@example.com / change-me-now) | ✅ PASS — `{"ok":true}` HTTP 200 |
| 2 | Contact + list + member created (suffix -r7) | ✅ PASS — all 201 |
| 3 | Campaign -r7 created with `trackOpens:true` | ✅ PASS — campaign id `ab9501bb` |
| 4 | SMTP pointing at MailHog (localhost:1025) | ✅ PASS — verified via `/api/settings/smtp` |
| 5 | Campaign sent; `campaign_sends.status = sent` | ✅ PASS — status `sent`, attempts=1 |
| 6 | Email delivered to MailHog | ✅ PASS — found in `/api/v2/messages` |
| 7 | Tracking pixel URL present in HTML part | ✅ PASS — `http://localhost:3000/t/o/ynSUbvZHIGa0V2pM8tTM9RtP_lCnKKcg` |
| 8 | GET `/t/o/[token]` returns HTTP 200 + `image/gif` | ✅ PASS — 200 OK, `Content-Type: image/gif`, 42 bytes (valid GIF89a 1×1) |
| 9 | `events` row inserted (type=open) | ✅ PASS — 1 event, type=open, contactId matches |
| 10 | Campaign report shows `opens:1, uniqueOpens:1` | ✅ PASS — totals confirmed via `/api/campaigns/[id]/report` |

---

## Evidence

### Fixture IDs
- Contact: `462b5102-d6e9-40ce-86d5-e9aaa2b1fa36` (flow7-r7@mailhog.local)
- List: `4534ee2b-20d0-4c47-803b-a80f131d5816` (Flow7-r7 List)
- Campaign: `ab9501bb-52ed-4ec0-b09c-034064ff1764` (Flow7-r7 Open Tracking)
- CampaignSend: `24a413a8-acb0-4066-805f-92524b98e83e`
- send_token: `ynSUbvZHIGa0V2pM8tTM9RtP_lCnKKcg`

### Tracking pixel URL (from MailHog HTML body, QP-decoded)
```
http://localhost:3000/t/o/ynSUbvZHIGa0V2pM8tTM9RtP_lCnKKcg
```

### Pixel response
```
HTTP 200 OK
Content-Type: image/gif
Content-Length: 42
Body: GIF89a 1×1 transparent pixel (hex: 47 49 46 38 39 61 01 00 01 00 ...)
```

### Open event (from /api/events?campaignId=...)
```json
{
  "type": "open",
  "campaignId": "ab9501bb-52ed-4ec0-b09c-034064ff1764",
  "contactId": "462b5102-d6e9-40ce-86d5-e9aaa2b1fa36",
  "occurredAt": "2026-09-07T18:43:54.250Z"
}
```

### Campaign report totals
```json
{
  "recipients": 1,
  "sent": 1,
  "opens": 1,
  "uniqueOpens": 1,
  "clicks": 0,
  "unsubscribes": 0
}
```

---

## Findings

No findings in lane F-226..F-230. All checks passed.

---

## Notes

- **Bound skills `qa-finding-protocol` and `oc-browser` were reported as Unknown** by the Skill tool. Verification was performed via curl/API/DB-API without the browser layer, satisfying the task constraint (NO screenshots, verify via DB/API/curl).
- The queue worker (`npm run worker`) is a standalone process separate from the Next.js server. The send API only materializes sends; the worker drains the queue on a 5s tick. The worker was confirmed running (send transitioned to `sent` within ~45s of trigger).
- The send_token in the pixel URL (`ynSUbvZHIGa0V2pM8tTM9RtP_lCnKKcg`) matches the `campaign_sends.send_token` recorded in the DB, confirming the correct token routing.
