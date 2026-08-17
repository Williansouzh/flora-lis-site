# 006 — Snapshots completos de pedido

**Natureza:** RECOMMENDATION · **Decisões:** D-005

## Objetivo e problema

Congelar variantId/SKU, breakdown de preço, versão da composição e promessa usada, preservando leitura de pedidos antigos.

## Impacto

- **Domínio:** Sales.
- **Entidades:** `OrderItem`, `Order`.
- **Banco:** coleção `orders`; novos campos opcionais `variantId`, `sku`, `pricingSnapshot`, `compositionSnapshot`, `promiseSnapshotVersion`.
- **APIs:** `POST /orders`, `POST /orders/pos`, `GET /orders/:id`; resposta continua compatível.
- **Eventos:** `order.placed` passa a carregar IDs e versões, sem conteúdo sensível.

## Migration

Backfill somente de variant quando correspondência product+label for inequívoca; marcar `snapshotVersion=legacy` nos demais, sem inventar dados.

## Riscos, dependências e testes

- **Riscos:** documentos maiores, correspondência ambígua, evento incompatível.
- **Dependências:** 001; 003 e 005 são opcionais para campos correspondentes.
- **Testes:** pedido legado; snapshot não muda com Product; payload/event schema; size guard; CSV/export.

## Ordem de implementação

1. campos opcionais. 2. escrever snapshots novos. 3. ler ambos formatos. 4. backfill seguro. 5. versionar evento.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/schemas/order.schema.ts`  
**Concept:** snapshot atual  
**Evidence:** OrderItem já congela nome, variantLabel, preço e custo; faltam identidade e versões propostas.
