# Plano de desenvolvimento — Serviço de Envio e Cobrança Automática por WhatsApp

Microserviço **independente** (repositório próprio, .NET 9 + MongoDB + CQRS +
cache) que qualquer sistema da casa consome: o **ERP Diprosoft** (contas a
receber, lembretes de petshop/OS) e o **Floruna/Flora & Lis** (status de pedido,
carrinho abandonado, campanhas). Ele é dono do **canal e da régua**; nenhum
sistema cliente é dono do canal.

Documentos irmãos:
- [`WHATSAPP_SERVICE_DESIGN.md`](WHATSAPP_SERVICE_DESIGN.md) — serviço de **conversa/venda** (bounded context vizinho, Meta Cloud API)
- [`WHATSAPP_SERVICE_ROADMAP.md`](WHATSAPP_SERVICE_ROADMAP.md) — visão de produto do canal de venda

---

## 1. O que a análise encontrou

### 1.1 No ERP Diprosoft (Laravel) — a régua já provada em produção
`docs/05-cobranca-whatsapp.md`, `docs/07-retry-idempotencia-falhas.md` e
`docs/lembretes-servico.md` descrevem um sistema maduro, com aprendizado caro já
pago. **O microserviço deve nascer herdando isso, não reinventando:**

| Ativo | Onde está hoje | O que aproveitar |
|---|---|---|
| Régua temporal | `AlertaSeteDias/TresDias/DiaVencimento/Atraso` | Marcos `7d, 3d, D0, +1, +3, +7, +15…` — atraso só nos marcos exatos (evita spam diário) |
| Idempotência forte | `WhatsappReguaEnvio` | Chave `(conta, tipo_alerta, data_referencia)` + reserva com lease de 20 min |
| Idempotência de conteúdo | `WhatsappDispatchControl` | `payload_hash` SHA-256 por `(escopo, contexto, referência, destino)` |
| Classificação de falha | `SendWhatsappMessageJob::classifyFailureType()` | `transient` / `waiting_instance` / `permanent` — decide se insiste |
| Backoff | régua + dispatch control | 5 → 15 → 30 → 120 → 360 min, depois `permanent_failure` |
| Rastreamento | `EvolutionWebhookController` | Cascata `accepted → sent → delivered → read`, com fallback de correlação |
| Cliente Evolution | `EvolutionApiService` | `/send/text`, `/instance/create|connect|disconnect|delete|fetchInstances`, header `apikey`, token por instância |
| Config/opt-out | `lembrete_configs`, `lembrete_optouts`, `lembrete_templates` | Janela de horário, template por empresa com fallback global, opt-out por módulo/evento |

Dois pontos que **precisam melhorar** na migração:
- o `default` da classificação é `permanent` — falha desconhecida nunca é
  retentada. No serviço novo, desconhecido vira `transient` com teto de tentativas;
- a correlação por "fallback de texto nas últimas 12h" é frágil. Com
  `provider_message_id` + `clientMessageId` próprio, some.

### 1.2 No Floruna (NestJS) — o lado consumidor já está pronto
O core **já tem** a fronteira construída, o que reduz muito o trabalho de integração:

- `GET /api/v1/internal/whatsapp/resolve?phoneNumberId=…` → tenant, host, token decifrado, templates;
- `ServiceTokenGuard` — Bearer de serviço, comparação em tempo constante, **dois tokens aceitos** (rotação sem downtime);
- `WhatsappConfig` por loja com `accessTokenEncrypted` (AES-256-GCM, mesmo cofre do Mercado Pago) e gate de plano `allowWhatsapp`;
- `ConversationRef` + `ChannelIdentity` — consentimento (`unknown|granted|denied`), handoff humano, vínculo com cliente;
- **Outbox transacional** (~90 tipos de evento, incluindo `order.status_changed`, `payment.paid`, `checkout.failed`);
- `WebhookDispatcherService` — entrega por assinatura, **HMAC**, 6 tentativas, backoff 30 s→1 h, **DLQ** (`webhook.dead-lettered`).

Ou seja: para o Floruna falar com o serviço novo basta **cadastrar uma assinatura
de webhook** apontando para ele. Zero código novo de entrega no core.

### 1.3 Conflito de premissa — precisa ser decidido antes da linha 1

`WHATSAPP_SERVICE_DESIGN.md` §2.1 **proíbe explicitamente** provider não-oficial
(Baileys/wppconnect) por risco de ban do número da loja, e recomenda Meta Cloud
API. A Evolution API, no modo padrão, é exatamente isso. O ERP convive com o
risco porque o número é **da própria empresa cliente**, que aceitou.

**Resolução proposta:** o serviço é **provider-agnóstico** desde o primeiro dia.

```
IWhatsAppProvider
├── EvolutionProvider    (Baileys — fase 1, barato, já dominado, número da empresa)
├── MetaCloudProvider    (oficial — fase 3, exigido para white-label/venda em nome de loja)
└── (Evolution v2 também expõe canal Cloud API oficial → migração sem trocar adapter)
```

A escolha vira **configuração do canal**, não arquitetura. Cada `Channel` diz seu
provider. Assim o ERP entra hoje com Evolution e uma loja do Floruna no plano
`pro` pode subir para Cloud API sem reescrever régua, dedupe, rastreamento ou API.

> **Risco assumido e a registrar em ADR:** número em Evolution pode ser banido
> pela Meta. Mitigação: número da empresa cliente (não da plataforma), opt-out
> honrado, rate limit por contato, sem broadcast frio.

---

## 2. Escopo e fronteira

**O serviço é dono do CANAL e da RÉGUA. O sistema cliente é dono do NEGÓCIO.**

| O serviço FAZ | O serviço NÃO faz |
|---|---|
| Gerenciar instâncias/conexão (QR, status) | Saber o que é "conta a receber" ou "pedido" |
| Enviar texto, mídia, template, botões | Calcular juros, multa, saldo devedor |
| Executar a régua de cobrança agendada | Baixar título, dar quitação |
| Deduplicar, retentar, classificar falha | Gerar boleto/Pix (recebe o link pronto) |
| Rastrear entregue/lido e reconciliar | Emitir nota fiscal |
| Guardar consentimento e opt-out | Ser fonte da verdade do cadastro do cliente |
| Renderizar template com variáveis | Decidir política comercial de cobrança |
| Métricas de entrega/conversão | — |

O contrato de entrada é um **caso de cobrança** (`BillingCase`) já resolvido pelo
sistema cliente: quem, quanto, quando vence, qual link paga. O serviço nunca
consulta a base do cliente.

---

## 3. Arquitetura

```mermaid
flowchart TB
  ERP["ERP Diprosoft<br/>(Laravel)"] -->|REST + API key| API
  VIV["Floruna core<br/>(NestJS)"] -->|webhook HMAC + REST| API
  API["Public API<br/>(Minimal API + CQRS)"] --> CMD["Command handlers"]
  CMD --> MONGO[("MongoDB<br/>casos, mensagens, canais")]
  CMD --> OUTBOX[("Outbox")]
  API --> QRY["Query handlers"] --> MONGO
  QRY <--> CACHE[("HybridCache<br/>L1 memória + L2 Redis")]
  SCHED["Scheduler<br/>(lease distribuído)"] --> CMD
  OUTBOX --> DISP["Dispatcher worker"]
  DISP -->|rate limit por canal| PROV["IWhatsAppProvider"]
  PROV --> EVO["Evolution API"]
  PROV -.fase 3.-> META["Meta Cloud API"]
  EVO -->|webhook status| WH["Webhook receiver"] --> CMD
  DISP -->|callback assinado| ERP
  DISP -->|callback assinado| VIV
```

### 3.1 Decisões de stack (.NET 9)

| Tema | Decisão | Por quê |
|---|---|---|
| Host | **Minimal APIs** + `MapGroup` por módulo | menos cerimônia que Controllers, OpenAPI nativo do .NET 9 |
| CQRS | **Dispatcher próprio** (`ICommandHandler<TCmd,TRes>` / `IQueryHandler`) registrado por assembly scan | **MediatR passou a licença comercial** — não vale prender o produto nisso. A abstração é ~80 linhas. Alternativas se quiser pipeline pronto: Wolverine ou Brioche/Brighter |
| Pipeline | Behaviors próprios: validação (FluentValidation), log/tracing, idempotência, tenant scope | idempotência como **behavior** garante que nenhum comando novo escape |
| Persistência | **MongoDB .NET Driver 3.x** direto, sem EF | driver é o padrão do ecossistema e o core já é Mongo; repositórios por agregado |
| Transações | replica set + sessão para "criar caso + agendar etapas" | mesmo requisito que o core já cumpre |
| Cache | **HybridCache** (`Microsoft.Extensions.Caching.Hybrid`) L1 memória + L2 Redis | stampede protection nativo; canal resolvido e template renderizado são leituras quentes |
| Fila/agendamento | **Outbox no Mongo** + `BackgroundService` + **lease distribuído** (findOneAndUpdate com TTL) | mesma família do core (que já tem `cron-lock.service`); evita RabbitMQ no dia 1. Trocável por Redis Streams sem tocar domínio |
| Resiliência HTTP | `HttpClientFactory` + **Polly** (retry, timeout, circuit breaker por canal) | isola instância Evolution instável |
| Validação | FluentValidation | erros de contrato com mensagem útil |
| Observabilidade | **OpenTelemetry** (traces + métricas) + Serilog JSON + `/health/live`, `/health/ready` | régua silenciosa é o pior modo de falha |
| Testes | xUnit + **Testcontainers** (Mongo + Redis) + WireMock.Net (Evolution fake) | régua e reconciliação só se testam de verdade com banco real |
| Deploy | Dockerfile multi-stage, container no mesmo Compose do consumidor no início | igual ao caminho do core |

### 3.2 Solution

```
src/
  Wa.Api/                  # host: Minimal APIs, DI, auth, OpenAPI, health
  Wa.Application/          # commands, queries, handlers, behaviors, ports (interfaces)
  Wa.Domain/               # agregados, invariantes, política de régua, máquina de status
  Wa.Infrastructure/       # Mongo repos, HybridCache, outbox, lease, HttpClients
  Wa.Providers.Evolution/  # adapter Evolution (send, instance, webhook parsing)
  Wa.Providers.Meta/       # adapter Cloud API (fase 3)
  Wa.Workers/              # DispatcherWorker, SchedulerWorker, ReconcileWorker
  Wa.Contracts/            # DTOs públicos → vira pacote NuGet + client TS gerado
tests/
  Wa.Domain.Tests/         # régua, backoff, classificação — puro, rápido
  Wa.Application.Tests/    # handlers com portas fakes
  Wa.Integration.Tests/    # Testcontainers: idempotência, concorrência, webhook
```

Dependências apontam para dentro: `Api → Application → Domain`;
`Infrastructure`/`Providers` implementam portas de `Application`. `Domain` não
referencia nada.

---

## 4. Modelo de domínio

```
Application (sistema consumidor: "erp-diprosoft", "floruna")
└── Tenant (empresa_id / tenantId do consumidor)
    ├── Channel        — instância Evolution/WABA, provider, estado de conexão
    ├── Contact        — telefone normalizado + consentimento + opt-outs
    ├── Template       — corpo com variáveis, por tenant, fallback global
    ├── BillingCase    — dívida a cobrar (valor, vencimento, link, referência externa)
    │   └── DunningStep — uma etapa da régua (marco, agendada, enviada, cancelada)
    ├── Message        — unidade de envio (dedupe, tentativas, status, provider ids)
    └── DeliveryReceipt— eventos do provider reconciliados
```

**Chave de escopo é composta: `(applicationId, tenantId)`.** É o que torna o
serviço reusável — o ERP manda `empresa_id`, o Floruna manda `tenantId`, e nunca
se cruzam. Todo índice começa por ela; todo handler recebe o escopo do
token/API key, **nunca do corpo da requisição**.

### 4.1 Coleções e índices

| Coleção | Chave única / índices | Nota |
|---|---|---|
| `applications` | `{ apiKeyHash }` único | API key hasheada (Argon2/PBKDF2), nunca em claro |
| `channels` | `{ applicationId, tenantId, name }` único; `{ provider, instanceName }` único | credencial cifrada (AES-256-GCM) |
| `contacts` | `{ applicationId, tenantId, phoneE164 }` único | consentimento + `optOuts[]` por `(módulo, evento)` |
| `templates` | `{ applicationId, tenantId, key, version }` único | `tenantId: null` = template global (fallback) |
| `billing_cases` | `{ applicationId, tenantId, externalRef }` único | `externalRef` = id da conta no sistema cliente |
| `dunning_steps` | `{ caseId, stage, referenceDate }` **único** | herda a lição do ERP: mesmo marco no mesmo dia nunca duplica |
| `messages` | `{ applicationId, tenantId, dedupeKey }` único; `{ providerMessageId }` esparso | `dedupeKey` = hash de `(contexto, destino, payload)` |
| `outbox` | `{ state, availableAt }` | worker faz claim com lease |
| `receipts` | `{ providerMessageId, status }` | idempotente por evento |

`dunning_steps.referenceDate` é calculada por marco (`vencimento + N dias`),
exatamente como o `data_referencia` do ERP — é isso que impede o cron de 10 em 10
minutos reenviar o mesmo alerta.

### 4.2 Máquina de status da mensagem

```
queued → reserved → accepted → sent → delivered → read
             │           └──────────────┴──> failed(transient) → (backoff) → queued
             └──> failed(permanent) | waiting_channel → (canal reconecta) → queued
```

Regras herdadas e corrigidas:
- **lease de reserva** (20 min) protege contra worker morto;
- backoff `5, 15, 30, 120, 360` min; após a 5ª → `permanent_failure`;
- **desconhecido = transient** (correção do ERP), com teto de tentativas;
- `delivered`/`read` são **sinais**, não status primário; a cascata preenche
  timestamps anteriores vazios.

---

## 5. Régua de cobrança configurável

A régua deixa de ser código (`AlertaSeteDias.php`) e vira **política declarativa
por tenant**, versionada:

```jsonc
{
  "key": "contas-a-receber-padrao",
  "timezone": "America/Fortaleza",
  "sendWindow": { "start": "08:00", "end": "19:00", "weekdays": [1,2,3,4,5,6] },
  "steps": [
    { "stage": "before_7",  "offsetDays": -7, "templateKey": "cobranca.antes",     "priority": "low" },
    { "stage": "before_3",  "offsetDays": -3, "templateKey": "cobranca.antes",     "priority": "low" },
    { "stage": "due_today", "offsetDays":  0, "templateKey": "cobranca.vencehoje", "priority": "normal" },
    { "stage": "late_1",    "offsetDays":  1, "templateKey": "cobranca.atraso",    "priority": "high" },
    { "stage": "late_3",    "offsetDays":  3, "templateKey": "cobranca.atraso",    "priority": "high" },
    { "stage": "late_7",    "offsetDays":  7, "templateKey": "cobranca.atraso",    "priority": "high" },
    { "stage": "late_recurring", "everyDays": 15, "maxOccurrences": 4,
      "templateKey": "cobranca.atraso.persistente", "priority": "high" }
  ],
  "stopOn": ["paid", "cancelled", "renegotiated", "opt_out"],
  "maxMessagesPerContactPerDay": 2
}
```

Isso resolve de uma vez três coisas que hoje exigem deploy: mudar marcos, mudar
janela de horário e mudar teto anti-spam. O `stopOn` é o que o sistema cliente
aciona ao receber o pagamento — `POST /billing-cases/{id}/settle` cancela todas
as etapas futuras **em uma escrita**.

---

## 6. API pública

Autenticação: `Authorization: Bearer <api-key>` por *application*, com escopo de
tenant no header `X-Tenant-Id`. Dois valores de chave aceitos simultaneamente
para rotação — padrão idêntico ao `ServiceTokenGuard` do Floruna.

| Método | Rota | Uso |
|---|---|---|
| `POST` | `/v1/channels` | criar instância (Evolution `instance/create`) |
| `GET` | `/v1/channels/{id}/qrcode` | parear |
| `GET` | `/v1/channels/{id}/status` | conectado? (cacheado) |
| `POST` | `/v1/messages` | **envio avulso** (`Idempotency-Key` obrigatório) |
| `POST` | `/v1/messages/bulk` | lote com rate limit |
| `GET` | `/v1/messages/{id}` | status + timestamps |
| `POST` | `/v1/billing-cases` | registra a dívida → agenda a régua inteira |
| `PATCH` | `/v1/billing-cases/{id}` | valor/vencimento mudou → reagenda |
| `POST` | `/v1/billing-cases/{id}/settle` | pago/cancelado → **para a régua** |
| `POST` | `/v1/contacts/{phone}/opt-out` | LGPD |
| `GET` | `/v1/reports/delivery` | taxa de entrega/leitura por período |
| `POST` | `/webhooks/evolution` | callbacks do provider (auth por `apikey`/HMAC) |
| `POST` | `/webhooks/inbound/{application}` | eventos do sistema cliente (HMAC) |

Exemplo do coração da integração:

```jsonc
// POST /v1/billing-cases
{
  "externalRef": "conta_receber:48213",
  "policyKey": "contas-a-receber-padrao",
  "contact": { "phone": "5585999990000", "name": "Maria Silva" },
  "amount": { "value": 18000, "currency": "BRL" },   // centavos
  "dueDate": "2026-09-15",
  "description": "Mensalidade setembro",
  "paymentLink": "https://pix...",
  "variables": { "empresa": "Pet Center", "documento": "NF 4821" },
  "channelId": "chn_01J..."
}
```
Resposta devolve o caso com as `dunningSteps` já agendadas — o cliente vê a régua
inteira antes de qualquer envio.

### 6.1 Callbacks para quem chamou
O serviço devolve o ciclo de vida por webhook **assinado** (HMAC-SHA256 do corpo
cru, header `X-Wa-Signature`), com retry e DLQ — espelhando o
`WebhookDispatcherService` do Floruna: `message.accepted`, `message.delivered`,
`message.read`, `message.failed`, `dunning.step.sent`, `dunning.case.exhausted`,
`contact.opted_out`.

---

## 7. Integração com cada sistema

### 7.1 Floruna (Flora & Lis)
Trabalho no core: **quase nenhum**. Registrar uma `WebhookSubscription`
apontando para `/webhooks/inbound/floruna`, assinando `order.status_changed`,
`payment.paid`, `checkout.failed`. O serviço traduz evento → template e envia.
Gate `allowWhatsapp` do plano continua no core: o serviço apenas obedece a
resposta de `internal/whatsapp/resolve`.

Único acréscimo sugerido no core: expor no `resolve` também o `provider`
(`evolution` | `meta`) e o `channelId` do serviço — hoje ele devolve só token e
templates da Meta.

### 7.2 ERP Diprosoft
Estrangulamento (*strangler*) em vez de big bang:
1. `EvolutionApiService` vira um cliente HTTP do **novo serviço** (mesma assinatura de método) — nada mais no ERP fala com Evolution;
2. `disparaWhatsappCobranca()` deixa de enfileirar `SendWhatsappMessageJob` e passa a `POST /v1/billing-cases`;
3. `AlertaCron` some — a régua roda no serviço;
4. `WhatsappReguaEnvio` / `WhatsappDispatchControl` viram somente-leitura (histórico), e o painel `whatsapp_logs` passa a ler `/v1/reports`.

Cada passo é reversível por feature flag e pode conviver com o antigo por empresa.

---

## 8. Segurança e LGPD

- Credencial de canal **cifrada** (AES-256-GCM, chave em env/KeyVault), nunca logada;
- API key hasheada em repouso, comparação em tempo constante, rotação com duas chaves válidas;
- Webhook de entrada **sempre** validado (HMAC ou `apikey` do provider); corpo cru guardado para replay controlado;
- Telefone mascarado em log (`5585****0000`); conteúdo de mensagem com retenção configurável (padrão 90 dias) e purga por job;
- **Opt-out honrado em nível de contato**, antes de qualquer política — e propagado por callback ao sistema cliente;
- Rate limit por contato/dia e por canal/minuto (a Evolution não protege ninguém disso);
- Nenhuma rota aceita `tenantId` do corpo — sempre do token.

---

## 9. Fases

| Fase | Entregável | Critério de aceite |
|---|---|---|
| **0 — Fundação** (1 sem) | Solution, Docker Compose (Mongo + Redis + Evolution), CI (build, testes, lint), health, OTel, dispatcher CQRS + behaviors | `docker compose up` sobe tudo; pipeline verde |
| **1 — Envio confiável** (2 sem) | Canais (create/qrcode/status), `POST /v1/messages` com idempotência, outbox + dispatcher com lease, Polly, classificação de falha + backoff | teste de integração: 100 envios concorrentes com a mesma `Idempotency-Key` → 1 mensagem |
| **2 — Rastreamento** (1 sem) | Webhook Evolution, reconciliação por `providerMessageId`, cascata de timestamps, callbacks assinados com retry/DLQ | evento duplicado do provider não altera estado duas vezes |
| **3 — Régua de cobrança** (2 sem) | `BillingCase` + política declarativa + scheduler com lease + `settle` + janela de horário + teto anti-spam | caso pago no meio da régua não envia nem mais uma mensagem; cron rodando em 2 réplicas não duplica |
| **4 — Templates e consentimento** (1 sem) | Templates por tenant com fallback global, variáveis, opt-out, retenção/purga | opt-out bloqueia antes de agendar, não só antes de enviar |
| **5 — Integração real** (2 sem) | Assinatura de webhook no Floruna; ERP estrangulado por flag; relatórios de entrega | uma empresa do ERP roda 100% no serviço novo por 1 semana sem regressão |
| **6 — Oficialização** (depois) | `MetaCloudProvider`, templates HSM, janela de 24 h | loja `pro` do Floruna migra trocando só o `provider` do canal |

Ordem inegociável: **1 → 2 → 3**. Régua sem rastreamento confiável é uma máquina
de spam sem freio.

---

## 10. Qualidade (os gates do repo novo)

- Cobertura **por arquivo** no domínio (régua, backoff, classificação) — mesmo modelo do Floruna, não média global que esconde buraco;
- Testes de concorrência obrigatórios: dois workers disputando a mesma etapa; webhook chegando durante o retry (a race real do ERP);
- `Wa.Contracts` publicado como pacote + OpenAPI versionado; quebra de contrato falha o CI do consumidor;
- Nenhum `provider` acessado fora de `Wa.Providers.*` (teste de arquitetura com NetArchTest);
- Analyzers com `TreatWarningsAsErrors`, nullable habilitado.

---

## 11. Riscos e decisões em aberto

**Riscos**
1. **Ban do número (Evolution/Baileys)** — mitigação: número da própria empresa, opt-out, rate limit, sem lista fria. Registrar ADR aceitando o risco.
2. **Divergência de contrato da Evolution** — o ERP usa "Evolution Go" (`/send/text`); a v2 Node usa `/message/sendText/{instance}`. O adapter precisa de *dialeto* configurável por canal desde o começo.
3. **CQRS virar cerimônia** — a regra: comando/query por caso de uso real, sem "CommandForEverything". Se um handler só chama o repositório, ele não precisava existir.
4. **Régua rodando em duas réplicas** — lease distribuído é requisito da fase 3, não otimização futura.
5. **Migração do ERP** — cortar antes de rastrear é perder auditoria. Fase 5 depende da 2.

**Decisões a tomar**
1. **Nome/repo:** sugestões — `diprosoft-messaging` (descritivo) ou `zapline` (produto). Recomendo o descritivo, já que serve mais de um sistema.
2. **Escopo do serviço inclui conversa/venda?** → **Não.** Isso é o outro bounded context (`WHATSAPP_SERVICE_DESIGN.md`). Este envia e cobra; aquele conversa e vende. Podem compartilhar o adapter de provider mais tarde.
3. **Um canal por empresa ou compartilhado?** → por empresa (é o modelo do ERP hoje e o único que faz sentido para cobrança).
4. **Fila:** outbox Mongo (recomendado, menos infra) ou RabbitMQ desde já? Recomendo outbox, com a porta abstraída.
5. **MediatR:** confirmar a decisão de não adotar por causa da licença comercial — ou orçar a licença.
