# 004 — Category e Collection separadas

**Natureza:** RECOMMENDATION · **Decisões:** D-019

## Objetivo e problema

Substituir categoria enum rígida como única organização: Category será taxonomia; Collection será curadoria sazonal/campanha com vigência e ordenação.

## Impacto

- **Domínio:** Catalog.
- **Entidades:** `Category`, `Collection`, `CollectionProduct`.
- **Banco:** novas coleções tenant-scoped; Product recebe `categoryIds`; membership preserva posição.
- **APIs:** CRUD admin; storefront pode filtrar `GET /products?category=&collection=`; preservar filtro enum durante transição.
- **Eventos:** `catalog.category.*`, `catalog.collection.*`, `catalog.collection.membership-changed`.

## Migration

Criar categorias a partir de `PRODUCT_CATEGORIES` por tenant e vincular produtos. Não remover `category` no mesmo incremento.

## Riscos, dependências e testes

- **Riscos:** slugs duplicados, coleção expirada exibida, regressão SEO.
- **Dependências:** nenhuma; pode rodar paralela a 001.
- **Testes:** migration; ordenação; janelas; isolamento; compatibilidade de filtros/URLs.

## Ordem de implementação

1. entidades. 2. backfill. 3. APIs. 4. dual-read. 5. storefront. Remoção do enum fica fora deste incremento.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/products/schemas/product.schema.ts`  
**Concept:** categoria atual  
**Evidence:** Product usa enum fixo; não há Collection persistida no schema observado.

## Resultado da implementação

**FACT:** Catalog agora possui taxonomia e curadoria persistidas separadamente.

**Project:** Floralist

**Path:** `api/src/modules/catalog`; `api/src/app.module.ts`

**Concept:** Category, Collection e CollectionProduct

**Evidence:** foram criados schemas tenant-scoped, repositories e APIs públicas/administrativas para categorias e coleções. A membership usa documento próprio com `position`, permitindo reordenação sem alterar Product.

Decisões de implementação:

- Category possui nome, slug único por tenant, descrição e estado ativo;
- Collection possui nome, slug, descrição, estado ativo e janela opcional `startsAt|endsAt`;
- visibilidade é derivada na leitura, sem cron: coleção inativa, futura ou encerrada não aparece no storefront;
- membership é substituída como lista ordenada e rejeita IDs repetidos, inexistentes ou de outro tenant;
- Category em uso não pode ser removida; deve ser desvinculada ou desativada;
- remover Product limpa memberships e publica mudança de coleção na mesma transação;
- Campaign continua responsável por landing, hero e anúncio. Collection é curadoria reutilizável do catálogo e não duplicou esses campos.

**FACT:** Product opera em dual-read durante a transição.

**Project:** Floralist

**Path:** `api/src/modules/products`; `app/(site)/produtos/page.tsx`; `lib/repositories/product.repository.api.ts`

**Concept:** compatibilidade de categoria e filtro por coleção

**Evidence:** Product recebeu `categoryIds`, mas o enum `category` permanece obrigatório. `GET /products?category=` resolve slug dinâmico e também consulta o enum legado; `GET /products?collection=` resolve somente coleção visível e preserva a ordem de `CollectionProduct` na paginação.

**FACT:** o backfill é incremental e reexecutável.

**Project:** Floralist

**Path:** `api/src/database/migrations/0011-category-collections.ts`; `api/src/database/migrations/registry.ts`

**Concept:** expansão da taxonomia

**Evidence:** a migration cria uma Category por valor legado e tenant usando `sourceKey=legacy-category:<slug>`, adiciona seu ID a `Product.categoryIds` com `$addToSet`, cria índices e não remove nem modifica `Product.category`. Nenhuma Collection é inventada pelo backfill.

**FACT:** mudanças de taxonomia e curadoria usam transactional outbox.

**Project:** Floralist

**Path:** `api/src/modules/catalog/catalog.service.ts`; `api/src/modules/outbox`; `api/src/modules/integrations`

**Concept:** eventos de catálogo

**Evidence:** criação, atualização, desativação e remoção de Category/Collection, além de mudança de membership, geram eventos `catalog.*` na mesma sessão das escritas e são entregues sem entrar no fluxo de Order.

### Limites preservados

- `Product.category` e URLs legadas não foram removidos;
- Campaign e seus `productIds` não foram migrados automaticamente;
- não foi criada hierarquia de categorias, regras automáticas de coleção ou promoção;
- janelas de Collection controlam visibilidade, não disponibilidade material ou promessa de entrega;
- não foi implementada uma nova tela administrativa; os contratos CRUD estão disponíveis para integração posterior.

### Verificação

- backfill por tenant, idempotência e preservação do enum legado;
- unicidade de slugs por tenant;
- isolamento e ordenação real de memberships;
- visibilidade nas bordas da janela sem cron;
- filtros legado/dinâmico e coleção desconhecida sem fallback para catálogo inteiro;
- paginação na ordem curada;
- bloqueio de categoria em uso e referências cross-tenant;
- permissões administrativas e eventos de outbox.
