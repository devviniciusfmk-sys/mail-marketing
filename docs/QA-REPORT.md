# Relatório de QA — mail-marketing

> Histórico da rodada anterior. Correções e evidências atuais estão em [DELIVERY.md](./DELIVERY.md).

**Data:** 2026-09-08  
**QA Lead:** pane-352  
**Repositório:** `D:\workspace\mail-marketing`  
**Branch:** master  

---

## 1. Resumo Executivo

> **VEREDITO: NÃO APROVADO PARA RELEASE**

Foram testados 15 fluxos funcionais e 18 telas. O produto possui **4 bloqueantes definitivos** (F-201/F-202, F-313, F-210, F-400/F-401) e **1 bloqueante-candidato** (F-230 — decisão do dono). Qualquer um dos 4 definitivos por si só impede a entrega: import CSV deixa dados inconsistentes no banco, há open redirect explorável em produção, a instalação limpa não entrega e-mail e o worker nunca sobe para quem segue o README.

| Categoria | Quantidade |
|---|---|
| Bloqueantes definitivos | 4 (F-201/F-202, F-313, F-210, F-400/F-401) |
| Bloqueante-candidato (decisão dono) | 1 (F-230) |
| Deve corrigir (HIGH/MEDIUM) | 4 (F-220, F-231, F-211, F-311) |
| Nice-to-have (LOW) | 3 (F-500, F-232, F-212) |
| Findings fechados | 1 (F-101) |
| Findings reabertos | 1 (F-301 → F-313) |

---

## 2. Tabela de Fluxos

| Fluxo | Veredito | Evidência / Finding |
|---|---|---|
| Login admin | ✅ PASS | Credenciais válidas → cookie `mm_session` + 200 |
| Import CSV → lista | ❌ FAIL | F-201 (attributes apagados no re-import), F-202 (contato criado sem membership + contador errado) |
| Compor + agendar campanha | ✅ PASS | Draft → scheduled; `scheduled_at` persistido |
| Envio completo via MailHog | ✅ PASS | E-mail entregue no MailHog; **ressalva:** F-210 em instalação limpa |
| Fila drena c/ rate limit | ⚠️ PARCIAL | F-220 — `ratePerMinute=5` da UI é silenciosamente ignorado; rate real vem de env var (~60/min) |
| Retry em falha SMTP | ✅ PASS | attempts 1→60s→2→120s→recupera na 3ª tentativa |
| Abertura → open event | ✅ PASS | `GET /t/o/:token` → `events.type=open` inserido, retorna pixel GIF |
| Clique → click event + redirect | ⚠️ PASS funcional / ❌ BLOQUEANTE segurança | Click event inserido e redirect ocorre; **F-313 — open redirect explorável** |
| Unsubscribe → unsubscribed | ✅ PASS | `contacts.status=unsubscribed`; sends futuros suprimidos |
| Pausar campanha | ✅ PASS | `campaign.status: sending→paused`; worker para de processar |
| Bounce → bounced | ❌ FAIL | F-230 (sem mecanismo de bounce automático), F-231 (retry esgotado não suprime contato) |
| CRUD template | ✅ PASS | Criar, editar, excluir templates funcionam |
| CRUD lista/contato | ✅ PASS | Listas e contatos: criação, edição, exclusão funcionam |
| 18 telas (layout, desktop + 390 px, console) | ✅ PASS | 17/18 HTTP 200 (`/login` 307 e `/t/c` 302 corretos); 0 erros de console; Geist + sidebar + tema OK; nit F-500 |
| Segurança: rotas admin sem cookie | ✅ PASS | Páginas → 307 `/login`; APIs → 401; só `/api/health` retorna 200 sem vazar dados |

### Rotas das 18 telas verificadas

| # | Tela | Rota |
|---|---|---|
| 1 | Login | `/login` |
| 2 | Dashboard | `/dashboard` |
| 3 | Contacts index | `/contacts` |
| 4 | Contact detail/edit | `/contacts/[id]` |
| 5 | CSV import | `/contacts/import` |
| 6 | Lists index | `/lists` |
| 7 | List detail + members | `/lists/[id]` |
| 8 | Templates index | `/templates` |
| 9 | Template editor (new) | `/templates/new` |
| 10 | Template editor (edit) | `/templates/[id]/edit` |
| 11 | Campaigns index | `/campaigns` |
| 12 | Campaign editor (new) | `/campaigns/new` |
| 13 | Campaign editor (edit) | `/campaigns/[id]/edit` |
| 14 | Campaign schedule/send | `/campaigns/[id]/send` |
| 15 | Campaign report | `/campaigns/[id]/report` |
| 16 | Settings SMTP | `/settings/smtp` |
| 17 | Settings users | `/settings/users` |
| 18 | Unsubscribe público | `/unsubscribe/[token]` |
| +1 | Open pixel (endpoint) | `/t/o/[token]` |
| +2 | Click redirect (endpoint) | `/t/c/[token]?url=` |

---

## 3. Findings

### 🔴 BLOQUEIA RELEASE

---

#### F-201 — Attributes substituídos totalmente no re-import de contato existente

| Campo | Valor |
|---|---|
| **ID** | F-201 |
| **Severidade** | Média — bloqueante de dados |
| **Status** | Aberto |

**Descrição:** Ao importar um contato já existente com colunas diferentes, o campo `attributes` é substituído integralmente (replace) em vez de ser mergeado. Dados anteriores são perdidos silenciosamente.

**Passos de reprodução:**
1. `POST /api/contacts/import` com `email,name,city` → `attributes = {"city":"Porto Alegre"}`
2. `POST /api/contacts/import` novamente com `email,name,plan` para o mesmo contato → `attributes = {"plan":"gold"}`
3. `SELECT attributes FROM contacts WHERE email='alice@example.com'`
4. **Observado:** `{"plan":"gold"}` — campo `city` desapareceu

**Esperado:** `{"city":"Porto Alegre","plan":"gold"}` (merge) ou, no mínimo, aviso explícito de replace.

**Arquivo suspeito:** `src/app/api/contacts/import/route.ts:99–102`  
Trecho: `data: { ...(Object.keys(attributes).length ? { attributes: attributesJson } : {}) }` — faz replace total no Prisma sem merge do JSON existente.

---

#### F-202 — Contato criado no DB sem list membership quando listId é inválido; contador incoerente

| Campo | Valor |
|---|---|
| **ID** | F-202 |
| **Severidade** | Média — dado inconsistente no banco |
| **Status** | Aberto |

**Descrição:** Quando `listIds` contém uma FK inexistente, o `contact.create()` é confirmado no banco antes do `listMember.upsert()` falhar. O contato fica persistido sem membership e os contadores `added+skipped` somam mais que `total`. A mensagem de erro expõe detalhe interno do Prisma.

**Passos de reprodução:**
1. `POST /api/contacts/import`  
   ```json
   {
     "csv": "email,name\ntest@example.com,Test\n",
     "listIds": ["00000000-0000-0000-0000-000000000000"]
   }
   ```
2. **Response observada:** `{"total":1,"added":1,"updated":0,"skipped":1,"errors":["Row 1 (...): Foreign key constraint..."]}`  
   — `added+skipped = 2` para `total = 1` (incoerente)
3. `SELECT * FROM contacts WHERE email='test@example.com'` → contato EXISTS, sem list membership

**Esperado:** Rollback (contato não criado) **ou** contato criado com 0 memberships e counter claro (`added:1, membership_errors:[...]`).

**Arquivo suspeito:** `src/app/api/contacts/import/route.ts:94–128`  
`contact.create()` incrementa `added++` antes do `listMember.upsert()` falhar; o `catch` incrementa `skipped++` — lógica de contagem e transação sem rollback adequado.

---

#### F-313 — Open redirect em `/t/c` (reabre F-301, não fechado)

| Campo | Valor |
|---|---|
| **ID** | F-313 |
| **Severidade** | Crítica — segurança |
| **Status** | Aberto (F-301 **não** está fechado) |

**Descrição:** A função `safeTarget()` em `src/app/t/c/route.ts:15` bloqueia apenas esquemas `javascript:` e `data:`. Qualquer URL `http://` ou `https://` com host externo arbitrário passa validação e recebe `302 Location`. Isso permite phishing e bypass de filtros de segurança de e-mail.

**PoC (live):**
```
GET /t/c/<send_token_válido>?url=https://evil.example.com/
→ HTTP 302 Location: https://evil.example.com/
```

**Passos de reprodução:**
1. Obter qualquer `send_token` válido de uma campanha enviada
2. `GET /t/c/<send_token>?url=https://evil.example.com/`
3. Observar: `302 Location: https://evil.example.com/`

**Correção esperada:** Validar que o host do `url` está na lista de domínios permitidos (allowlist) **ou** não redirecionar para URLs fornecidas pelo usuário — construir o URL de destino a partir de dados confiáveis armazenados no banco.

**Arquivo suspeito:** `src/app/t/c/route.ts:15` — função `safeTarget()`

---

#### F-210 — MailHog ausente do `docker-compose.yml`; SMTP default = Gmail

| Campo | Valor |
|---|---|
| **ID** | F-210 |
| **Severidade** | Alta — bloqueante de instalação |
| **Status** | Aberto |

**Descrição:** O `docker-compose.yml` não inclui o serviço MailHog. O `.env.example` define SMTP apontando para Gmail por default. Em uma instalação limpa seguindo o README, o fluxo de envio de e-mail e2e falha completamente — o worker processa mas não entrega.

**Passos de reprodução (instalação limpa):**
1. `docker compose up -d` (sem modificações)
2. Verificar que não há container MailHog rodando
3. Tentar enviar campanha — SMTP aponta para `smtp.gmail.com` sem credenciais configuradas → falha de entrega silenciosa

**Arquivos suspeitos:** `docker-compose.yml` (ausência do serviço `mailhog`) + `.env.example` (SMTP default = Gmail)

---

#### F-400 / F-401 — README não documenta `npm run worker`; fila nunca drena em zero-a-rodar

| Campo | Valor |
|---|---|
| **ID** | F-400 / F-401 |
| **Severidade** | Alta — bloqueante de onboarding |
| **Status** | Aberto |

**Descrição:** O `README.md` não menciona o comando `npm run worker` nem o startup do worker no fluxo Docker. Qualquer desenvolvedor ou operador que siga o guia "zero-a-rodar" inicia a app sem o worker — campanhas ficam na fila `queued` indefinidamente, sem entrega.

**Passos de reprodução:**
1. Seguir o README do início ao fim (setup, `docker compose up`, `npm run dev`)
2. Criar e enviar uma campanha
3. Observar: `campaign_sends` permanecem com `status=queued`; nenhum e-mail entregue

**Arquivo suspeito:** `README.md` — seção de setup/quickstart sem menção ao worker

---

#### F-230 — Sem mecanismo de bounce automático *(bloqueante-candidato — decisão do dono)*

| Campo | Valor |
|---|---|
| **ID** | F-230 |
| **Severidade** | Alta — contrato de produto ausente |
| **Status** | Aberto — **requer decisão do dono se bloqueia v1** |

**Descrição:** Não há mapeamento de resposta SMTP → `contact.status`, nem webhook de bounce, nem supressão automática de endereços inválidos. O fluxo "bounce → bounced" está ausente no produto. Hard bounces deixam `campaign_sends.status=failed` mas `contacts.status` permanece `enabled` — o endereço continuará recebendo tentativas de envio em campanhas futuras.

**Passos de reprodução:**
1. Enviar campanha para endereço inválido (SMTP rejeita permanentemente)
2. Aguardar esgotamento de retries (`max_attempts=3`)
3. `SELECT status FROM contacts WHERE email='invalido@dominio.inexistente'` → `enabled`

**Arquivo suspeito:** Handler de resultado de envio no worker/queue — ausência de lógica de mapeamento hard bounce → `contacts.status=bounced`.

---

### 🟠 DEVE CORRIGIR

---

#### F-220 — `ratePerMinute` da UI é silenciosamente ignorado (HIGH)

| Campo | Valor |
|---|---|
| **ID** | F-220 |
| **Severidade** | HIGH |

**Descrição:** O campo `smtp_settings.rate_per_minute` configurado pela UI (ex.: `5`) é ignorado pelo worker. O rate real provém da env var `SEND_RATE_PER_MINUTE` (default ~60/min). O controle de rate na interface é um no-op — qualquer valor salvo não tem efeito.

**Arquivo suspeito:** Lógica de rate-limit do worker + carregamento de `smtp_settings` no queue.ts — o worker lê a env var em vez de consultar o banco a cada tick.

---

#### F-231 — Retries esgotados não suprimem o contato (HIGH)

| Campo | Valor |
|---|---|
| **ID** | F-231 |
| **Severidade** | HIGH |

**Descrição:** Quando `campaign_sends.attempts` atinge `max_attempts`, o status do send vai para `failed` mas `contacts.status` permanece `enabled`. O endereço que falhou repetidamente não é marcado como `bounced` e continuará sendo incluído em campanhas futuras.

**Arquivo suspeito:** Handler de exaustão de retry no worker — ausência de `UPDATE contacts SET status='bounced'` após `attempts >= max_attempts`.

---

#### F-211 — `render.ts:83` usa `{{ content }}` com espaços hard-coded

| Campo | Valor |
|---|---|
| **ID** | F-211 |
| **Severidade** | Média |

**Descrição:** O código em `render.ts:83` usa `includes("{{ content }}")` (com espaços internos). Templates que usam `{{content}}` (sem espaços) não recebem substituição do corpo do e-mail — o conteúdo é silenciosamente descartado.

**Arquivo suspeito:** `src/.../render.ts:83`

---

#### F-311 — `.env.example:20` contém senha default real, não placeholder

| Campo | Valor |
|---|---|
| **ID** | F-311 |
| **Severidade** | Média — segurança |

**Descrição:** `.env.example:20` define `ADMIN_PASSWORD=change-me-now`. Esta é a senha real usada em desenvolvimento e documentada no README para testes. Operadores podem copiar o `.env.example` sem alterar a senha e deployar em produção com credencial conhecida publicamente.

**Arquivo suspeito:** `.env.example:20`

---

### 🔵 NICE-TO-HAVE

---

#### F-500 — Sidebar expandida em 390 px, sem hamburger (LOW)

**Descrição:** Em viewport de 390 px, a sidebar permanece expandida e ocupa espaço lateral significativo. Não há botão hamburger ou colapso automático para mobile. A navegação funciona mas a experiência mobile é prejudicada.

**Arquivo suspeito:** Componente de layout/sidebar — ausência de breakpoint de colapso automático.

---

#### F-232 — Gap de ≤5s ao retomar campanha pausada (LOW)

**Descrição:** Após `POST /campaigns/[id]/resume`, há um gap de até 5 segundos até o worker processar o próximo batch — equivalente a um ciclo completo do worker tick (5s hard-coded). Comportamento esperado para a arquitetura atual, mas pode ser imperceptível em campanhas grandes.

---

#### F-212 — Comentário obsoleto em `queue.ts` (LOW)

**Descrição:** `queue.ts` contém comentário afirmando que o pacote `server-only` está ausente, porém o pacote está instalado. Comentário deve ser removido para evitar confusão.

**Arquivo suspeito:** `queue.ts`

---

## 4. Findings Conhecidos — Status de Fechamento

| Finding | Descrição | Status |
|---|---|---|
| **F-101** | HTTP 500 em `/contacts/[id]` (`useActionState` não disponível no React 18) | ✅ **FECHADO** — verificado live: ID válido → 200, ID inexistente → 404, sem 500 |
| **F-301** | Open redirect em `/t/c` | ❌ **NÃO FECHADO** — reaberto como **F-313** (bloqueante). A correção aplicada bloqueia apenas `javascript:` e `data:` — hosts `http/https` externos ainda passam |

---

## 5. Itens OK / Seguros

| Item | Status | Nota |
|---|---|---|
| **F-310** | ✅ OK | `.env` não está trackeado no git |
| **F-312** | ✅ OK | Tokens gerados com `crypto.randomBytes` 192-bit — não adivinháveis |
| **LICENSE** | ✅ OK | MIT |
| **CONTRIBUTING** | ✅ OK | Arquivo presente e adequado |
| **Admin auth** | ✅ OK | Todas as rotas admin retornam 307→/login sem cookie; APIs retornam 401; `/api/health` retorna 200 sem vazar dados |

---

## 6. Screenshots

Dois screenshots de referência capturados durante a validação de layout (desktop e mobile 390 px):

| Arquivo | Descrição |
|---|---|
| `docs/qa/screenshots/qa-shot-desktop.png` | Layout desktop 1280 px — sidebar, tema, Geist font, navegação |
| `docs/qa/screenshots/qa-shot-390.png` | Layout mobile 390 px — sidebar expandida (nit F-500 visível) |

---

*Relatório gerado em 2026-09-08 por worker pane-365 a pedido do QA lead pane-352.*
