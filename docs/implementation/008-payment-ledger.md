# 008 — PaymentIntent, Transaction e Refund

**Natureza:** RECOMMENDATION · **Decisões:** D-009

## Objetivo e problema

Retirar fatos financeiros progressivamente do documento Order sem perder compatibilidade com flags existentes.

## Impacto

- **Domínio:** Payments.
- **Entidades:** `PaymentIntent`, `PaymentTransaction`, `Refund`.
- **Banco:** novas coleções tenant-scoped; unique provider/event/idempotency keys; Order mantém projection legada.
- **APIs:** endpoints admin/read em `/payments/intents/:id`; checkout retorna intent; webhook escreve transaction.
- **Eventos:** `payment.intent.created`, `payment.pending|paid|failed`, `refund.requested|completed|failed`.

## Migration

Criar intents sintéticos para pedidos com gateway/PIX; marcar `legacyImported`; não fabricar transactions sem evidência.

## Riscos, dependências e testes

- **Riscos:** dupla verdade durante dual-write, status financeiro incorreto, exposição de payload.
- **Dependências:** 007, outbox existente.
- **Testes:** idempotência; soma de transactions; refund <= paid; webhook repetido; redaction; projection em Order.

## Ordem de implementação

1. schemas/repos. 2. dual-write. 3. backfill. 4. leitura preferencial nova. 5. reconciler Order projection.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/schemas/order.schema.ts`; `api/src/modules/payments/schemas/payment-webhook-event.schema.ts`  
**Concept:** pagamento atual  
**Evidence:** status, gateway IDs e refund vivem em Order; webhook inbox já é durável/idempotente.
