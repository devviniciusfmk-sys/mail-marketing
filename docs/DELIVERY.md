# Validação de entrega — 2026-09-08

Este documento atualiza os relatórios históricos `QA-REPORT.md`, `BUILD-STATE.md`
e `../qa-report.md`. Os identificadores F-231 desses relatórios têm descrições
diferentes; os resultados abaixo identificam também o comportamento validado.

## Correções

- CSV: atributos preservados no reimport; contato e memberships salvos na mesma
  transação; contadores incrementados após commit e falhas sem detalhes do Prisma.
- Fila: claim atômico, supressão conferida antes da entrega, máximo de tentativas
  configurável, limite da configuração SMTP respeitado em janela de 60 segundos.
- Bounce: rejeição permanente de destinatário com status SMTP `5.1.x` marca o
  contato como bounced. Falha de autenticação, política ou infraestrutura não
  comprova endereço inválido e não suprime o contato após esgotar retries.
- Renderização: `{{content}}` com ou sem espaços; preservação de `$&` no corpo;
  link de descadastro direto, excluído das métricas de clique.
- Instalação: imagem inclui fontes, tsx e Prisma necessários ao worker/seed;
  OpenSSL disponível durante geração; seed falho interrompe inicialização;
  worker aguarda app saudável e não executa um segundo seed concorrente.
- Configuração: SMTP sem autenticação aceito para captura local; cache do transporte
  invalidado quando a senha muda; comandos standalone carregam `.env`.
- Dependências: Next.js 15.5.21, React 19, Nodemailer 10 e versões corrigidas de
  PostCSS/Sharp; cookies e parâmetros de rota migrados para APIs assíncronas.
  Referência: https://nextjs.org/docs/app/guides/upgrading/version-15

## Evidências confirmadas

| Verificação | Resultado |
| --- | --- |
| `npm test` | 3 testes, 0 falhas, exit 0 |
| `npm run typecheck` | exit 0 |
| `npm run lint` | sem avisos/erros, exit 0 |
| `npm audit --omit=dev` | 0 vulnerabilidades, exit 0 |
| `npm audit --audit-level=high` | 0 vulnerabilidades incluindo desenvolvimento, exit 0 |
| `node --import tsx scripts/queue-acceptance.ts` | 6 cenários aprovados, exit 0 |
| `docker compose -f docker-compose.yml -f docker-compose.local.yml config --quiet` | exit 0 |
| `docker compose -p mail-marketing-qa -f docker-compose.qa.yml config --quiet` | exit 0 |
| Migração em banco QA vazio | migration inicial aplicada, exit 0 |
| `git diff --check` | exit 0 |

Os seis cenários da fila usam um servidor SMTP TCP de teste e PostgreSQL isolado:
claim concorrente sem duplicação, bounce permanente, retry com backoff/exaustão,
supressão após enfileirar, agendamento/pausa/retomada/conclusão e limite da UI igual
a 1 ao longo de múltiplos ticks.
Os fixtures são removidos e a configuração SMTP anterior é restaurada no finally.

## Rodada de imagem de produção

**Entrega funcional local aprovada.** `docker build -t mail-marketing:delivery .`
concluiu com exit 0. App saudável e worker iniciado por
`docker compose -p mail-marketing-qa -f docker-compose.qa.yml up -d` (exit 0).

`node scripts/acceptance.mjs` concluiu com exit 0 e aprovou:

- Login, cookie de sessão, dashboard e rejeição de API sem autenticação.
- CSV com merge, contador correto e lista inválida rejeitada sem criar contato.
- Renderização HTTP de 17 páginas administrativas/públicas, além do dashboard.
- Criação de campanha pela API, processamento no worker standalone, mensagem
  transmitida por SMTP e recebida no MailHog com o conteúdo esperado.
- Eventos de abertura/clique, URL legítima redirecionada, destino injetado rejeitado,
  descadastro global e supressão em campanha posterior.

Ambiente isolado: app `http://127.0.0.1:3100`, MailHog `http://127.0.0.1:18025`,
PostgreSQL na porta 55433. O uso explícito de IPv4 evita colisão com outro serviço
que responde em localhost via IPv6. Credenciais QA estão no compose de testes.
App de desenvolvimento também reiniciado em `http://localhost:3000/login` (HTTP 200).

## Limites e publicação

- MailHog confirma transmissão SMTP e conteúdo recebido localmente; não comprova
  entrega na caixa de entrada de um provedor externo, SPF, DKIM ou reputação.
- Um worker por instalação. A janela de rate limit fica em memória e reinicia
  junto com o processo; múltiplos workers não compartilham esse orçamento.
- Bounce assíncrono via webhook do provedor não está implementado. Cobertura desta
  entrega: rejeição síncrona definitiva de destinatário na conversa SMTP. O contrato
  `card-do-produto.md`, fluxo 11, deixa parsing completo de bounce fora da v1.
- Capturas visuais anteriores são históricas; os testes atuais de páginas validam
  renderização HTTP, não comparação visual pixel a pixel.
- Publicação externa depende de servidor/domínio e destinatário de teste ainda
  não informados. Não foi efetuado deploy externo.
