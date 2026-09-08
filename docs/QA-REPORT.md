# QA Closure Report — Open-Source Email Marketing Sender

**Produto:** open-source, self-hosted email marketing sender  
**Stack:** Next.js 14 · Prisma · PostgreSQL · SMTP via nodemailer  
**Baseline commit:** `3c8b70bb` + build round-2 hot-reload commits `eb4f866`, `334638d`, `60c5115`  
**Ambiente verificado:** dev/QA docker stack (MailHog para SMTP local)  
**Data:** 2026-09-08

---

## Resumo Executivo

Todos os findings **BLOQUEANTES** estão **FECHADOS**. O produto está apto para release v1.

| Categoria | Findings |
|---|---|
| Bloqueantes fechados | F-101, F-201, F-202, F-301/F-313, F-400/F-401 |
| Abertos (não bloqueantes) | F-500 (MEDIUM · hydration), F-221 (MEDIUM · rajada intra-tick), F-510 (LOW · nota de API) |
| Conhecidos/aceitos | F-320, F-232 |
| Decisão pendente do dono | F-230 (detecção assíncrona de bounce) |
| Refutado | F-501 |

---

## Tabela 1 — Fluxos (13 fluxos do contrato)

Nomes de fluxo conforme `card-do-produto.md` seção C (FLOWS).

| Fluxo | Resultado | Evidência / motivo |
|---|---|---|
| 1. Admin login | ✅ PASS | Credenciais corretas → sessão emitida → redirect ao Dashboard; bad creds → erro sem sessão |
| 2. Import CSV into a list | ✅ PASS | 3 linhas → 3 contatos na lista; F-201/F-202 fechados (atributos mesclados, listIds pré-validados) |
| 3. Create list & add members | ✅ PASS | API + DB, 0 rows órfas; membership entra/sai confirmado via `list_members` |
| 4. Compose + schedule a campaign | ✅ PASS | Campanha persiste `status=scheduled` + `scheduledAt` no DB |
| 5. Send now | ✅ PASS | 18/18 destinatários elegíveis enviados via MailHog; 2 suprimidos (`bounced`/`unsubscribed`) registrados como `skipped` |
| 6. Queue drains with rate limit + retry | ✅ PASS | Rate da tela Settings respeitado: `rate=5/min` → 8 de 20 em 75 s (F-220 fechado); backoff exponencial 60 s→120 s, recupera após SMTP restaurado |
| 7. Pause / resume campaign | ✅ PASS | `sending → paused` para worker; `paused → sending` retoma rows `queued` restantes |
| 8. Recipient opens email | ✅ PASS | `GET /t/o/:send_token` → insere `events(open)` → retorna GIF 1×1 |
| 9. Recipient clicks a link | ✅ PASS | Redirect por allowlist do banco; `?url=evil.example.com` → 400; URL rastreada → 302 + `events(click)` (F-301/F-313 fechado) |
| 10. Recipient unsubscribes | ✅ PASS | Página pública confirma opt-out → `unsubscribes` inserido + `contacts.status → unsubscribed` |
| 11. Bounce handling (v1 minimal) | ⚠️ PARCIAL | Bounce por resposta SMTP 550 mapeia contato → `bounced` (F-231 fechado, confirmado live no DB; `ECONNREFUSED` → contato permanece `enabled`). Detecção assíncrona via webhook/IMAP não existe (F-230 = decisão pendente do dono, não falha do build) |
| 12. View campaign report | ✅ PASS | Tela `/campaigns/{id}/report` retorna HTTP 200; agrega `campaign_sends` + `events` + `unsubscribes` |
| 13. Configure & test SMTP | ✅ PASS | `smtp_settings` salvo no DB; "send test" entrega via MailHog; erro SMTP exibido na tela |

### Linha extra (verificada, não listada nos 13 fluxos do card)

| Fluxo | Resultado | Evidência / motivo |
|---|---|---|
| CRUD de template | ✅ PASS | Criar/editar/excluir templates; `{{ content }}` sem espaços aplica wrapper (F-211 fechado, MailHog confirma) |

---

## Tabela 2 — Telas (18 telas do contrato)

Todas as 18 telas retornaram HTTP 200 em largura desktop e 390 px. Console limpo em todas, **exceto** erro de hydration React #418 em `/lists`, `/lists/{id}` e `/templates` (ver F-500).

| # | Tela | Rota | Desktop 200 | 390 px 200 | Erros de console |
|---|---|---|---|---|---|
| 1 | Login | `/login` | ✅ | ✅ | nenhum |
| 2 | Dashboard | `/dashboard` | ✅ | ✅ | nenhum |
| 3 | Contacts list | `/contacts` | ✅ | ✅ | nenhum |
| 4 | Contact detail | `/contacts/{id}` | ✅ | ✅ | nenhum |
| 5 | Contacts import | `/contacts/import` | ✅ | ✅ | nenhum |
| 6 | Lists | `/lists` | ✅ | ✅ | React #418 hydration |
| 7 | List detail | `/lists/{id}` | ✅ | ✅ | React #418 hydration |
| 8 | Templates list | `/templates` | ✅ | ✅ | React #418 hydration |
| 9 | Template editor | `/templates/{id}/edit` | ✅ | ✅ | nenhum |
| 10 | Campaigns list | `/campaigns` | ✅ | ✅ | nenhum |
| 11 | Campaign editor | `/campaigns/{id}/edit` | ✅ | ✅ | nenhum |
| 12 | Campaign send | `/campaigns/{id}/send` | ✅ | ✅ | nenhum |
| 13 | Campaign report | `/campaigns/{id}/report` | ✅ | ✅ | nenhum |
| 14 | Settings / SMTP | `/settings/smtp` | ✅ | ✅ | nenhum |
| 15 | Settings / Users | `/settings/users` | ✅ | ✅ | nenhum |
| 16 | Public unsubscribe | `/unsubscribe/{token}` | ✅ | ✅ | nenhum |
| 17 | Tracking pixel | `/t/o/{sendToken}` | ✅ | ✅ | nenhum (retorna GIF 1×1) |
| 18 | Click redirect | `/t/c/{sendToken}` | 302 / 400¹ | 302 / 400¹ | nenhum |

¹ Tela 18 é endpoint de redirect, não página visual: retorna **302** para link rastreado real e **400** para URL não rastreada/externa. O 400 é o comportamento correto do fix anti-open-redirect (F-501 refutado).

---

## Tabela 3 — Findings

| ID | Severidade | Status | Descrição curta | Reprodução | Arquivo |
|---|---|---|---|---|---|
| F-101 | — | ✅ FECHADO | 500 em `/contacts/{id}` | Tela `/contacts/{id}` agora retorna 200 | `src/app/contacts/[id]` |
| F-201 | Bloqueante | ✅ FECHADO | Import CSV não mesclava atributos | Import 3 linhas → 3 contatos com atributos corretos | `src/app/api/contacts/import/route.ts:131-134` |
| F-202 | Bloqueante | ✅ FECHADO | Import não pré-validava `listIds` | `listId` inválido rejeitado antes de escrever no DB | `src/app/api/contacts/import/route.ts:75-89` |
| F-210 | Deve corrigir | ✅ FECHADO | MailHog fora do `docker-compose` | Compose ganhou service `mailhog` com profile `dev` | `docker-compose.yml` |
| F-211 | Deve corrigir | ✅ FECHADO | Guard `{{content}}` exigia espaços | Template com `{{content}}` sem espaços aplica wrapper (MailHog confirma) | `src/lib/render.ts:83` |
| F-212 | Nice-to-have | ✅ FECHADO | Comentário stale sobre `server-only` | Comentário corrigido | `src/lib/queue.ts` |
| F-220 | HIGH | ✅ FECHADO | Rate da tela Settings ignorado (usava env 60/min) | `rate=5` → 8/20 em 75 s; worker lê DB | `src/lib/queue.ts:~277` |
| F-221 | MEDIUM | 🔶 ABERTO (conhecido) | Envio em rajada dentro de cada tick (sem espaçamento intra-janela) | 5 sends disparam a ~20–60 ms dentro do tick | `src/lib/queue.ts:232-241` |
| F-222 | LOW | ✅ FECHADO | `SmtpConfig.ratePerMinute` era dead code | Resolvido junto com F-220 (queue lê DB) | `src/lib/mailer.ts:17,37` |
| F-230 | — | ⏳ DECISÃO PENDENTE DO DONO | Sem detecção assíncrona de bounce (webhook/IMAP) | Não há rota webhook nem poll IMAP | `src/lib/queue.ts` + `src/app/api` |
| F-231 | HIGH | ✅ FECHADO | Retry esgotado não marcava contato como `bounced` | 550 5.1.1 → contato `bounced` (DB live); `ECONNREFUSED` → contato permanece `enabled` | `src/lib/queue.ts` |
| F-232 | LOW | 🔷 CONHECIDO/DEFERIDO | Gap de até 5 s ao retomar (tick do worker) | Resume → primeiro batch até 5 s depois | `src/lib/queue.ts:254` |
| F-301/F-313 | Bloqueante | ✅ FECHADO | Open redirect em `/t/c` | `?url=https://evil.example.com/` → 400; só URLs do allowlist do banco redirecionam | `src/app/t/c/[token]/route.ts` (`resolveTrustedTarget`) |
| F-311 | Deve corrigir | ✅ FECHADO | Senha default real no `.env.example` | `ADMIN_PASSWORD=` vazio no exemplo publicado | `.env.example:23` |
| F-320 | LOW | ✅ ACEITO (conhecido) | `/api/health` retorna 200 sem auth | Liveness probe; sem PII exposto | `src/app/api/health/route.ts:6` |
| F-400/F-401 | Bloqueante (docs) | ✅ FECHADO | README não documentava `npm run worker` | README agora documenta `npm run worker` como passo obrigatório | `README.md:78-87` |
| F-500 | MEDIUM | 🔶 ABERTO | React hydration #418 em `/lists`, `/lists/{id}`, `/templates` | Erro de console em toda carga (desktop e 390 px) | Provável mismatch de locale/timezone em coluna de data (SSR vs client) |
| F-501 | HIGH (alegado) | ✅ REFUTADO | 400 no `/t/c` alegado como bug | 400 ocorre só para URL não rastreada; é o próprio fix anti-open-redirect; link rastreado real redireciona 302 | `src/app/t/c/[token]/route.ts` |
| F-510 | LOW | 🔶 ABERTO (nota de API) | DELETE members usa `listMember.id`, não `contactId` | Passar `contactId` → 404 genérico sem mensagem clara | `src/app/api/lists/[id]/members/[memberId]/route.ts:31` |

---

## Anexos

Screenshots finais salvos em disco (diretório `docs/qa/` não é rastreado no git):

- `docs/qa/final-dashboard.png` — Dashboard em estado pós-campanha enviada
- `docs/qa/final-campaign-editor.png` — Campaign editor com template aplicado
