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

## Resultado da implementação

**FACT:** novos pedidos online e de PDV possuem snapshots versionados e compatíveis com pedidos antigos.

**Project:** Floralist

**Path:** `api/src/modules/orders/schemas/order.schema.ts`; `api/src/modules/orders/checkout.service.ts`; `api/src/modules/orders/pos-sale.service.ts`

**Concept:** Order snapshot v1

**Evidence:** ambos os caminhos gravam `snapshotVersion=order-snapshot/v1`, `variantId`, SKU, preço de lista/efetivo e composição publicada. Os campos novos são opcionais ou nullable na leitura, e o schema usa `legacy` como default para documentos sem versão.

Decisões de implementação:

- `variantLabel` permanece para apresentação e compatibilidade; `variantId` é a referência estável;
- SKU usa primeiro a variant e depois o SKU do Product;
- `pricingSnapshot` do item congela preço de lista, preço efetivo e `order-item-price/v1` sem trocar o cálculo atual do checkout;
- `compositionSnapshot` copia ID do template, ID/número da versão e linhas publicadas;
- variant com política `composition` sem versão publicada falha fechada antes da criação do pedido;
- snapshots de composição maiores que 64 KiB são rejeitados;
- `promiseSnapshotVersion` permanece null até DeliveryPromise, sem inventar promessa retroativa;
- os totais, descontos, frete, cashback e custos já existentes no Order continuam sendo o breakdown compatível da venda.

**FACT:** o backfill não infere identidade ambígua.

**Project:** Floralist

**Path:** `api/src/database/migrations/0012-order-snapshots.ts`; `api/src/database/migrations/registry.ts`

**Concept:** expansão conservadora de pedidos legados

**Evidence:** a migration marca documentos anteriores como `legacy` e preenche variant/SKU somente quando `tenantId + productId + variantLabel` encontra exatamente uma variant. Label ausente, ambíguo, Product ausente e referência cross-tenant permanecem sem identidade inventada; a execução é idempotente.

**FACT:** `order.placed` fornece um contrato externo versionado sem remover `order.created`.

**Project:** Floralist

**Path:** `api/src/modules/orders/order-snapshot.service.ts`; `api/src/modules/outbox`; `api/src/modules/integrations`

**Concept:** evento de pedido versionado

**Evidence:** checkout e PDV publicam `order.placed` na mesma transação do Order. O payload contém somente order/variant/SKU e versões de pricing/composição, sem nome, email, telefone, endereço ou mensagem. `order.created` continua responsável pelos efeitos legados de estoque, financeiro e notificação.

### Limites preservados

- não foi alterado o cálculo comercial existente nem criado PriceQuote persistente;
- não houve backfill de preço, composição, SKU ou promessa quando não comprováveis;
- não foi introduzida dependência de estoque/reserva ou DeliveryPromise;
- pedidos legados continuam legíveis e exportáveis com os campos anteriores;
- a remoção de `variantLabel` e de `order.created` fica fora deste incremento.

### Verificação

- checkout e PDV escrevem snapshots equivalentes;
- receita publicada é copiada e não muda com alteração posterior do objeto fonte;
- limite de tamanho da composição;
- backfill por tenant, ambiguidade e idempotência;
- payload `order.placed/v1` sem PII e sem efeitos duplicados do worker;
- compatibilidade dos testes existentes de leitura, CSV, checkout e PDV.
