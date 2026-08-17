# 012 — Reservas de estoque com expiração

**Natureza:** RECOMMENDATION · **Decisões:** D-011, D-013

## Objetivo e problema

Separar on-hand, reserved e available e suportar holds curtos do checkout sem reservar no cart comum.

## Impacto

- **Domínio:** Inventory, Sales.
- **Entidades:** `StockReservation`, `StockBalance`.
- **Banco:** nova coleção com ownerType/ownerId, item, location, qty, state, expiresAt, idempotencyKey; índice de expiração e unicidade.
- **APIs:** inicialmente internos; admin read/release para suporte.
- **Eventos:** `inventory.reservation.created|released|expired|committed`.

## Migration

Nenhum backfill; pedidos ativos antigos não ganham reserva retroativa.

## Riscos, dependências e testes

- **Riscos:** oversell em corrida, expiração durante pagamento, leak de reserva.
- **Dependências:** 010, 007.
- **Testes:** concorrência real; CAS; replay; expiry job com lease; commit/release; available nunca negativo.

## Ordem de implementação

1. modelo. 2. reserve CAS. 3. release/commit. 4. expiry worker. 5. admin diagnostics.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock`; `api/src/modules/orders/checkout.service.ts`  
**Concept:** ausência de reserva  
**Evidence:** saldo é debitado na venda; não há entidade StockReservation observada.
