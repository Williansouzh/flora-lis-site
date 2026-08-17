# 018 — Fulfillment separado do Order

**Natureza:** RECOMMENDATION · **Decisões:** D-006, D-016

## Objetivo e problema

Modelar retirada, entrega própria e parceiro sem usar apenas status do pedido.

## Impacto

- **Domínio:** Fulfillment.
- **Entidades:** `Fulfillment`, `FulfillmentLine`, `DeliveryTask`.
- **Banco:** novas coleções tenant-scoped; state/version, promise snapshot, tracking e attempts.
- **APIs:** admin `/fulfillments`; transições schedule/out-for-delivery/delivered/failed; Order read inclui projection.
- **Eventos:** `fulfillment.created|scheduled|dispatched|delivered|failed|cancelled`.

## Migration

Criar fulfillment legado para orders ativos com deliveryMethod; mapear status sem alterar Order.

## Riscos, dependências e testes

- **Riscos:** estados inconsistentes com Order, fulfillment duplicado, PII de endereço.
- **Dependências:** 007, 015, 006.
- **Testes:** state machine; partial lines; pickup/delivery; backfill; idempotência; redaction; tenant.

## Ordem de implementação

1. schemas. 2. lifecycle. 3. backfill. 4. dual transition/projection. 5. APIs admin.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/schemas/order.schema.ts`; `order-status.service.ts`  
**Concept:** fulfillment implícito  
**Evidence:** em_preparo/em_entrega/entregue residem no status do Order; não há Fulfillment próprio.
