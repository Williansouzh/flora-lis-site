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

## Resultado da implementação

**FACT:** o contexto Inventory agora possui cadastro próprio, separado do catálogo editorial.

**Project:** Floralist

**Path:** `api/src/modules/inventory`; `api/src/app.module.ts`

**Concept:** InventoryItem e vínculo com unidade vendável

**Evidence:** foram criados schemas tenant-scoped para `InventoryItem` e `VariantInventoryLink`, repository e service próprios, endpoints administrativos paginados e vínculo idempotente por `variantId`.

Decisões de implementação:

- `InventoryItem.type` é um contrato fechado em `material|finished_good`; classificações florais mais detalhadas não foram antecipadas.
- unidade é obrigatoriamente `stem|unit|bundle|meter`.
- `defaultShelfLifeDays` exige `lotTracked=true`.
- código é normalizado para uppercase e possui índice único por tenant.
- um item com vínculo ativo não pode ser desativado nem deixar de ser `finished_good`; a variant deve ser revinculada primeiro.
- vínculo repetido para o mesmo item é idempotente e não publica evento duplicado.
- Product/Variant ativo ou inativo é estado editorial e não altera implicitamente o estado do InventoryItem ou do vínculo.
- eventos de item e vínculo são persistidos na outbox na mesma transação da escrita e entregues pelo worker sem executar efeitos de Order/Stock.

**FACT:** o backfill mantém a política de estoque compartilhado introduzida na tarefa 001.

**Project:** Floralist

**Path:** `api/src/database/migrations/0009-inventory-items.ts`; `api/src/modules/products/schemas/product.schema.ts`

**Concept:** compatibilidade com estoque legado

**Evidence:** a migration cria um `finished_good` por Product e vincula todas as suas variants ao mesmo item. O source key `legacy-product:<productId>` torna o backfill reexecutável. Nenhum valor de `Product.stock`, lote ou movimento é alterado.

**FACT:** a migration é forward-only conforme o mecanismo vigente.

**Project:** Floralist

**Path:** `api/src/database/migrations/types.ts`; `api/src/database/migrations/0009-inventory-items.ts`; `api/src/database/migrations/registry.ts`

**Concept:** rollback e ordem

**Evidence:** `0009-inventory-items` é registrada depois de `0008`, valida a presença de identidade nas variants e usa somente `up`; correções posteriores devem usar nova migration ou restauração de backup.

### Limites preservados

- `Product.stock` continua sendo a leitura e escrita operacional.
- `StockLot` e `StockMovement` continuam referenciando Product.
- checkout, PDV e disponibilidade não consultam InventoryItem nesta etapa.
- não foram implementados StockBalance, reserva, alocação, composição ou FEFO atômico.

### Verificação

- validação de unidade, tipo, código, lote e shelf-life;
- unicidade de código por tenant e isolamento real de queries;
- bloqueio de desativação com vínculos ativos;
- vínculo idempotente somente para `finished_good` ativo;
- backfill idempotente, inclusive Product sem variants;
- múltiplas variants compartilham o item legado sem multiplicar saldo;
- contratos controller/DTO, outbox, OpenAPI e tipos gerados.
