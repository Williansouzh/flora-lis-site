# Saleor — workflows observados

Base: `/home/willian/Projects/open source stack/saleor`. Saleor não apresenta um diretório central de workflows; os fluxos são distribuídos entre mutations GraphQL, `actions.py`, `tasks.py`, webhooks e métodos de modelo.

## Checkout → Order

**START**: Checkout com linhas, channel, endereço e método de entrega.  
↓ valida disponibilidade de variant, shipping method e totais  
↓ autorização/cobrança é derivada dos TransactionEvents  
↓ criação de Order a partir de Checkout  
↓ Checkout deixa de ser a fase ativa e Order recebe linhas/snapshots  
**END**: Order criado em status inicial (`UNFULFILLED` ou origem específica) ou erro GraphQL.

- **Validações:** `saleor/checkout/problems.py` lista `InsufficientStock`, variant unavailable e shipping stale/invalid; `checkout/error_codes.py` cobre create-from-checkout.
- **Efeitos:** OrderLine preserva nome/SKU/preço/flags do momento da compra; payments podem continuar ligados ao checkout/order.
- **Eventos:** `saleor/checkout/actions.py` contém `call_checkout_event(s)` e atualizações ligadas a transações.
- **Transação/idempotência:** a confirmação de pagamento é baseada em TransactionEvents; `TransactionEvent` tem constraint de idempotência por transaction + key (`payment/models.py:260-269`).

## Order lifecycle

**START**: Order `DRAFT`, `UNCONFIRMED` ou `UNFULFILLED`.  
↓ confirmação/colocação do pedido  
↓ pagamento pode ficar `NONE`, `PARTIAL` ou `FULL` em autorização/cobrança  
↓ fulfillment total/parcial atualiza `UNFULFILLED` → `PARTIALLY_FULFILLED` → `FULFILLED`  
↓ retornos/refunds atualizam `PARTIALLY_RETURNED`/`RETURNED`, ou cancelamento/expiração  
**END**: `FULFILLED`, `RETURNED`, `CANCELED` ou `EXPIRED`.

- **Evidência:** `saleor/order/__init__.py:9-30`, `order/actions.py:287-547`, `order/models.py:117-130`.
- **Efeitos:** `order/actions.py` possui handlers para order created/confirmed/paid/canceled/refunded/returned/fulfilled e emissão de eventos.
- **Erros:** regras são expostas por error codes e mutations; o reconhecimento não consolidou todas as condições de cada mutation.
- **Rollback:** não foi encontrado um Saga/rollback central; cancelamento, refund e return são operações posteriores persistidas.

## Payment lifecycle

**START**: Payment/Transaction sem cobrança completa.  
↓ gateway/webhook recebe `AUTHORIZATION_REQUEST` ou `CHARGE_REQUEST`  
↓ evento de sucesso → autorização/cobrança parcial ou full  
↓ falha → `AUTHORIZATION_FAILURE`/`CHARGE_FAILURE`  
↓ refund request → `REFUND_SUCCESS`, `REFUND_FAILURE` ou `REFUND_REVERSE`  
**END**: charged/refunded/failed/canceled conforme eventos acumulados.

- **Estados:** Checkout/Order calculam status por soma de TransactionItems; charge pode ser NONE/PARTIAL/FULL/OVERCHARGED e authorization NONE/PARTIAL/FULL (`checkout/__init__.py:16-69`).
- **Eventos:** `saleor/payment/__init__.py:170-213` enumera authorization, charge, refund e cancel events.
- **Efeitos:** `saleor/order/actions.py` reage a payment authorized/captured/refunded/voided e pode emitir webhooks.
- **Idempotência:** transaction event unique constraint; testes em `saleor/payment/tests/test_utils` cobrem eventos repetidos e eventos parciais.

## Fulfillment / shipment

**START**: Order lines ainda não fulfilled.  
↓ `create_fulfillments`/`fulfill_order_lines` em `saleor/order/actions.py`  
↓ cria Fulfillment e FulfillmentLine com quantity/stock  
↓ tracking update e/ou aprovação  
↓ status `FULFILLED`; cancelamento pode reduzir quantidades/restock/refund  
**END**: fulfillment fulfilled, returned, refunded, replaced, canceled ou aguardando aprovação.

- **Evidência:** `order/actions.py:1076-1223`, `order/models.py:751-865`, `order/__init__.py:57-70`.
- **Condições:** quantidade da linha e estoque são validados; warehouse stock é ligado por FulfillmentLine.
- **Transação:** não foi identificada uma máquina de estados central; o fluxo é coordenado por actions/mutations e tasks.

## Return / refund / replacement

**START**: Order/Fulfillment com linhas e valores elegíveis.  
↓ `create_return_fulfillment` ou `create_refund_fulfillment`  
↓ move linhas/quantidades para fulfillment de return/refund ou replacement  
↓ `_process_refund` calcula valor e chama payment transaction  
**END**: linhas retornadas/replaced/refunded; evento de order é emitido.

- **Evidência:** `saleor/order/actions.py:1525-1625`, `1695-1909`, `2014-2048`.
- **Observação:** não há classe genérica Return/Exchange no modelo; são operações sobre fulfillment/order e eventos.

## Inventory / stock reservation / purchasing

- **Inventory/stock:** Warehouse/Stock e regras de checkout/fulfillment são os pontos observados; não foi confirmado um workflow global de “reservation” nomeado.
- **Stock allocation:** FulfillmentLine referencia Stock e as ações atualizam quantidades; os detalhes de locking devem ser investigados em `warehouse/actions` e mutations específicas.
- **Purchasing:** não foi identificado workflow de Purchase/Supplier no Saleor.
- **Product lifecycle:** mutations de product e publishable models controlam publicação; não foi identificado um workflow único central.

## FACTS / INFERENCE

**FACT:** Saleor acumula eventos de pagamento idempotentes e coordena order/fulfillment/refund por actions, tasks e webhooks.  
**Evidence:** arquivos citados e testes de transaction event.

**INFERENCE:** o estado operacional de um pedido é uma projeção de vários eixos independentes (order, authorization, charge, fulfillment), não uma única máquina de estados.  
**Evidence:** `OrderStatus`, `OrderAuthorizeStatus`, `OrderChargeStatus` e `FulfillmentStatus` separados.
