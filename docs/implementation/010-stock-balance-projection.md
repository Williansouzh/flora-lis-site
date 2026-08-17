# 010 — Projection de saldo de estoque

**Natureza:** RECOMMENDATION · **Decisões:** D-011, D-012

## Objetivo e problema

Criar `StockBalance` por InventoryItem/location como projection reconciliável de movimentos, sem cortar `Product.stock` ainda.

## Impacto

- **Domínio:** Inventory.
- **Entidades:** `StockBalance`, `StockMovement`, `StockLocation` default por tenant.
- **Banco:** nova coleção com onHand/reserved/available/version; unique tenant+item+location; movimentos passam a referenciar InventoryItem.
- **APIs:** leitura admin `/inventory-items/:id/balance`; endpoints existentes continuam.
- **Eventos:** `inventory.balance.changed`, originado na mesma transação do movimento.

## Migration

Criar location default e saldos iniciais reconciliados de `Product.stock`, com movement `opening_balance` e sourceKey determinística.

## Riscos, dependências e testes

- **Riscos:** dupla contagem, saldo negativo, backfill reexecutado.
- **Dependências:** 002.
- **Testes:** CAS/version; unique; rebuild por ledger; migration idempotente; tenant/location; concorrência.

## Ordem de implementação

1. location/balance. 2. opening movements. 3. dual-write. 4. rebuild command. 5. leitura de diagnóstico.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock/schemas/stock-movement.schema.ts`; `products/schemas/product.schema.ts`  
**Concept:** ledger e saldo atuais  
**Evidence:** movement é append-only, mas resultingStock e disponibilidade dependem de Product.stock.
