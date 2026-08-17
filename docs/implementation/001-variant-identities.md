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

## Resultado da implementação

**FACT:** a tarefa foi implementada mantendo estoque e itens de pedido no modelo anterior.

**Project:** Floralist

**Path:** `api/src/modules/products`; `types/product.ts`; `components/admin/product-form.tsx`

**Concept:** identidade e compatibilidade da unidade vendável

**Evidence:** cada variant agora possui `id`, `isActive` e `inventoryPolicy`; `sku` é opcional. Novas variants recebem ID opaco, enquanto updates legados sem ID preservam a identidade por correspondência do label. O frontend mantém `variantLabel` no carrinho/checkout e preserva o ID no formulário.

Decisões de implementação:

- IDs novos usam o formato opaco `var_<24 hex>`. A migration gera o mesmo formato deterministicamente a partir de product + posição.
- SKU é normalizado com trim + uppercase e é único por tenant. SKU vazio permanece ausente, não uma string vazia indexada.
- A única política aceita nesta etapa é `shared_product`; não foi criado estoque independente por variant antes das tarefas de Inventory.
- Remover uma variant do array, desativá-la ou excluir seu produto publica `catalog.variant.disabled`.
- Escrita de Product e eventos de variant usa a transação e transactional outbox já existentes.
- Storefront e PDV ignoram variants desativadas, mas continuam usando label/preço no contrato de compra atual.
- Os eventos de catálogo podem ser selecionados no webhook existente e não executam efeitos colaterais de Order/Stock no worker.

**FACT:** a migration segue a política forward-only já adotada pelo projeto.

**Project:** Floralist

**Path:** `api/src/database/migrations/types.ts`; `api/src/database/migrations/0008-variant-identities.ts`; `api/src/database/migrations/registry.ts`

**Concept:** backfill e rollback

**Evidence:** `0008-variant-identities` preserva label/preço, preenche os novos campos, detecta IDs/SKUs duplicados antes dos índices e é registrada após `0007`. A interface `Migration` possui somente `up` e determina correção por nova migration ou restauração de backup, portanto não foi adicionado `down` isolado.

### Verificação

- migration determinística e idempotente em MongoDB real em memória;
- isolamento de SKU entre tenants e rejeição de duplicidade dentro do tenant;
- índices únicos com variants sem SKU e produtos sem variants;
- contratos DTO/controller de POST e PUT;
- regras do service e atomicidade Product + outbox;
- roteamento do worker sem carregar Order para eventos de catálogo;
- round-trip e validação de SKU no contrato frontend;
- OpenAPI e tipos gerados sincronizados.
