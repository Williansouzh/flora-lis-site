# Medusa — workflows observados

Base: `/home/willian/Projects/open source stack/medusa`. O eixo de workflow está em `packages/core/core-flows/src`; steps usam `createStep`, workflows usam `createWorkflow` e muitos steps retornam compensação.

## Cart → Order (`completeCartWorkflow`)

**START**: Cart existente com itens, preços, shipping e payment collection.  
↓ `validateCart`, validações de itens/preços/shipping/payments e confirmação de inventory  
↓ `createOrdersStep` transforma linhas, ajustes, endereços, shipping methods e créditos em Order  
↓ Order nasce `OrderStatus.PENDING` (`cart/workflows/complete-cart.ts:456-542`)  
↓ reserva/confirma inventário e atualiza `cart.completed_at`  
**END**: Cart concluído e Order criado; steps criadores possuem compensação para apagar entidades criadas.

- **Condições/erros:** variantes/preços/estoque/shipping/payment inválidos interrompem o fluxo; `validate-cart*`, `confirm-inventory` e `validate-variant-prices` são pontos de falha.
- **Efeitos:** cria Order/OrderItems, transfere endereço e ajustes, reserva/confirm inventory e marca cart completado.
- **Idempotência/lock:** `process-payment.ts` adquire lock do cart quando recebe webhook; o fluxo de conclusão deve ser estudado com o caller para confirmar reexecução.
- **Rollback:** `createOrdersStep` remove orders criados (`order/steps/create-orders.ts:31-50`); outros steps usam `StepResponse` compensável.

## Payment webhook → capture → order payment

**START**: webhook com `session_id` e `action`.  
↓ consulta payment, session, payment collection e cart  
↓ sem `session_id`, encerra sem agir para evitar associar a cart arbitrário (`process-payment.ts:73-86`)  
↓ lock de cart quando possível  
↓ ação `SUCCESSFUL` → `capturePaymentWorkflow`  
↓ payment collection/order atualizado e cart pode ser completado  
**END**: payment capturado ou fluxo encerrado sem efeito.

- **Eventos/efeitos:** o workflow é explicitamente acionado por webhook e navega por `PaymentActions`.
- **Erros:** ausência de sessão e ausência de payment/cart impedem efeitos; detalhes de provider ficam nos módulos payment.
- **Idempotência:** lock com timeout/TTL aparece no workflow; não foi afirmada idempotência global sem ler o provider específico.

## Order lifecycle

**START**: Order `PENDING`/`DRAFT`.  
↓ `completeOrdersWorkflow` ou atualização de status  
↓ `COMPLETED` quando o fluxo de completion termina  
↓ `CANCELED` por `cancelOrderWorkflow` se não estiver completado  
↓ `ARCHIVED` por archive workflow em estados permitidos  
**END**: Order completed, canceled ou archived.

- **Evidência:** `packages/modules/order/src/services/order-module-service.ts:4025-4169`, `core-flows/src/order/workflows/{complete-orders,cancel-order,archive-orders}.ts`.
- **Validações:** cancelamento rejeita pedido já completed (`cancel-order.ts`); order validation rejeita canceled e estados incompatíveis.
- **Efeitos:** completion cria/atualiza transações e fulfillment conforme workflows compostos; cancelamento cancela pagamentos/fulfillment e libera efeitos associados.
- **Rollback:** workflows de criação usam steps compensáveis; transições de estado não são descritas como rollback, mas como nova transição/cancelamento.

## Inventory reservation / fulfillment / shipment

### Reserva

**START**: item/variant e quantity solicitados.  
↓ `reserveInventoryStep`  
↓ Inventory module verifica item/level/location e cria reservation  
↓ `confirmInventoryStep` valida disponibilidade no contexto da sales channel  
**END**: reservation criada/confirmada ou erro de insuficiência.

**Evidência:** `cart/steps/{reserve-inventory,confirm-inventory}.ts`, `inventory/workflows/` e `packages/modules/inventory/src/models/{inventory-item,inventory-level,reservation-item}.ts`.

### Fulfillment

**START**: Order/items elegíveis e fulfillment provider válido.  
↓ `createFulfillmentWorkflow` valida provider e cria fulfillment/items  
↓ `registerFulfillment`/`registerDelivery` atualizam progresso  
↓ `mark-fulfillment-as-delivered`  
**END**: fulfillment entregue; cancelamento usa `cancel-fulfillment` e pode devolver efeitos ao estoque.

### Shipment

**START**: Fulfillment existente.  
↓ `validateShipmentStep`  
↓ `updateFulfillmentWorkflow` com `shipped_at` e labels/tracking  
**END**: shipment registrado.

**Evidência:** `fulfillment/workflows/create-shipment.ts:38-53`.

## Return / refund / exchange

**START**: Order existente com itens elegíveis.  
↓ workflow de return/exchange cria pedido de mudança e itens  
↓ request/receive/cancel ou complete return  
↓ refund/capture workflows coordenam pagamento quando aplicável  
**END**: Return/Exchange completado, cancelado ou recebido; valores podem gerar credit/refund.

**Evidência:** `order/workflows/return/*`, `order/workflows/exchange/*`, `order/steps/return/*`, `payment/workflows/{refund-payment,refund-payments}.ts`.

- **Validações:** quantidade, itens já retornados/fulfillments e limites de refund aparecem em steps de order/payment.
- **Rollback:** create/update/delete steps de return/exchange retornam `StepResponse` com estado anterior ou ids; isso fornece compensação para falhas parciais.

## Product lifecycle e purchasing

- Product lifecycle é principalmente CRUD/workflows de create/update/delete e status `DRAFT` do model; não foi identificado um lifecycle único comparável ao Order.
- Purchasing/Supplier não aparece como workflow de domínio no core Medusa reconhecido.

## FACTS / INFERENCE

**FACT:** Medusa implementa workflows compostos por steps com compensação e tem fluxos explícitos para cart completion, payment, inventory, fulfillment, return e exchange.  
**Evidence:** diretórios e arquivos citados.

**INFERENCE:** a unidade de consistência é o workflow, não uma transação única envolvendo todos os módulos; compensações e locks tratam efeitos distribuídos.  
**Evidence:** `StepResponse`, `createWorkflow`, locks no payment e módulos separados.
