# 017 — Workflow transacional de checkout

**Natureza:** RECOMMENDATION · **Decisões:** D-008, D-013

## Objetivo e problema

Formalizar `quote → validate → reserve → order/payment/outbox → initialize payment`, com compensação observável.

## Impacto

- **Domínio:** Sales, Pricing, Inventory, Payments, Fulfillment.
- **Entidades:** `CheckoutAttempt`, `AvailabilityQuote`, `StockReservation`, `Order`, `PaymentIntent`.
- **Banco:** attempt/idempotency; transação Mongo para reserva/order/intent/outbox; integração remota depois do commit.
- **APIs:** `POST /orders` mantém rota, exige quote/promise IDs na versão nova; idempotency header obrigatório gradualmente.
- **Eventos:** `checkout.started|completed|failed`, `order.placed`; detalhes de step sanitizados.

## Migration

Nenhuma destrutiva; feature flag seleciona workflow novo por tenant e preserva checkout legado para rollback.

## Riscos, dependências e testes

- **Riscos:** compensação incompleta, pagamento iniciado após expiração, duplicate order.
- **Dependências:** 005, 006, 008, 012, 015, 016.
- **Testes:** matriz de falha por step; retry; transação abortada; provider timeout; reserva liberada; eventos uma vez; e2e legado/novo.

## Ordem de implementação

1. definir step contracts. 2. persistir attempt. 3. transação local. 4. post-commit payment. 5. compensações. 6. rollout canário.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/checkout.service.ts`; `payment-initialization.service.ts`; `api/src/modules/outbox`  
**Concept:** checkout atual  
**Evidence:** checkout, inicialização e outbox já existem, mas não sob contrato único de workflow/compensação.
