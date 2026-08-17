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
