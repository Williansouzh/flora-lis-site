# 002 — Cadastro de itens de inventário

**Natureza:** RECOMMENDATION · **Decisões:** D-004, D-011

## Objetivo e problema

Criar `InventoryItem` para flores, folhagens, vasos, embalagens, fitas, cartões e itens prontos. Product não deve representar simultaneamente oferta editorial e insumo.

## Impacto

- **Domínio:** Inventory e Catalog.
- **Entidades:** `InventoryItem`, `SellableVariantInventoryLink`.
- **Banco:** novas coleções `inventoryitems` e `variantinventorylinks`, tenant-scoped; unidade (`stem|unit|bundle|meter`), controle de lote e shelf-life padrão.
- **APIs:** novos endpoints admin `GET/POST/PATCH /inventory-items`; endpoint de vínculo por variant.
- **Eventos:** `inventory.item.created|updated|disabled`, `catalog.variant.inventory-linked`.

## Migration

Criar um InventoryItem do tipo `finished_good` para cada Product/variant que hoje controla estoque; backfill reexecutável por chave de origem.

## Riscos, dependências e testes

- **Riscos:** unidade ambígua, duplicação de item, vínculo incompleto.
- **Dependências:** 001.
- **Testes:** validação de unidade; unicidade por tenant/código; backfill idempotente; tenant leakage; disable com vínculos ativos.

## Ordem de implementação

1. Schema/repository. 2. APIs admin. 3. Links. 4. Backfill. 5. leitura compatível, sem mudar saldo ainda.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/products`; `api/src/modules/stock`  
**Concept:** catálogo e estoque acoplados  
**Evidence:** lotes/movimentos referenciam Product; não existe entidade de insumo separada.
