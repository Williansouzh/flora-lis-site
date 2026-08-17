# 028 — Cutover e desativação de Product.stock

**Natureza:** RECOMMENDATION · **Decisões:** D-011, D-012

## Objetivo e problema

Tornar StockBalance/ledger/lotes a fonte operacional e remover a dualidade permanente, com rollback seguro.

## Impacto

- **Domínio:** Catalog, Inventory, Sales.
- **Entidades:** `Product` (campo legado), `StockBalance`, `StockLot`, `StockMovement`.
- **Banco:** parar writes em Product.stock; manter projection de compatibilidade temporária; depois remover campo/índices em migration separada.
- **APIs:** products retornam `availability` via query service; endpoints `/stock` operam InventoryItem; versionar contratos incompatíveis.
- **Eventos:** `inventory.source-of-truth.switched`, alertas de divergence/cutover rollback.

## Migration

Pré-condições mensuráveis: reconciliação sem divergências por janela definida, todos os products vinculados, consumidores inventariados. Rollout por tenant com kill switch; remoção física somente após estabilização.

## Riscos, dependências e testes

- **Riscos:** oversell, consumidor oculto do campo, rollback impossível.
- **Dependências:** 001, 002, 010-013, 011 obrigatoriamente verde; 017 migrado.
- **Testes:** shadow reads; canary; carga/concorrência; rollback; API compatibility; invariantes; relatório zero-divergence.

## Ordem de implementação

1. inventariar reads/writes. 2. shadow compare. 3. bloquear writes legados. 4. canário tenant. 5. rollout. 6. deprecar resposta. 7. remover campo em release posterior.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/products/schemas/product.schema.ts`; `api/src/modules/stock`  
**Concept:** fonte de verdade atual  
**Evidence:** Product.stock é declarado saldo atômico e lotes são best-effort; o cutover encerra essa arquitetura sem big bang.
