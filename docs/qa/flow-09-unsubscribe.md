# Flow #9 — Unsubscribe + Suppression QA Report

**Date:** 2026-09-07  
**Fixtures suffix:** `-r9`  
**Verdict:** PASS (supressão funcional) com finding médio F-236

---

## Checklist

| Check | Resultado | Evidência |
|---|---|---|
| Email entregue via campanha 1 | ✅ PASS | MailHog: 1 msg para unsub-r9@mailtest.local, subject "Flow9 Test R9" |
| `/unsubscribe/[token]` acessível sem auth | ✅ PASS | GET HTTP 200 sem cookie; exibe email do contato |
| POST unsubscribe sem auth | ✅ PASS | `POST /api/unsubscribe/XMrNqNo3UYrjaBKTOdnxHX76KicU_iPA` → 200 `{ok:true, alreadyUnsubscribed:false}` |
| contact.status = unsubscribed | ✅ PASS | `GET /api/contacts/317d1e1c-...` → `"status":"unsubscribed"` |
| Campanha 2: nenhum email entregue | ✅ PASS | MailHog: 0 msgs adicionais para unsub-r9; campaign2 sentCount=0 |
| Supressão: row `skipped` em campaign_sends | ❌ FAIL | Nenhum row criado; total=0, skipped=0 → ver F-236 |

---

## Detalhes das verificações

### 1. Envio campanha 1 (fixture: Campaign R9 First)

- Campaign ID: `8e630d29-21b8-424b-8c88-f4afd62fa46f`
- Send: `queued:1, skipped:0, total:1`
- Resultado após worker: `status=sent, sentCount=1`
- Email em MailHog: confirmado

### 2. URL de unsubscribe no email

- Token no email (text part): `XMrNqNo3UYrjaBKTOdnxHX76KicU_iPA`  
- URL no email (text): `http://localhost:3000/unsubscribe/XMrNqNo3UYrjaBKTOdnxHX76KicU_iPA`  
- URL no email (HTML): click-tracked via `/t/c/[send_token]?url=http://localhost:3000/unsubscribe/[token]`  
- Nota: unsubscribeToken do contato (global, per-contact) — correto por spec

### 3. Página `/unsubscribe/[token]`

- GET sem cookie → HTTP 200 (não redireciona para login)
- Página exibe: "You're about to stop receiving emails at unsub-r9@mailtest.local"
- Formulário com botão "Yes, unsubscribe me"

### 4. POST unsubscribe (via API)

```
POST /api/unsubscribe/XMrNqNo3UYrjaBKTOdnxHX76KicU_iPA (sem cookie)
→ 200 {"ok":true,"data":{"email":"unsub-r9@mailtest.local","alreadyUnsubscribed":false}}
```

### 5. Status do contato após unsubscribe

```
GET /api/contacts/317d1e1c-07ef-41d9-9ab4-cbf026e57d70
→ "status": "unsubscribed"
```

### 6. Campanha 2 (fixture: Campaign R9 Second)

- Campaign ID: `09639860-4196-4582-a3a3-71ec13face36`
- Send response: `queued:0, skipped:0, total:0`
- `campaign_sends` para campanha 2: 0 rows
- Report: `recipients:0, sent:0, skipped:0`
- MailHog: nenhum email adicional para unsub-r9@mailtest.local

---

## Findings

| ID | Severidade | Status | Descrição |
|---|---|---|---|
| F-236 | média | aberto | Contato unsubscribed não materializado como row `skipped` em campaign_sends; sem trilha de auditoria de supressão |

---

## Handoff

- **Verdict:** PASS funcional (email suprimido corretamente) + finding médio F-236
- **status changed?** SIM — contact.status: enabled → unsubscribed
- **suppressed on next send?** SIM — 0 emails entregues na campanha 2
- **blocking finding?** NÃO — a supressão funciona; F-236 é trilha de auditoria ausente (médio)
