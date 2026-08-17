# Vendure — análise arquitetural

Base: `/home/willian/Projects/open source stack/vendure`.

## 1. Core NestJS modular com services de aplicação — ADAPT

**WHAT — FACT:** Vendure organiza o core em módulos Nest, entidades TypeORM, services e helpers/strategies. `OrderService`, `PaymentService` e `FulfillmentService` orquestram entidades e state machines.

**WHY — INFERENCE:** centraliza casos de uso e DI, mantendo controllers/resolvers finos e infraestrutura substituível.

**TRADE-OFF — INFERENCE:** o core compartilhado acumula muitos serviços e relações; bounded contexts são menos fisicamente isolados que no Medusa.

**FLORALIST — RECOMMENDATION:** **ADAPT**. É o estilo mais próximo do backend Nest atual. Manter modules/services, mas preservar repositories e boundaries do ADR 0002 para evitar um “core” acoplado.

**Project:** Vendure  
**Path:** `packages/core/src/service/service.module.ts`; `service/services`; `entity`; `api/api.module.ts`  
**Concept:** modularidade, services e bounded contexts  
**Evidence:** módulos Nest registram services, state machines e API.

## 2. State machines e strategies configuráveis — ADOPT

**WHAT — FACT:** Order, Payment, Fulfillment e Refund têm state machines; processos configuráveis adicionam transições e hooks `onTransitionStart/End/Error`.

**WHY — INFERENCE:** torna transições válidas explícitas e permite customizar política sem espalhar `if` por services.

**TRADE-OFF — INFERENCE:** configuração pode ficar difícil de rastrear; plugins podem alterar comportamento global e ampliar o espaço de estados.

**FLORALIST — RECOMMENDATION:** **ADOPT** para Order, CashSession, Payment e Refund. Manter conjuntos de estados pequenos e transições testadas; custom states devem ser raros.

**Project:** Vendure  
**Path:** `packages/core/src/service/helpers/*-state-machine`; `packages/core/src/config/{order,payment,fulfillment,refund}`  
**Concept:** domain services e workflows  
**Evidence:** quatro máquinas e hooks configuráveis.

## 3. Plugins e strategies como extensão — ADAPT

**WHAT — FACT:** `@VendurePlugin`, configurable operations, payment/fulfillment handlers e strategies estendem schema, providers e comportamento. Plugins padrão cobrem queue, scheduler, search e cache.

**WHY — INFERENCE:** permite customizar uma plataforma distribuível sem forks no core.

**TRADE-OFF — INFERENCE:** ordem de plugins, compatibilidade e side effects tornam boot/configuração mais complexos; extensão ampla reduz previsibilidade.

**FLORALIST — RECOMMENDATION:** **ADAPT** apenas para integrações tipadas e strategies selecionadas. **AVOID** marketplace/runtime arbitrário de plugins enquanto o produto e a equipe forem controlados.

**Project:** Vendure  
**Path:** `packages/core/src/plugin`; `packages/*-plugin`; `packages/dev-server/example-plugins`; `packages/core/src/config`  
**Concept:** plugins e extensions  
**Evidence:** decorator/plugin packages e handlers configuráveis.

## 4. Shop API e Admin API GraphQL separadas — INVESTIGATE

**WHAT — FACT:** schemas/resolvers GraphQL são separados em `shop` e `admin`, com entity resolvers comuns e RequestContext.

**WHY — INFERENCE:** isola públicos, permissões e casos de uso, oferecendo composição flexível ao dashboard/storefront.

**TRADE-OFF — INFERENCE:** GraphQL exige proteção contra queries caras, dataloading, schema governance e tooling adicional.

**FLORALIST — RECOMMENDATION:** **INVESTIGATE** a separação de públicos, mas **AVOID** migração geral para GraphQL agora. REST/OpenAPI já é contrato do produto; projections/BFF podem resolver composição específica.

**Project:** Vendure  
**Path:** `packages/core/src/api/schema/{shop-api,admin-api}`; `api/resolvers/{shop,admin,entity}`  
**Concept:** APIs  
**Evidence:** dois schemas e conjuntos de resolvers.

## 5. TransactionalConnection e eventos após transição — ADOPT

**WHAT — FACT:** services usam `TransactionalConnection.withTransaction`; state save, hooks e publicação de eventos são envolvidos em transação. EventBus retém/publica eventos respeitando a infraestrutura transacional.

**WHY — INFERENCE:** evita estado persistido sem efeitos internos obrigatórios e eventos emitidos antes da confirmação.

**TRADE-OFF — INFERENCE:** subscribers longos dentro da transação aumentam lock time; efeitos externos ainda precisam de outbox/retry.

**FLORALIST — RECOMMENDATION:** **ADOPT** atomicidade entre mudança de estado e outbox. Não executar integrações remotas dentro da transação.

**Project:** Vendure  
**Path:** `packages/core/src/connection/transactional-connection.ts`; `service/services/order.service.ts:1307-1333`; `event-bus/event-bus.ts`  
**Concept:** transactions, events e concurrency  
**Evidence:** `withTransaction` e comentários de rollback atômico em transitions.

## 6. EventBus + JobQueue + cache strategy — ADAPT

**WHAT — FACT:** EventBus publica eventos tipados; JobQueueService cria filas por strategy; plugins fornecem queue/cache/scheduler. CacheService abstrai backend.

**WHY — INFERENCE:** desacopla trabalho assíncrono e permite deployment in-memory ou persistente.

**TRADE-OFF — INFERENCE:** consistência eventual, retries e compatibilidade entre strategies ampliam custo operacional.

**FLORALIST — RECOMMENDATION:** **ADAPT**. Consolidar outbox, mail queue e scheduler sob contratos comuns, preservando fallback sem Redis somente onde a semântica for segura.

**Project:** Vendure  
**Path:** `packages/core/src/event-bus`; `job-queue/job-queue.service.ts`; `cache`; `packages/job-queue-plugin`  
**Concept:** events, queues e caching  
**Evidence:** serviços e plugins de infraestrutura.

## 7. Channel como contexto transversal — ADAPT

**WHAT — FACT:** `RequestContext` transporta channel, session, language e currency; entidades `ChannelAware` são filtradas/associadas ao channel.

**WHY — INFERENCE:** suporta lojas/regiões/canais no mesmo deployment e evita passar contexto comercial manualmente em cada método.

**TRADE-OFF — INFERENCE:** filtros implícitos podem mascarar consultas incorretas; Channel não garante isolamento forte de tenant.

**FLORALIST — RECOMMENDATION:** **ADAPT** o conceito de request context, que já existe via tenant context. Manter tenant como boundary de segurança e modelar channel abaixo dele, se necessário.

**Project:** Vendure  
**Path:** `packages/core/src/api/common/request-context.ts`; `entity/channel`; interfaces `ChannelAware`  
**Concept:** multi-tenancy e context propagation  
**Evidence:** channel/language/session no RequestContext e relações ChannelAware.

## 8. Authorization declarativa e observabilidade — ADOPT

**WHAT — FACT:** resolvers usam decorators/permissões e RequestContext; o core possui Logger, health checks, telemetry plugin e eventos ricos.

**WHY — INFERENCE:** centraliza políticas de acesso e fornece diagnóstico transversal.

**TRADE-OFF — INFERENCE:** decorators podem esconder a política efetiva; permissões customizadas exigem governança.

**FLORALIST — RECOMMENDATION:** **ADOPT** permissions declarativas por endpoint e auditoria de transições. Integrar com guards/plan features atuais, sem duplicar dois sistemas de autorização.

**Project:** Vendure  
**Path:** `packages/core/src/api/decorators/allow.decorator.ts`; `api/middleware/auth-guard.ts`; `health-check`; `packages/telemetry-plugin`  
**Concept:** authorization e observability  
**Evidence:** decorators/guard, health registry e plugin de telemetria.
