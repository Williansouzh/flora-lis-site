# Comparação arquitetural

## Resumo executivo

| Tema | Medusa | Vendure | Saleor | ERPNext | Floralist |
|---|---|---|---|---|---|
| Fronteira principal | módulo de capacidade | core Nest + services/strategies | Django app | módulo + DocType | Nest module + ADR de camadas |
| Orquestração | workflow/step/compensation | services + state machines | mutations/actions/tasks | lifecycle/hook | casos de uso + services/outbox |
| Persistência | DML/MikroORM por módulo | TypeORM/TransactionalConnection | Django ORM/managers | Frappe ORM direto | Mongoose/repositories |
| Assíncrono | EventBus local/Redis, workflow engine | EventBus/JobQueue/plugins | Celery/Redis/webhooks | scheduler/enqueue Frappe | outbox, queues e scheduler |
| Extensão | providers/plugins/modules | plugins/strategies/handlers | apps/webhooks/plugins | hooks/overrides | contracts/integrations |
| API | REST Admin/Store | GraphQL Shop/Admin | GraphQL por domínio | whitelisted REST/RPC/portal | REST/OpenAPI + Next routes |
| Contexto | store/sales channel | RequestContext/channel | channel | site/company | tenant context |

## Decisões consolidadas para o Floralist

### ADOPT

1. **State machines pequenas para agregados críticos.**  
   **WHAT:** transições explícitas e testadas, inspiradas no Vendure.  
   **WHY:** evita flags incompatíveis em Order, Payment, Refund e CashSession.  
   **TRADE-OFF:** exige migração e disciplina de transição.  
   **FLORALIST:** adequado aos módulos existentes; não requer troca de framework.

2. **Workflow com compensação para operações multi-módulo.**  
   **WHAT:** steps, resultado, compensação e idempotência, como no Medusa.  
   **WHY:** checkout/pagamento/estoque/outbox não cabem sempre em uma transação simples.  
   **TRADE-OFF:** mais código operacional e testes de falha parcial.  
   **FLORALIST:** já existem sinais desse padrão em signup, orders e outbox; padronizar.

3. **Atomicidade entre estado e outbox/evento.**  
   **WHAT:** persistir mudança e evento na mesma unidade transacional; publicar depois.  
   **WHY:** evita evento fantasma ou mudança sem evento.  
   **TRADE-OFF:** requer dispatcher, retries e retenção.  
   **FLORALIST:** compatível com o OutboxModule atual.

4. **Invariantes no storage e concorrência explícita.**  
   **WHAT:** unique indexes, CAS, leases e idempotency keys; row lock apenas onde aplicável.  
   **WHY:** protege estoque, caixa, cupom e webhook sob concorrência.  
   **TRADE-OFF:** conflitos precisam virar erros de domínio/retry.  
   **FLORALIST:** já há CAS/leases; expandir de modo consistente.

5. **Documentos auditáveis e reversões para finanças/estoque.**  
   **WHAT:** append-only, submit/cancel/reversal inspirado no ERPNext.  
   **WHY:** preserva reconciliação e explicabilidade.  
   **TRADE-OFF:** storage e consultas mais complexos.  
   **FLORALIST:** adequado a fiscal, cash sessions, payment events e stock movements.

### ADAPT

1. **Módulos verticais:** manter Nest modules, colocalizando controller/use case/domain/repository/test sem adotar SDK de módulos externo.
2. **Providers/strategies:** contratos tipados para payment, mail, storage, fiscal e delivery; extensão controlada em compile/deploy time.
3. **Request context:** tenant como boundary obrigatório; channel/store/branch como dimensão subordinada.
4. **Event bus + queue:** outbox durável como fonte; transportes local/Redis intercambiáveis somente com semântica documentada.
5. **Observabilidade de workflows:** correlation/tenant/order IDs, timeline de steps, retries e DLQ, integrados a Sentry/métricas.
6. **Webhooks externos:** assinatura, event id idempotente, retry, circuit breaker e delivery log, como no Saleor.

### INVESTIGATE

1. **Read/query layer composta:** avaliar se um query service reduz joins/composição entre orders, products, customers e stock sem virar abstração genérica.
2. **GraphQL/BFF:** somente para telas com composição comprovadamente problemática; REST/OpenAPI continua padrão.
3. **Metadata configurável:** estudar DocTypes apenas como referência para custom fields/forms, não como substituição do domínio.
4. **Channel/branch dentro do tenant:** modelar apenas quando houver requisitos reais de múltiplos canais ou filiais.

### AVOID

1. Usar sales channel, Channel ou Company como substituto do `tenantId` de segurança.
2. Plugin runtime genérico/marketplace antes de existir necessidade de terceiros instalarem extensões.
3. Acesso direto ao ORM espalhado em controllers/domain services.
4. Hooks globais/overrides de classe como mecanismo principal de composição.
5. Migração ampla para GraphQL ou para outro framework apenas para copiar a estrutura estudada.
6. Executar chamadas externas dentro da transação de banco.

## Comparação por qualidade arquitetural

| Qualidade | Referência mais forte | Principal custo |
|---|---|---|
| Boundary modular | Medusa | contratos/query/link infrastructure |
| Lifecycle explícito | Vendure | configuração e expansão de estados |
| API headless/extensão externa | Saleor | GraphQL/webhook operational complexity |
| Auditabilidade ERP | ERPNext | peso documental e acoplamento Frappe |
| Plugin/strategy | Vendure | previsibilidade e compatibilidade |
| Workflow compensável | Medusa | desenho de rollback lógico |
| Constraints/idempotência | Saleor | conflitos e locking |
| Backoffice metamodelado | ERPNext | lock-in do framework |

## Base factual do Floralist usada na classificação

**Project:** Floralist  
**Path:** `docs/adr/0002-architectural-boundaries.md`; `docs/ENGINEERING_COMPLEXITY_BASELINE.md`; `api/src/modules`; `api/src/modules/outbox`; `api/src/common`; `api/src/app.module.ts`  
**Concept:** arquitetura atual  
**Evidence:** Nest modules, repositories, casos de uso, tenant context, outbox, Redis opcional, guards/interceptors e gates de import sem ciclos.

## Natureza das classificações

- Os itens **WHAT** marcados como FACT vêm do código dos projetos.
- Os itens **WHY** e **TRADE-OFF** são INFERENCE baseada nessas evidências.
- Os itens **FLORALIST** e as classes ADOPT/ADAPT/AVOID/INVESTIGATE são RECOMMENDATION.
