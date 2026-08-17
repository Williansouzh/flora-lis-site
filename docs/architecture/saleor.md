# Saleor — análise arquitetural

Base: `/home/willian/Projects/open source stack/saleor`.

## 1. Django apps como módulos de domínio — ADAPT

**WHAT — FACT:** account, product, checkout, order, payment, warehouse, shipping, tax, discount, webhook e app são Django apps com models, migrations, tests e GraphQL próprio.

**WHY — INFERENCE:** fornece modularidade convencional, migrations por contexto e ownership claro por pasta.

**TRADE-OFF — INFERENCE:** apps compartilham ORM e importam models/funções entre si; a fronteira é organizacional, não isolamento rígido.

**FLORALIST — RECOMMENDATION:** **ADAPT** a colocalização vertical de schema/repository/service/tests por módulo. O Floralist já segue modules Nest; reforçar import boundaries em vez de trocar framework.

**Project:** Saleor  
**Path:** `saleor/{product,checkout,order,payment,warehouse,shipping,tax}`  
**Concept:** modularidade e bounded contexts  
**Evidence:** apps independentes com models/migrations/tests/schema.

## 2. ORM ativo, managers/querysets e services distribuídos — ADAPT

**WHAT — FACT:** models Django concentram relações e alguns métodos; managers/querysets implementam consultas; regras de aplicação também aparecem em `actions.py`, mutations, tasks e utils. Não há repository layer uniforme.

**WHY — INFERENCE:** aproveita produtividade do Django ORM e reduz boilerplate para uma plataforma centrada em dados.

**TRADE-OFF — INFERENCE:** regras podem se espalhar e acoplar domínio à persistência; testes unitários exigem mais banco/factories.

**FLORALIST — RECOMMENDATION:** **ADAPT** query objects/serviços especializados, mas **AVOID** remover repositories existentes em favor de acesso Mongoose direto em controllers/services.

**Project:** Saleor  
**Path:** `saleor/product/{models.py,managers.py}`; `saleor/order/{models.py,actions.py}`; `saleor/checkout`; `saleor/payment`  
**Concept:** repositories, domain/application services e persistence  
**Evidence:** managers/querysets e actions distribuídas, sem pasta repository central.

## 3. GraphQL por domínio com dataloaders — INVESTIGATE

**WHAT — FACT:** a API GraphQL é composta por schemas de cada app; dataloaders evitam N+1 e mutations fazem autorização/validação/orquestração.

**WHY — INFERENCE:** oferece API headless flexível e composição eficiente para dashboard/storefront.

**TRADE-OFF — INFERENCE:** schema amplo, dataloaders e autorização por field/mutation elevam complexidade e risco de queries caras.

**FLORALIST — RECOMMENDATION:** **INVESTIGATE** dataloading/batching para leituras compostas; **AVOID** migração total de REST/OpenAPI sem caso comprovado.

**Project:** Saleor  
**Path:** `saleor/graphql/api.py`; `saleor/graphql/*/schema.py`; `saleor/graphql/*/dataloaders`  
**Concept:** APIs e caching por request  
**Evidence:** schema composto e dataloaders por domínio.

## 4. Apps, webhooks e eventos como extensão — ADAPT

**WHAT — FACT:** `App`, `Webhook`, subscription query, secret, custom headers e event types permitem extensão externa; plugins internos também existem.

**WHY — INFERENCE:** integra serviços sem executar código de terceiros no processo principal e permite subscrever eventos selecionados.

**TRADE-OFF — INFERENCE:** webhooks exigem assinatura, retry, circuit breaker, idempotência e observabilidade; queries de subscription aumentam validação.

**FLORALIST — RECOMMENDATION:** **ADOPT** webhooks externos sobre outbox, com assinatura, entrega auditável e retry. **AVOID** plugins internos legados como mecanismo principal de extensão.

**Project:** Saleor  
**Path:** `saleor/app/models.py`; `saleor/webhook/models.py:18-75`; `saleor/webhook/transport`; `saleor/plugins`  
**Concept:** plugins, extensions e events  
**Evidence:** App/Webhook persistentes, transportes e circuit breaker.

## 5. Celery/Redis para tarefas e cache — ADAPT

**WHAT — FACT:** dependências/configuração incluem Celery e Redis; apps possuem `tasks.py`; caches e tarefas processam webhooks, thumbnails, search e manutenção.

**WHY — INFERENCE:** retira trabalho lento do request e permite escalar consumers separadamente.

**TRADE-OFF — INFERENCE:** requer broker, retries, schedules e controle de duplicidade; tarefas podem observar estado já alterado.

**FLORALIST — RECOMMENDATION:** **ADAPT**. Unificar tarefas duráveis em queue/outbox; manter execução síncrona apenas para operações que precisam completar no request.

**Project:** Saleor  
**Path:** `pyproject.toml` (Celery/Redis); `saleor/**/tasks.py`; `saleor/settings.py`  
**Concept:** queues e caching  
**Evidence:** dependências e tasks por app.

## 6. PostgreSQL constraints, atomic e row locking — ADOPT

**WHAT — FACT:** models usam unique/check constraints e índices; código usa `transaction.atomic` e `select_for_update` em operações concorrentes; TransactionEvent tem idempotency constraint.

**WHY — INFERENCE:** protege invariantes no banco e serializa operações críticas como estoque/pagamento.

**TRADE-OFF — INFERENCE:** locks podem reduzir throughput/deadlock; constraints exigem tratamento claro de conflito.

**FLORALIST — RECOMMENDATION:** **ADOPT** a filosofia: CAS/unique indexes/atomic updates no Mongo para reservas, caixa, webhooks e cupons. Evitar lock distribuído onde atomicidade do storage resolve.

**Project:** Saleor  
**Path:** `saleor/payment/models.py:260-269`; ocorrências de `transaction.atomic`/`select_for_update` em checkout/order/payment/warehouse  
**Concept:** transactions, concurrency e idempotência  
**Evidence:** constraints e locking explícitos.

## 7. Channel é contexto comercial, não tenant de segurança — ADAPT

**WHAT — FACT:** Channel condiciona checkout, prices, warehouse, shipping e webhooks; permissões são avaliadas separadamente.

**WHY — INFERENCE:** suporta múltiplos mercados/canais no mesmo catálogo.

**TRADE-OFF — INFERENCE:** confundir channel com tenant deixa relações globais compartilhadas e pode quebrar isolamento.

**FLORALIST — RECOMMENDATION:** **ADAPT** channel abaixo do tenant; **AVOID** usá-lo como substituto de tenantId obrigatório.

**Project:** Saleor  
**Path:** `saleor/channel`; channel listings em product/shipping; filtros de webhook  
**Concept:** multi-tenancy  
**Evidence:** channel é FK/listing transversal, sem banco/schema isolado por tenant.

## 8. Permissions + Sentry/OpenTelemetry — ADOPT

**WHAT — FACT:** permissions são enums/mixins e checadas por mutations/resolvers; dependências incluem Sentry e OpenTelemetry, com logging/tracing no core.

**WHY — INFERENCE:** garante controle fino da API e correlação de operações distribuídas.

**TRADE-OFF — INFERENCE:** autorização granular aumenta matriz de testes; tracing tem custo de volume.

**FLORALIST — RECOMMENDATION:** **ADOPT** autorização declarativa e spans em checkout/payment/outbox. O Floralist já usa guards/Sentry; ampliar sem criar um segundo modelo de permission.

**Project:** Saleor  
**Path:** `saleor/permission`; `saleor/graphql/**/mutations`; `pyproject.toml`; `saleor/core/telemetry`  
**Concept:** authorization e observability  
**Evidence:** permission enums/checks e dependências de telemetria.
