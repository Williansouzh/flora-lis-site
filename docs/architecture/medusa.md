# Medusa — análise arquitetural

Base analisada: `/home/willian/Projects/open source stack/medusa`. Classificações referem-se ao Floralist atual, não à qualidade absoluta do Medusa.

## 1. Módulos como fronteiras de capacidade — ADAPT

**WHAT — FACT:** o monorepo separa `order`, `cart`, `product`, `inventory`, `payment`, `pricing`, `promotion`, `tax`, `fulfillment` e infraestrutura em `packages/modules/*`. Cada módulo exporta um serviço por `Module(Modules.X, { service })`; o Order module expõe `OrderModuleService` e contratos como `IOrderModuleService`.

**WHY — INFERENCE:** isso permite trocar implementações, limitar dependências e coordenar capacidades por contratos, sem fundir todos os models em um único ORM context.

**TRADE-OFF — INFERENCE:** aumenta a quantidade de contratos, link modules, DTOs e coordenação. O `OrderModuleService` ainda é grande e injeta muitos serviços internos, mostrando que modularidade de pacote não elimina hotspots internos.

**FLORALIST — RECOMMENDATION:** **ADAPT**. Manter os módulos Nest existentes e fortalecer contratos entre orders, stock, payments e loyalty. Não importar a infraestrutura de modules SDK; o ADR 0002 já define services/repositories/casos de uso.

**Project:** Medusa  
**Path:** `packages/modules/order/src/index.ts:1-6`; `packages/modules/order/src/services/order-module-service.ts:95-143`; `package.json:4-19`  
**Concept:** bounded contexts e dependency boundaries  
**Evidence:** registro explícito do módulo, interface de serviço e lista de módulos separados.

## 2. Workflows compostos com compensação — ADOPT

**WHAT — FACT:** operações entre módulos usam `createWorkflow` e `createStep`. Steps podem retornar estado de compensação; `createOrdersStep` apaga orders criados se uma etapa posterior falhar.

**WHY — INFERENCE:** resolve consistência de operações com múltiplos módulos ou efeitos externos, onde uma única transação de banco não cobre todo o fluxo.

**TRADE-OFF — INFERENCE:** exige desenho explícito de compensações, idempotência e observabilidade; rollback lógico pode não restaurar perfeitamente um efeito externo.

**FLORALIST — RECOMMENDATION:** **ADOPT** para checkout, pagamento, reserva de estoque, publicação de tenant e reembolso. O Floralist já possui outbox, compensação e casos de uso; falta tornar o contrato de step/compensação uniforme nos fluxos críticos.

**Project:** Medusa  
**Path:** `packages/core/core-flows/src/order/steps/create-orders.ts:31-50`; `packages/core/core-flows/src/cart/workflows/complete-cart.ts`; `packages/core/workflows-sdk/src`  
**Concept:** application services, workflows e rollback  
**Evidence:** composição declarativa e função de compensação do step.

## 3. Persistência modular + query/link layer — INVESTIGATE

**WHAT — FACT:** models usam a DSL DML e MikroORM; serviços internos recebem repositories/transaction managers. Relações entre módulos são resolvidas por joiner/link/query layers, enquanto relações internas permanecem no módulo.

**WHY — INFERENCE:** reduz acoplamento ORM entre módulos e permite consultar um grafo de dados sem criar dependências diretas em cada entidade externa.

**TRADE-OFF — INFERENCE:** abstração elevada, debugging mais difícil e risco de duplicar conceitos de repository/query. A equipe precisa dominar DML, joiner e geração de migrations.

**FLORALIST — RECOMMENDATION:** **INVESTIGATE** apenas para leituras compostas entre módulos. O Mongo/Mongoose atual e repositories explícitos são suficientes; uma query layer genérica só se justifica se a composição orders/products/customers continuar proliferando.

**Project:** Medusa  
**Path:** `packages/modules/*/src/models`; `packages/modules/order/src/joiner-config.ts`; `packages/core/query/src`; `order-module-service.ts:95-117`  
**Concept:** repositories, persistence e dependency boundaries  
**Evidence:** repositories internos, DML models e joiner config.

## 4. Event bus e filas intercambiáveis — ADAPT

**WHAT — FACT:** há implementações local e Redis do EventBus. A local agrupa eventos por `eventGroupId` até liberação; a Redis usa BullMQ/Redis com Queue e Worker assíncronos.

**WHY — INFERENCE:** permite desenvolvimento simples em processo e produção distribuída, preservando o contrato de eventos.

**TRADE-OFF — INFERENCE:** comportamento local e distribuído não é idêntico; entrega assíncrona exige retry, deduplicação, DLQ e monitoramento.

**FLORALIST — RECOMMENDATION:** **ADAPT**. Preservar outbox como fonte confiável e oferecer transportes in-process/Redis atrás de contrato. Não substituir outbox por EventEmitter puro.

**Project:** Medusa  
**Path:** `packages/modules/event-bus-local/src/services/event-bus-local.ts:18-40,84-140`; `packages/modules/event-bus-redis/src/services/event-bus-redis.ts:15-106`  
**Concept:** events, queues e caching infrastructure  
**Evidence:** duas implementações e agrupamento de eventos para transações distribuídas.

## 5. REST Admin/Store e providers extensíveis — ADAPT

**WHAT — FACT:** APIs HTTP ficam em `packages/medusa/src/api/admin` e `store`, com route, middleware, validator e query config. Pagamento, fulfillment, file, notification, auth e outros recursos têm providers/plugins.

**WHY — INFERENCE:** separa públicos e permite integrar fornecedores sem acoplar o core a um vendor.

**TRADE-OFF — INFERENCE:** amplia superfície de extensão e matriz de testes; compatibilidade de providers vira responsabilidade arquitetural.

**FLORALIST — RECOMMENDATION:** **ADOPT** a separação de APIs/públicos e contratos de provider; **AVOID** um sistema de plugins genérico prematuro. Os módulos integrations/payments/mail/storage já são os pontos naturais.

**Project:** Medusa  
**Path:** `packages/medusa/src/api/{admin,store}`; `packages/modules/providers`; `packages/plugins`  
**Concept:** APIs, plugins e extensions  
**Evidence:** rotas separadas e packages de provider/plugin.

## 6. Transações, locking e concorrência — ADOPT

**WHAT — FACT:** serviços aceitam transaction manager/context; workflows usam locks em operações como processamento de payment/cart; events podem ser retidos até a fase transacional terminar.

**WHY — INFERENCE:** evita conclusão duplicada, corrida de estoque e publicação de evento antes do commit lógico.

**TRADE-OFF — INFERENCE:** locks introduzem timeout, deadlock e dependência de infraestrutura; compensação ainda é necessária para efeitos externos.

**FLORALIST — RECOMMENDATION:** **ADOPT** para checkout, reservas, caixa e webhooks. Preferir CAS/leases e idempotency keys já presentes no Floralist; usar distributed lock somente quando o recurso não puder ser protegido por atomicidade do banco.

**Project:** Medusa  
**Path:** `packages/core/core-flows/src/payment/workflows/process-payment.ts:102-109`; `packages/core/orchestration/src/transaction`; `packages/core/utils/src/modules-sdk/decorators/inject-transaction-manager.ts`; `packages/modules/order/src/services/order-module-service.ts`  
**Concept:** transactions e concurrency  
**Evidence:** lock por cart e injeção explícita de transaction manager.

## 7. Sales channel/store não equivalem a tenant isolado — AVOID

**WHAT — FACT:** order/cart referenciam `sales_channel_id`; módulos Store e SalesChannel contextualizam catálogo/operação. Não foi identificada garantia de isolamento SaaS por tenant equivalente ao `tenantId` do Floralist.

**WHY — INFERENCE:** canais resolvem segmentação comercial, não necessariamente segurança multi-tenant.

**TRADE-OFF — INFERENCE:** reutilizar channel como tenant pode vazar dados se filtros/autorização não forem universais.

**FLORALIST — RECOMMENDATION:** **AVOID** substituir tenant por sales channel. Channel pode ser adaptado futuramente como canal de venda dentro de um tenant.

**Project:** Medusa  
**Path:** `packages/modules/sales-channel`; `packages/modules/store`; models Cart/Order  
**Concept:** multi-tenancy e authorization  
**Evidence:** IDs de sales channel no domínio, sem boundary de tenant observado.

## 8. Telemetria de framework — ADAPT

**WHAT — FACT:** o monorepo possui `medusa-telemetry`, logging injetado e dashboard de workflow executions.

**WHY — INFERENCE:** fornece visibilidade de runtime e diagnóstico de workflows/plugins.

**TRADE-OFF — INFERENCE:** telemetria interna aumenta volume/custo e pode criar dependência do framework.

**FLORALIST — RECOMMENDATION:** **ADAPT** a timeline de workflows e correlação por tenant/order; manter Sentry/métricas atuais como stack independente.

**Project:** Medusa  
**Path:** `packages/medusa-telemetry`; `packages/admin/dashboard/src/routes/workflow-executions`; EventBus services  
**Concept:** observability  
**Evidence:** pacote de telemetria, logs e UI de execução.
