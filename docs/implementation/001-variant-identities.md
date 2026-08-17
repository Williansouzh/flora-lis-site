# 001 — Identidade estável de variantes

**Natureza:** RECOMMENDATION · **Decisões:** D-003, D-012

## Objetivo e problema

Criar ID e SKU próprios para cada `SellableVariant`. Hoje a variant é subdocumento identificado por `label`, com estoque compartilhado no Product; isso impede referências e migrações seguras.

## Impacto

- **Domínio:** Catalog.
- **Entidades:** `Product`, `SellableVariant`, `OrderItem` (somente compatibilidade futura).
- **Banco:** coleção `products`; adicionar `variants[].id`, `variants[].sku`, `variants[].isActive`, `variants[].inventoryPolicy`; índice tenant + variant SKU.
- **APIs:** manter `GET/POST/PUT /products`; aceitar/retornar IDs, sem remover `variantLabel` ainda.
- **Eventos:** `catalog.variant.created|updated|disabled` via outbox.

## Migration

Adicionar migration registrada que gere IDs determinísticos por product + posição e preserve labels/preços. Detectar SKUs duplicados antes do índice; `down` remove apenas campos gerados se nenhum consumidor novo existir.

## Riscos, dependências e testes

- **Riscos:** IDs instáveis em reexecução, colisão de SKU, quebra do frontend antigo.
- **Dependências:** nenhuma.
- **Testes:** migration idempotente; isolamento tenant; unique index; DTO/controller; round-trip de produto legado; contrato frontend.

## Ordem de implementação

1. Definir schema/DTO e compatibilidade. 2. Backfill. 3. Criar índice. 4. Emitir eventos em novas escritas. 5. Atualizar consumidores para preferir ID.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/products/schemas/product.schema.ts`; `api/src/database/migrations`  
**Concept:** variant atual e migrations  
**Evidence:** variant contém label/price sem identidade própria; migrations são numeradas e registradas.
