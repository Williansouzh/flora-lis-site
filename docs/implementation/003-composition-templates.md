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

## Resultado da implementação

**FACT:** o contexto Floral Design agora possui templates e snapshots de receita separados de Product e InventoryItem.

**Project:** Floralist

**Path:** `api/src/modules/compositions`; `api/src/app.module.ts`

**Concept:** CompositionTemplate, CompositionVersion e RecipeLine

**Evidence:** foram adicionados schemas tenant-scoped, repository, service e endpoints administrativos para criar/listar/editar/arquivar templates, publicar drafts e consultar a versão publicada por `variantId`.

Decisões de implementação:

- cada variant possui no máximo um `CompositionTemplate` por tenant;
- `revision` no template funciona como compare-and-swap para edição, publicação e arquivamento concorrentes;
- publicar transforma o draft atual em snapshot imutável e abre um novo draft clonado com número sequencial;
- linhas registram item, quantidade, unidade, perda percentual esperada, obrigatoriedade e grupo flexível;
- quantidade deve ser positiva, perda fica entre 0% e 100% e a unidade precisa ser exatamente a unidade do InventoryItem;
- somente InventoryItem ativo do tipo `material` pode entrar na receita; como subcomposições não existem na 003, essa fronteira proíbe ciclos estruturalmente;
- edição e arquivamento são comandos separados; template arquivado não volta a ativo neste incremento;
- publicação revalida a variant e todos os materiais, protegendo contra referências que mudaram desde a edição do draft;
- criar/editar receita não altera estoque, disponibilidade, montagem ou custo.

**FACT:** a política de produção da variant passa a ser explícita e continua compatível com o catálogo legado.

**Project:** Floralist

**Path:** `api/src/modules/products/schemas/product.schema.ts`; `api/src/database/migrations/0010-composition-templates.ts`

**Concept:** productionPolicy opt-in

**Evidence:** variants aceitam `finished_good|composition`; a migration preenche somente valores ausentes com `finished_good`. Publicar uma composição muda a policy para `composition`, e arquivá-la restaura `finished_good` na mesma transação.

**FACT:** publicação e eventos usam a infraestrutura transacional existente.

**Project:** Floralist

**Path:** `api/src/modules/compositions/compositions.service.ts`; `api/src/modules/outbox`; `api/src/modules/integrations`

**Concept:** publicação atômica e transactional outbox

**Evidence:** mudança de versão, ponteiro do template, policy da variant e evento `composition.version.published` recebem a mesma sessão. Eventos de criação, publicação e arquivamento são entregues pelo worker sem entrar no fluxo de Order.

**FACT:** a migration é forward-only e não cria receitas automaticamente.

**Project:** Floralist

**Path:** `api/src/database/migrations/0010-composition-templates.ts`; `api/src/database/migrations/registry.ts`

**Concept:** expansão idempotente

**Evidence:** `0010-composition-templates` cria os índices de unicidade e versão, preserva policies já configuradas e não insere documentos nas coleções de composição.

### Limites preservados

- não há composição aninhada ou conversão de unidade;
- grupos flexíveis ainda não executam substituição nem representam consentimento;
- nenhuma API pública/storefront consulta receitas;
- disponibilidade material, reservas, FEFO, AssemblyJob, consumo e perdas permanecem nos incrementos posteriores;
- `Product.stock`, StockLot e StockMovement não foram alterados.

### Verificação

- snapshot publicado não pode ser editado pelo repository;
- compare-and-swap permite um único vencedor para a mesma revisão;
- referências são resolvidas dentro do tenant e rejeitam item ausente, inativo ou `finished_good`;
- DTO rejeita quantidade não positiva e unidade desconhecida;
- publicação abre a próxima versão e atualiza `productionPolicy`;
- arquivamento restaura `finished_good` e publica evento;
- migration é reexecutável, preserva policy existente e aplica índices únicos;
- controller exige os papéis administrativos atuais.
