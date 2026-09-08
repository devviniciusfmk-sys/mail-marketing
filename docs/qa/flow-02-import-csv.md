# QA — FLOW #2: Import CSV → Lista
**Data:** 2026-09-07  
**Revisor:** oc-qa (pane-309)  
**Resultado geral:** **FAIL** — 2 findings médios, 1 baixo. Happy path passa; edge cases críticos com bug de dados.

---

## Cenários executados

| Cenário | Resultado |
|---|---|
| Happy path — 3 linhas válidas → lista | ✅ PASS |
| Email malformado → skipped + mensagem | ✅ PASS |
| Duplicata no mesmo CSV → upsert (added + updated) | ✅ PASS |
| Import sem listIds → contato criado sem membership | ✅ PASS |
| Todas as linhas inválidas → skipped com errors[] | ✅ PASS |
| Re-import de contato existente com colunas diferentes | ❌ FAIL — F-201 |
| listId inválido (FK inexistente) | ❌ FAIL — F-202 |
| CSV sem coluna `email` | ⚠️ FAIL parcial — F-203 |

---

## Verificação DB (happy path)

```sql
-- Após import de alice-r2, bob-r2, carol-r2 para list_id=4d475513-ac05-4722-9e24-ba25d112c646
email                 | name             | status  | attributes                  | list_status
----------------------+------------------+---------+-----------------------------+------------
alice-r2@example.com  | Alice R2 Updated | enabled | {"city": "Porto Alegre"}    | confirmed
bob-r2@example.com    | Bob R2           | enabled | {"city": "Rio de Janeiro"}  | confirmed
carol-r2@example.com  | Carol R2         | enabled | {"city": "Belo Horizonte"}  | confirmed
```

Contatos corretos no banco, list_status=confirmed, campos ok.  
Duplicata no CSV (alice-r2 × 2): first added, second updated — response: `{total:5, added:3, updated:1, skipped:1}` ✅

---

## F-201 — Attributes replace-total na re-importação de contato existente

```
## F-201 | categoria: funcional | severidade: média | status: aberto
- Tela: src/app/api/contacts/import/route.ts:99-102
- Passos:
  1. Importar alice-r2@example.com com colunas email,name,city → attributes = {"city":"Porto Alegre"}
  2. Importar alice-r2@example.com novamente com colunas email,name,plan → attributes = {"plan":"gold"}
  3. Consultar DB: SELECT attributes FROM contacts WHERE email='alice-r2@example.com'
- Esperado: attributes mergeado = {"city":"Porto Alegre","plan":"gold"} (ou, no mínimo, manter campos anteriores)
- Observado: attributes substituído integralmente = {"plan":"gold"} — campo city perdido silenciosamente
- Suspeito: route.ts:99-102 — `data: { ...(Object.keys(attributes).length ? { attributes: attributesJson } : {}) }`
  faz replace total no Prisma; não há merge do JSON existente com o novo.
```

**Impacto:** qualquer re-importação de contato com colunas diferentes apaga atributos anteriores sem aviso. Campo `city` desaparece após segundo import com campo `plan`.

---

## F-202 — Contato criado no DB mesmo quando listId é inválido; contador incorreto

```
## F-202 | categoria: funcional | severidade: média | status: aberto
- Tela: src/app/api/contacts/import/route.ts:94-128 (bloco try/catch único)
- Passos:
  1. POST /api/contacts/import com listIds=["00000000-0000-0000-0000-000000000000"] (FK inválida)
     Body: {"csv":"email,name\ntest-invalid-list-r2@example.com,Test\n","listIds":["00000000-0000-0000-0000-000000000000"]}
  2. Observar response e verificar DB
- Esperado: contato NÃO criado (rollback) OU criado com 0 memberships e counter claro (added:1, skipped:0, membership_errors:[...])
- Observado:
  - Response: {"total":1,"added":1,"updated":0,"skipped":1,"errors":["Row 1 (test-invalid-list-r2@example.com): ...Foreign key constraint..."]}
  - DB: contato EXISTS com status=enabled, SEM list membership
  - Counter added+skipped=2 para total=1 — soma inválida
  - Mensagem de erro expõe detalhe interno Prisma ("Invalid `prisma.listMember.upsert()` invocation")
- Suspeito: contact create/update e listMember upsert estão dentro do mesmo try/catch.
  O contact.create() incrementa added++ ANTES do listMember.upsert() falhar;
  o catch incrementa skipped++ → contadores incoerentes.
```

**Impacto:** admin vê `added:1` (parece OK) e `skipped:1` (parece erro de linha) mas na verdade o contato foi persistido sem o list membership pedido. Dados inconsistentes sem possibilidade de detectar via UI.

---

## F-203 — CSV sem coluna `email` skipa todas linhas silenciosamente (sem mensagem de erro)

```
## F-203 | categoria: usabilidade | severidade: baixa | status: aberto
- Tela: src/app/api/contacts/import/route.ts:86-88
- Passos:
  1. POST /api/contacts/import com CSV sem coluna email: "name,city\nJohn,NYC\n"
  2. Observar response
- Esperado: errors[] contém mensagem informativa, ex: "Row 1: missing 'email' column"
- Observado: {"total":1,"added":0,"updated":0,"skipped":1,"errors":[]} — erro vazio
- Suspeito: route.ts:86-88 — `if (!email) { skipped++; if (email) errors.push(...) }`
  A condição `if (email)` impede push do erro quando email é string vazia (coluna ausente).
```

**Impacto:** admin importa arquivo com header errado, não recebe nenhuma indicação de qual é o problema — UX ruim, difícil debug.

---

## Conclusão

| # | Finding | Severidade | Blocking? |
|---|---|---|---|
| F-201 | Attributes replace-total na re-importação | média | Sim — perda silenciosa de dados |
| F-202 | Contato criado sem membership / counter incoerente | média | Sim — dado inconsistente no DB |
| F-203 | CSV sem coluna email skipa sem mensagem | baixa | Não |

**Blocking finding:** F-202 — contato persistido no DB sem o list membership solicitado; o admin não consegue detectar o problema via UI ou response (vê `added:1` que parece sucesso).
