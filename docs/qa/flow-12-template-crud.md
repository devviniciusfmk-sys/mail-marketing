# FLOW #12 — CRUD de Template
**Data:** 2026-09-07  
**Reviewer:** oc-qa (pane-307)  
**Resultado: PASS**

---

## Veredicto

**PASS** — todas as operações CRUD de template (Create / Read / Edit / Delete) persistem corretamente no banco. Nenhum blocking finding.

---

## Execução

### Autenticação
- `POST /api/auth/login` com `admin@example.com` / `change-me-now` → 200 OK, cookie de sessão obtido.

### CREATE
- `POST /api/templates` com `name="Flow12-r12"`, `subject`, `bodyHtml`, `type="campaign"`  
- Resultado: **201**, ID `1e858b5f-2632-4dc6-8748-7f22913a694f`, `createdAt` preenchido.  
- DB confirm: `SELECT id, name FROM templates WHERE id=...` → linha presente ✅

### READ
- `GET /api/templates/{id}` → **200**, retornou todos os campos idênticos ao inserido ✅  
- DB confirm: id, name, subject, type corretos ✅

### EDIT (PATCH)
- `PATCH /api/templates/{id}` com `name="Flow12-r12 edited"`, `subject` e `bodyHtml` alterados  
- Resultado: **200**, `updatedAt` avançou, `bodyText` intocado (campo não enviado) ✅  
- DB confirm: name e subject atualizados, `updatedAt` ≠ `createdAt` ✅

### DELETE
- `DELETE /api/templates/{id}` → **200** `{"deleted":true}` ✅  
- DB confirm: `SELECT COUNT(*) FROM templates WHERE id=...` → `0` ✅  
- `GET /api/templates/{id}` pós-delete → **404** ✅  
- `GET /api/templates` (list) → template `-r12` ausente ✅

---

## Findings

Nenhum finding. Sem blocking.

---

## Evidências (comandos executados)

| Operação | Endpoint | HTTP | DB |
|---|---|---|---|
| Login | POST /api/auth/login | 200 | — |
| Create | POST /api/templates | 201 | row presente |
| Read | GET /api/templates/{id} | 200 | campos corretos |
| Edit | PATCH /api/templates/{id} | 200 | name/subject/updatedAt atualizados |
| Delete | DELETE /api/templates/{id} | 200 | COUNT=0 |
| Read pós-delete | GET /api/templates/{id} | 404 | — |
| List pós-delete | GET /api/templates | 200 | `-r12` ausente |

DB: `docker exec mm-pg psql -U mailer -d mailmarketing`  
Session: cookie iron-session via `/api/auth/login`
