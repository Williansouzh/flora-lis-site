# Vendure — workflows observados

Base: `/home/willian/Projects/open source stack/vendure`. O fluxo é implementado por state machines configuráveis, services e EventBus.

## Order lifecycle

**START**: Order state `Created` (`OrderStateMachine` initial state).  
↓ transitions configuradas pelo `OrderProcess`/`DefaultOrderProcess`  
↓ `AddingItems`/`Draft` enquanto o pedido está ativo  
↓ `ArrangingPayment` → `PaymentAuthorized` ou `PaymentSettled` conforme payment process  
↓ `ArrangingFulfillment` → `Fulfillment`/`Shipped`/`Delivered`  
↓ `Cancelled` em fluxo permitido  
**END**: `Delivered`, `Cancelled` ou estado customizado configurado.

- **Evidência:** `packages/core/src/service/helpers/order-state-machine/{order-state,order-state-machine}.ts`; `config/order/default-order-process.ts`; `service/services/order.service.ts:1307-1333`.
- **Validações:** `canTransition`/state machine, `onTransitionStart`, order process e strategies; transição inválida retorna `OrderStateTransitionError`.
- **Eventos:** `OrderStateTransitionEvent` e `OrderPlacedEvent` publicados após transição.
- **Transação/rollback:** `OrderService.transitionToState` envolve save, hooks e publicação em contexto transacional; comentários em `order.service.ts:1313-1318` explicam rollback se hook falhar.

## Payment lifecycle

**START**: Payment state `Created`.  
↓ handler/process valida método e contexto  
↓ `Authorized`/`Settled` em processos configurados, ou `Error`  
↓ `Cancelled` quando cancelado  
**END**: Settled, Error ou Cancelled.

- **Evidência:** `service/helpers/payment-state-machine/payment-state.ts` e `payment-state-machine.ts`; `config/payment/default-payment-process.ts`.
- **Efeito cruzado:** default payment process transiciona Order para `PaymentSettled`/`PaymentAuthorized` (`default-payment-process.ts:59-88`).
- **Erros:** `PaymentStateTransitionError`, PaymentDeclined/Failed e CancelPayment aparecem no error model.
- **Eventos/atomicidade:** `PaymentStateTransitionEvent`; `PaymentService` envolve save e hooks em transação.

## Fulfillment / shipment

**START**: Fulfillment state `Created`.  
↓ `Pending` após validação/processo  
↓ `Shipped` e `Delivered` adicionados pelo default fulfillment process  
↓ `Cancelled` se cancelado  
**END**: Delivered ou Cancelled.

- **Evidência:** `service/helpers/fulfillment-state-machine/fulfillment-state.ts`; `config/fulfillment/default-fulfillment-process.ts`; `fulfillment.service.ts:154-168`.
- **Condições:** fulfillment handler/provider valida itens, order e método; `onTransitionStart` pode bloquear.
- **Efeitos:** default process transiciona Order conforme próximos estados disponíveis; EventBus publica fulfillment/state events.
- **Shipment:** shipment é uma operação/estado do fulfillment; tracking e shipment resolvers/services devem ser lidos junto a `fulfillment.service.ts`.

## Refund

**START**: Refund state `Pending`.  
↓ payment handler/process valida amount e order/payment  
↓ `Settled` se refund concluído  
↓ `Failed` em falha  
**END**: Settled ou Failed.

- **Evidência:** `service/helpers/refund-state-machine/refund-state.ts`, `refund-state-machine.ts`, `config/refund/default-refund-process.ts`.
- **Condições/erros:** `RefundAmountError`, `NothingToRefund`, `RefundOrderStateError`, `RefundStateTransitionError` e `RefundPaymentIdMissingError` existem no catálogo de erros.
- **Eventos/transação:** refund state transition é processado por state machine e service transacional; efeitos de payment devem ser confirmados no handler configurado.

## Inventory / stock allocation

**START**: ProductVariant com `stockOnHand` e `stockAllocated`; Order entra em estado que aciona `StockAllocationStrategy`.  
↓ strategy decide se deve alocar  
↓ cria `StockMovementType.ALLOCATION` e aumenta allocated  
↓ fulfillment cria `SALE` e reduz on-hand/allocated conforme configuração  
↓ cancelamento cria `RELEASE` ou `CANCELLATION`  
**END**: estoque alocado, vendido, liberado ou cancelado.

- **Evidência:** `config/order/{stock-allocation-strategy,default-stock-allocation-strategy}.ts`; `entity/stock-movement/{allocation,sale,release,cancellation}.entity.ts`; `packages/core/e2e/stock-control.e2e-spec.ts:288-456`.
- **Condições:** tracked inventory, threshold, stockOnHand e quantidade; e2e testa insuficiência e partial fulfillment.
- **Erros:** `InsufficientStockError`, `InsufficientStockOnHandError`, `ItemsAlreadyFulfilledError`.
- **Idempotência:** e2e verifica que transicionar Payment de Authorized para Settled não realoca estoque (`stock-control.e2e-spec.ts:740-780`).

## Product lifecycle / purchasing

- **Product lifecycle:** CRUD e estratégias de catálogo; não foi identificada uma state machine geral de Product.
- **Purchasing:** Supplier/Purchase workflow não foi localizado no core Vendure reconhecido.

## FACTS / INFERENCE

**FACT:** Vendure usa quatro state machines distintas (Order, Payment, Fulfillment, Refund), hooks start/end e transações nos services.  
**Evidence:** diretórios `service/helpers/*-state-machine`, services e EventBus.

**INFERENCE:** efeitos cruzados — pagamento alterando Order e fulfillment alterando Order/stock — são governados por processos configuráveis em vez de lógica fixa só na entidade.  
**Evidence:** `Default*Process`, strategies e services.
