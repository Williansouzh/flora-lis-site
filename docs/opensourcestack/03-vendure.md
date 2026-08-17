# Vendure

## FACTS

### Pedido usa estado explícito e máquina de estados

**Project:** Vendure  
**Path:** `/home/willian/Projects/open source stack/vendure/packages/core/src/entity/order/order.entity.ts:35-92`  
**Concept:** pedido  
**Evidence:** a entidade declara `state`, `active` e `orderPlacedAt`; a documentação no próprio código diz que transições são governadas por `OrderState` e uma state machine.

### Pedido concentra o contexto necessário para fulfillment

**Project:** Vendure  
**Path:** `/home/willian/Projects/open source stack/vendure/packages/core/src/entity/order/order.entity.ts:101-150`  
**Concept:** entidades  
**Evidence:** `Order` relaciona linhas, cupons, promoções, endereços, pagamentos, fulfillments, moeda, custom fields e canal.

### Channel é mais que uma loja visual

**Project:** Vendure  
**Path:** `/home/willian/Projects/open source stack/vendure/packages/core/src/entity/channel/channel.entity.ts:20-36`, `40-100`  
**Concept:** multi-contexto  
**Evidence:** o código associa canal a moeda, idioma, zonas fiscal/frete, produtos, estoque, promoções, métodos de pagamento e pedidos/clientes; o token identifica o canal em requisições GraphQL.

### Eventos e jobs são primitives de extensão

**Project:** Vendure  
**Path:** `/home/willian/Projects/open source stack/vendure/packages/core/src/event-bus/event-bus.ts:57-80`, `.../job-queue/job-queue.service.ts:16-28`  
**Concept:** arquitetura assíncrona  
**Evidence:** o `EventBus` publica eventos para assinantes e o `JobQueueService` fornece filas para trabalho em background.

## INFERENCE

**Project:** Vendure  
**Path:** entidades e serviços acima  
**Concept:** extensibilidade com governança  
**Evidence:** state machine limita transições inválidas, enquanto plugins/eventos/jobs permitem adicionar comportamento sem acoplar o núcleo a cada integração. O custo é maior complexidade de configuração e observabilidade.

## RECOMMENDATION para o Floralist

**Project:** Floralist  
**Path:** `api/src`  
**Concept:** estados e eventos  
**Evidence:** criar uma tabela de transições permitidas para pedido, sessão de caixa e resgate de fidelidade; emitir eventos após persistência e usar jobs para notificações/integrações. A recomendação não implica adotar GraphQL ou o modelo completo de Channel.
