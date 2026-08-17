# 003 — Receitas florais versionadas

**Natureza:** RECOMMENDATION · **Decisões:** D-004

## Objetivo e problema

Modelar como uma variant composta é produzida, sem embutir receita mutável no Product.

## Impacto

- **Domínio:** Floral Design.
- **Entidades:** `CompositionTemplate`, `CompositionVersion`, `RecipeLine`.
- **Banco:** novas coleções `compositiontemplates` e `compositionversions`; versões imutáveis após publicação; linha referencia InventoryItem, quantidade, unidade, perda esperada e grupo flexível.
- **APIs:** admin `POST/GET/PATCH /compositions`; `POST /compositions/:id/publish`; leitura de versão publicada por variant.
- **Eventos:** `composition.created`, `composition.version.published`, `composition.archived`.

## Migration

Sem backfill obrigatório: variants existentes ficam `productionPolicy=finished_good`. Composição é opt-in.

## Riscos, dependências e testes

- **Riscos:** edição retroativa, conversão de unidade, receita circular.
- **Dependências:** 001, 002.
- **Testes:** imutabilidade publicada; versionamento concorrente; referências tenant-scoped; quantidade positiva; proibição de ciclos; API permissions.

## Ordem de implementação

1. Modelo de versão. 2. validações. 3. CRUD draft. 4. publish atômico + outbox. 5. query por variant.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `docs/floralist/domain-model.md`; `api/src/modules/products/schemas/product.schema.ts`  
**Concept:** lacuna de composição  
**Evidence:** decisões distinguem Product/Variant/Composition; schema atual não possui receita.
