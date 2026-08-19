# 011 — Reconciliação e observabilidade de estoque

**Natureza:** RECOMMENDATION · **Decisões:** D-011, D-025

## Objetivo e problema

Detectar divergência entre ledger, lotes, StockBalance e saldo legado antes do cutover.

## Impacto

- **Domínio:** Inventory, Observability.
- **Entidades:** `StockReconciliationRun`, `StockDiscrepancy`.
- **Banco:** coleções de runs/discrepancies com retenção; nenhuma correção automática inicial.
- **APIs:** admin `POST /stock/reconciliation-runs`, `GET /stock/reconciliation-runs/:id`.
- **Eventos:** `inventory.reconciliation.completed`, `inventory.discrepancy.detected`.

## Migration

Somente índices/TTL dos runs; primeiro run estabelece baseline.

## Riscos, dependências e testes

- **Riscos:** job pesado, falso positivo durante transação, correção indevida.
- **Dependências:** 010.
- **Testes:** snapshot consistente; paginação; tenant; retry; grandes volumes; divergências de lot/balance/legacy.

## Ordem de implementação

1. comparador read-only. 2. persistência. 3. job com lease. 4. dashboard/alerta. 5. comando de reparo fica fora do escopo.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock`; `api/src/common/scheduling/cron-lock.module.ts`  
**Concept:** reconciliação necessária  
**Evidence:** lotes são best-effort e já existe infraestrutura de lock para jobs.

## Resultado da implementação

**FACT:** o Floralist compara projection, ledger, saldo legado e lotes, e registra as diferenças sem corrigir nada.

**Project:** Floralist

**Path:** `api/src/modules/stock/stock-reconciliation.service.ts`; `api/src/modules/stock/schemas/stock-reconciliation-run.schema.ts`; `api/src/modules/stock/schemas/stock-discrepancy.schema.ts`

**Concept:** conferência read-only

**Evidence:** cada item é comparado contra três fontes — soma dos movimentos (`ledger`), `Product.stock` (`legacy_stock`) e os lotes do produto (`lots`) — e cada diferença vira um `StockDiscrepancy` com esperado, atual e delta. Nenhum caminho do incremento escreve saldo, lote ou `Product.stock`: corrigir automaticamente seria decidir, sem gente no meio, qual fonte está certa, e a fonte errada pode ser exatamente a que o job usaria como referência.

Decisões de implementação:

- `expected` é sempre a fonte comparada e `actual` é a projection; `delta = actual - expected`, então positivo é sobra na projection;
- produto que nunca teve lote não gera divergência de lote: isso é ausência de rastreio, não diferença de saldo. Só lotes já recebidos (`initialQuantity > 0`) entram na comparação;
- item de inventário sem produto legado (material puro) é comparado só com o ledger — não existe `Product.stock` para ele;
- não há endpoint de correção, de propósito: o comando de reparo é decisão de negócio e ficou fora deste incremento.

**FACT:** a varredura é retomável, paginada e coordenada entre réplicas.

**Project:** Floralist

**Path:** `api/src/modules/stock/stock-reconciliation.repository.ts`; `api/src/common/scheduling/cron-lock.service.ts`

**Concept:** job com lease

**Evidence:** a run guarda o próprio progresso (`cursor` pelo `_id` do item, `itemsChecked`, `discrepanciesFound`), então uma varredura grande atravessa vários ticks sem refazer trabalho nem segurar lease por minutos. O `claimRun` toma a próxima run com lease de cinco minutos e devolve para a fila as `running` com lease vencido — worker que morre no meio não trava a conferência. O agendamento diário usa o lock global de cron: enfileirar em duas réplicas criaria duas varreduras iguais no mesmo dia.

- pedir conferência com uma já aberta devolve a existente, em vez de empilhar runs idênticas;
- falha no meio marca a run como `failed` com mensagem sanitizada e não derruba o cron das outras lojas;
- runs e diferenças expiram em 90 dias por TTL: conferência é diagnóstico, não fato contábil.

**FACT:** o resultado é legível por API e por evento, sem PII.

**Project:** Floralist

**Path:** `api/src/modules/stock/stock-reconciliation.controller.ts`; `api/src/modules/outbox`; `api/src/modules/observability/operational-metrics.service.ts`

**Concept:** dashboard e alerta

**Evidence:** `POST /stock/reconciliation-runs` (202) pede a conferência, `GET /stock/reconciliation-runs` lista as últimas e `GET /stock/reconciliation-runs/:id` devolve a run com suas diferenças. `inventory.discrepancy.detected` sai uma vez por item conferido (todas as diferenças daquele item juntas, deduplicadas por run+item) e `inventory.reconciliation.completed` fecha a varredura com os totais. `criticalFlows.stockBalance.reconciliationDiscrepancies` conta as diferenças encontradas.

### Limites preservados

- nenhuma correção automática de saldo, lote ou `Product.stock`;
- reservas não entram na comparação: elas só começam a se mover no incremento 012;
- a conferência não cria item, local nem saldo — apenas lê o que existe;
- não há comparação entre locais (a loja ainda tem um só) nem entre lojas.

### Verificação

- unitários: estoque coerente não gera diferença; divergência simultânea de ledger, saldo legado e lotes é registrada com os três deltas corretos; produto sem lote não vira divergência; item sem produto legado só compara ledger; um evento de detecção por item;
- varredura: continua pelo cursor quando a página enche, termina quando acaba, ignora tick sem run devida, marca `failed` em erro e não sobrepõe execuções entre ticks;
- agendamento: roda sob lock global e não duplica loja que já tem conferência aberta;
- migration reexecutada com índices e TTL de 90 dias;
- e2e com replica set: run pedida por admin fica `pending`, segundo pedido devolve a mesma run, a varredura conclui, o produto recém-movimentado não acusa diferença e o estoque continua exatamente o mesmo depois da conferência;
- base real do container: varredura da loja padrão conferiu 51 itens e encontrou **zero** diferenças entre projection, ledger, saldo legado e lotes.

### Rollout e rollback

- executar `0017-stock-reconciliation` antes de subir a aplicação nova;
- a conferência é observabilidade: desligar é reverter a aplicação, sem impacto em venda ou estoque;
- o primeiro run estabelece a baseline de divergência — comparar os seguintes contra ela antes de discutir o cutover do 028;
- acompanhar `criticalFlows.stockBalance.reconciliationDiscrepancies` e os eventos de divergência por loja.
