# 010 — Projection de saldo de estoque

**Natureza:** RECOMMENDATION · **Decisões:** D-011, D-012

## Objetivo e problema

Criar `StockBalance` por InventoryItem/location como projection reconciliável de movimentos, sem cortar `Product.stock` ainda.

## Impacto

- **Domínio:** Inventory.
- **Entidades:** `StockBalance`, `StockMovement`, `StockLocation` default por tenant.
- **Banco:** nova coleção com onHand/reserved/available/version; unique tenant+item+location; movimentos passam a referenciar InventoryItem.
- **APIs:** leitura admin `/inventory-items/:id/balance`; endpoints existentes continuam.
- **Eventos:** `inventory.balance.changed`, originado na mesma transação do movimento.

## Migration

Criar location default e saldos iniciais reconciliados de `Product.stock`, com movement `opening_balance` e sourceKey determinística.

## Riscos, dependências e testes

- **Riscos:** dupla contagem, saldo negativo, backfill reexecutado.
- **Dependências:** 002.
- **Testes:** CAS/version; unique; rebuild por ledger; migration idempotente; tenant/location; concorrência.

## Ordem de implementação

1. location/balance. 2. opening movements. 3. dual-write. 4. rebuild command. 5. leitura de diagnóstico.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock/schemas/stock-movement.schema.ts`; `products/schemas/product.schema.ts`  
**Concept:** ledger e saldo atuais  
**Evidence:** movement é append-only, mas resultingStock e disponibilidade dependem de Product.stock.

## Resultado da implementação

**FACT:** o Floralist tem saldo por item e local, reconstruível a partir dos movimentos.

**Project:** Floralist

**Path:** `api/src/modules/stock/schemas/stock-balance.schema.ts`; `api/src/modules/stock/schemas/stock-location.schema.ts`; `api/src/modules/stock/stock-balances.repository.ts`; `api/src/database/migrations/0016-stock-balance-projection.ts`

**Concept:** StockBalance como projection

**Evidence:** `StockBalance` guarda `onHand`, `reserved`, `available` e `version`, com único `tenantId + inventoryItemId + locationId`. `StockLocation` tem um único padrão por loja (índice parcial único em `isDefault`). A migration cria local, saldo e o movimento `opening_balance` correspondente, com chave determinística — nenhuma linha de saldo existe sem movimento que a explique.

Decisões de implementação:

- a `version` é o compare-and-swap do saldo: dois deltas concorrentes não se sobrescrevem, e a escrita perdida vira divergência contável em vez de saldo errado silencioso;
- saída maior que o saldo é recusada pelo próprio filtro (`onHand >= -delta`): a projection nunca fica negativa;
- `available` é materializado (`onHand - reserved`) para consulta e ordenação; `reserved` só passa a se mover no incremento 012;
- `Product.stock` continua sendo a verdade da disponibilidade — nenhuma decisão de venda passou a depender do saldo projetado (o corte é o 028);
- saldo zero não gera movimento de abertura: ledger vazio já soma zero.

**FACT:** todo movimento de estoque referencia item e local, e espelha o delta no saldo.

**Project:** Floralist

**Path:** `api/src/modules/stock/stock.service.ts`; `api/src/modules/stock/stock-balance.service.ts`; `api/src/modules/stock/schemas/stock-movement.schema.ts`

**Concept:** dual-write do ledger

**Evidence:** entrada, ajuste, perda, venda e estorno resolvem item/local ANTES de gravar o movimento — sem essa referência o ledger não reconstrói saldo nenhum — e aplicam o mesmo delta na projection, na mesma sessão quando existe transação. A escrita é best-effort por decisão explícita: uma projection indisponível não pode recusar uma venda que `Product.stock` já aceitou. Falha e recusa são contadas em `criticalFlows.stockBalance`.

- produto criado depois do backfill materializa seu `InventoryItem` na primeira movimentação, com a mesma convenção (`legacy-product:{id}`) usada pela migration;
- o saldo de abertura desse produto é reconstruído do próprio movimento (`resultingStock - delta` é o estoque anterior) e gravado como movimento `opening_balance`, com a mesma chave determinística — sem isso, toda primeira venda de produto novo nasceria divergente;
- movimento sem alvo resolvido continua sendo gravado, apenas sem referência: o histórico não some porque a projection falhou.

**FACT:** o saldo é diagnosticável e descartável.

**Project:** Floralist

**Path:** `api/src/modules/stock/stock-balance.controller.ts`; `api/src/modules/stock/stock.repository.ts`

**Concept:** leitura de diagnóstico e rebuild

**Evidence:** `GET /inventory-items/:id/balance` devolve o saldo projetado, o saldo que a soma dos movimentos sustenta (`ledgerOnHand`) e a diferença entre eles. `rebuildFromLedger` reescreve o saldo a partir do ledger preservando o reservado, e recusa reconstruir quando o próprio ledger soma negativo. Nenhum fato vive só na projection.

**FACT:** o evento de saldo não repete efeitos de pedido.

**Project:** Floralist

**Path:** `api/src/modules/outbox`; `api/src/modules/integrations/integration-events.ts`

**Concept:** `inventory.balance.changed`

**Evidence:** o evento é enfileirado na mesma transação do movimento, deduplicado pelo id do movimento, e entregue apenas às integrações — o worker o trata como evento de domínio não-Order. O payload tem item, local, produto, movimento, delta e saldo; não tem cliente, pedido nem preço.

### Limites preservados

- `Product.stock` não foi alterado por nenhuma parte deste incremento;
- reservas continuam zeradas: quem passa a movimentá-las é o incremento 012;
- FEFO segue best-effort sobre `StockLot` como antes (incremento 013);
- não há transferência entre locais, nem segundo local criado automaticamente;
- a reconciliação recorrente e a correção automática de divergência são o incremento 011 — aqui a divergência é apenas medida e legível.

### Verificação

- repositórios em MongoDB real: unicidade por loja/item/local, CAS por versão, recusa de saldo negativo, dois deltas concorrentes serializados, rebuild preservando `reserved`, único local padrão por loja;
- serviço: materialização do item, semeadura do saldo de abertura (inclusive corrida perdida), retry de CAS, divergência e falha de infraestrutura contidas;
- `StockService`: todos os cinco caminhos espelham o delta, e projection indisponível não derruba venda nem estorno;
- migration reexecutada: local único, saldo com movimento de abertura, saldo zero sem movimento, item complementado sem tocar `Product.stock`;
- e2e com replica set: entrada e perda alimentam o saldo, `ledgerOnHand` bate com a projection, divergência zero e leitura autenticada;
- base real do container: 93 saldos, 6 locais, zero negativos, zero divergência entre saldo e ledger.

### Rollout e rollback

- executar `0016-stock-balance-projection` antes de subir a aplicação nova;
- a projection é aditiva: nenhuma leitura de negócio depende dela, então desligar é reverter a aplicação;
- rollback não perde fato: os movimentos (inclusive os de abertura) continuam no ledger e reconstroem o saldo a qualquer momento;
- acompanhar `criticalFlows.stockBalance` antes de qualquer leitura preferencial por tenant.
