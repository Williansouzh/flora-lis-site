# Roadmap de implementação das decisões do Floralist

## Escopo e natureza

Este roadmap é **RECOMMENDATION**. Não contém código nem autoriza big bang. Cada incremento possui contrato compatível, migration explícita, feature flag quando necessário e critérios de teste próprios.

Entradas usadas: `docs/floralist/DECISIONS.md`, `docs/floralist/domain-model.md`, `docs/architecture/comparison.md` e `docs/opensourcestack/00-sintese-comparativa.md`. **FACT:** `docs/comparison/` não existe no workspace.

## Estratégia de entrega

1. Expandir schemas antes de trocar leituras.
2. Fazer backfills idempotentes e medir divergências.
3. Operar dual-read/dual-write somente por janela limitada.
4. Ativar por tenant/feature flag.
5. Remover compatibilidade apenas em release posterior e reversível.

## Ondas

### Onda A — Fundamentos de domínio

| Ordem | Incremento | Dependências | Pode paralelizar |
|---:|---|---|---|
| 001 | [Identidade de variants](./001-variant-identities.md) | — | 004, 007, 025 |
| 002 | [InventoryItem](./002-inventory-items.md) | 001 | 005-009 após contratos |
| 003 | [Composições versionadas](./003-composition-templates.md) | 001, 002 | 004-009 |
| 004 | [Category e Collection](./004-category-collection-model.md) | — | 001, 007, 025 |
| 005 | [Preço e promoção](./005-price-promotion-contracts.md) | 001 | 003, 006-009 |
| 006 | [Snapshots de Order](./006-order-snapshots.md) | 001 | 007-009 |
| 007 | [Kernel de transições](./007-state-transition-kernel.md) | — | 001, 004, 025 |
| 008 | [Payment ledger](./008-payment-ledger.md) | 007 | 002-006 |
| 009 | [Confirmação PIX](./009-pix-confirmation.md) | 008 | 010 em diante |

**Saída da onda:** variants referenciáveis; composição opt-in; snapshots compatíveis; transições e pagamentos idempotentes. Nenhum saldo ou checkout foi cortado.

### Onda B — Estoque confiável

| Ordem | Incremento | Dependências |
|---:|---|---|
| 010 | [StockBalance projection](./010-stock-balance-projection.md) | 002 |
| 011 | [Reconciliação](./011-stock-reconciliation.md) | 010 |
| 012 | [Reservas](./012-stock-reservations.md) | 007, 010 |
| 013 | [FEFO atômico](./013-atomic-fefo.md) | 002, 010, 012 |

**Saída da onda:** saldo reconstruível, divergência visível, reservas concorrentes e consumo de lote transacional. `Product.stock` ainda permanece para compatibilidade.

### Onda C — Promessa e checkout

| Ordem | Incremento | Dependências |
|---:|---|---|
| 014 | [Slots e capacidade](./014-delivery-slots.md) | 007, delivery-zones atual |
| 015 | [DeliveryPromise](./015-delivery-promise.md) | 014 |
| 016 | [Disponibilidade material](./016-material-availability.md) | 003, 010, 013 |
| 017 | [Workflow de checkout](./017-checkout-workflow.md) | 005, 006, 008, 012, 015, 016 |

**Saída da onda:** checkout novo consegue cotar, reservar, criar order/payment/outbox e compensar falhas sem chamadas remotas dentro da transação.

### Onda D — Execução floral e pós-venda

| Ordem | Incremento | Dependências |
|---:|---|---|
| 018 | [Fulfillment](./018-fulfillment-model.md) | 006, 007, 015 |
| 019 | [AssemblyJob](./019-assembly-jobs.md) | 003, 006, 007, 013, 017 |
| 020 | [Consumo e perdas](./020-material-consumption-waste.md) | 013, 019 |
| 021 | [Substituição e consentimento](./021-substitution-consent.md) | 003, 006, 019, 023 |
| 022 | [Custom order quotes](./022-custom-order-quotes.md) | 003, 005, 006, 017 |

**Saída da onda:** pedido pago pode ser montado, consumir lote, registrar perda, pedir consentimento e ser entregue com lifecycles separados.

### Onda E — Canais, governança e inteligência

| Ordem | Incremento | Dependências |
|---:|---|---|
| 023 | [Notificações e webhooks](./023-reliable-notifications-webhooks.md) | outbox, 007 |
| 024 | [Contrato WhatsApp](./024-whatsapp-channel-contract.md) | 015-017, 023 |
| 025 | [Permissions](./025-capability-permissions.md) | —; aplicar progressivamente |
| 026 | [Analytics operacional](./026-operational-analytics.md) | 006, 008, 018, 020 |

**Saída da onda:** integrações confiáveis, canal conversacional sem banco paralelo, autorização granular e métricas sem PII.

### Onda F — Planejamento e cutover

| Ordem | Incremento | Dependências |
|---:|---|---|
| 027 | [Compras leves](./027-light-procurement.md) | 002, 013 |
| 028 | [Cutover de Product.stock](./028-product-stock-cutover.md) | 001, 002, 010-013, 017; reconciliação verde |

**Saída da onda:** recebimento fecha o ciclo por lote e a fonte de verdade de estoque deixa de ser duplicada.

## Caminho crítico

```text
001 → 002 → 010 → 012 → 013 → 016 → 017 → 019 → 020
                       ↘ 014 → 015 ↗        ↘ 018

010 → 011 ─────────────────────────────────→ 028
007 → 008 → 009
```

## Ordem recomendada dentro de cada incremento

Todos os agentes devem seguir: contrato/invariantes → schema/repository → migration expand → serviço/caso de uso → API/eventos → testes → feature flag → observabilidade → rollout. Nenhum agente deve executar a etapa de remoção indicada por outro incremento.

## Gates globais

### Antes de merge

- testes unitários de invariantes e repositories;
- testes de migration `up` reexecutada e, quando seguro, `down`;
- testes de integração com Mongo transaction/CAS;
- contract tests de API/evento;
- `tenantId` e permissions em todos os caminhos;
- architecture check sem ORM em controller/domain;
- logs/eventos sem PII ou segredos.

### Antes de ativar tenant

- feature flag e kill switch documentados;
- dashboards para erro, retry, lease e divergência;
- backfill concluído e contagens reconciliadas;
- procedimento de rollback sem apagar fatos financeiros/estoque;
- compatibilidade com pedidos/documentos legados.

### Antes do cutover 028

- zero divergência não explicada em janela acordada;
- nenhum write novo em `Product.stock` fora do adaptador;
- shadow reads comparados em tenants representativos;
- checkout novo usando StockBalance/reservas;
- runbook testado em staging com rollback por tenant.

## Cobertura das decisões

| Decisões | Incrementos |
|---|---|
| D-001, D-002, D-024, D-026 | 007, 023, 025 e gates globais |
| D-003, D-004, D-019, D-020 | 001-005 |
| D-005 a D-010 | 006-009, 017 |
| D-011 a D-013 | 010-013, 016-017, 028 |
| D-014, D-015 | 019-021 |
| D-016, D-017 | 014-015, 018 |
| D-018 | 022 |
| D-021, D-022 | 023-024 |
| D-023 | 027 |
| D-025 | 020, 026 |
| D-027 | limites de 027 e gates de arquitetura |

## Situação da execução

**FACT:** os 28 incrementos estão implementados e documentados no repositório.

**Project:** Floralist

**Path:** `docs/implementation/0*.md`; `api/src/database/migrations/registry.ts`

**Concept:** estado do roadmap

**Evidence:** cada um dos 28 arquivos de incremento tem a seção "Resultado da implementação", com decisões, limites preservados, verificação e rollout. O registro de migrações vai de `0001` a `0034`, todas idempotentes e sem `down`. A suíte da API tem 148 suítes e 1264 testes, o e2e sobe replica set com 167 testes, e o painel/vitrine tem 34 arquivos com 194 testes.

### O que ficou ligado

Nada que mude comportamento sem alguém pedir. Todas as capacidades novas nascem desligadas e são **por loja**:

| Chave | Onde | Estado nas lojas |
|---|---|---|
| `checkoutStrictWorkflow` | Settings | desligada |
| `assemblyQueueEnabled` | Settings | desligada |
| `inventorySourceOfTruth` | Settings | `product` (legado) |
| `allowWhatsapp` | plano (`pro`+) | canal sem configuração |
| `CHANNEL_SERVICE_TOKEN` | ambiente | vazio = rotas internas fechadas |

Concessões de permissão (`PermissionGrant`) e assinaturas de webhook também nascem vazias: o padrão de papel reproduz o acesso anterior, e sem assinatura não há entrega.

### O que depende de operação, não de código

1. **Cutover de estoque (028).** O portão é executável (`GET /inventory-source`), mas trocar uma loja para `balance` é decisão de operação: exige conferência limpa, canário e uma janela de acompanhamento. Só depois disso a remoção de `Product.stock` (passo 7) entra em release própria.
2. **Rollout do checkout estrito (017) e da fila de montagem (019).** As duas flags existem para serem ligadas loja a loja, junto do treino de quem opera.
3. **Serviço de conversa (024).** O core publica o contrato; o serviço vive em outro repositório e depende de aprovação de templates na Meta.
4. **Histórico analítico (026).** `POST /analytics/rebuild` preenche o passado derivável; métricas sem fato datado começam na ativação.

### Dívidas registradas

- **017:** quatro specs com MongoDB em memória rodavam sem `jest.setTimeout` e falhavam sob carga — corrigido.
- **028:** dois testes e2e dependiam de drenar a fila da outbox inteira e passaram a conferir contra a fonte autoritativa — corrigido.
- **Infra de teste:** o `mongodb-memory-server` desistia de subir em 10s numa máquina ocupada, produzindo falha que não dizia nada sobre o produto. O teto passou a 60s por `MONGOMS_LAUNCH_TIMEOUT` (`api/src/test-setup.ts`), aplicado às duas suítes.

### Correção de base factual

O incremento **027** partia de "Floralist só tem restock manual". Era falso: o módulo financeiro já tinha fornecedor, pedido de compra com ciclo completo e recebimento parcial. A primeira implementação criou um módulo paralelo e **foi descartada**; o incremento foi reescrito sobre o que existia, entregando o que de fato faltava — recebimento idempotente, o fato da conferência e sugestão determinística. Ler o código antes de acreditar na baseline do documento é o que evitou dois cadastros de fornecedor na mesma loja.

## Fora de escopo deliberado

GraphQL geral, plugin runtime, marketplace, contabilidade, folha, manufatura genérica, roteirizador próprio, machine learning para forecast e remoção imediata de contratos legados. Qualquer um deles exige nova decisão arquitetural; não é consequência implícita deste roadmap.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/database/migrations`; `api/src/modules`; `docs/adr/0002-architectural-boundaries.md`  
**Concept:** mecanismo de entrega atual  
**Evidence:** migrations numeradas, modules Nest, repositories, outbox, tenant context e architecture checks já fornecem a base para evolução incremental.
