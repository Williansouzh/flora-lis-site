# 020 — Consumo, yield e perdas de produção

**Natureza:** RECOMMENDATION · **Decisões:** D-014, D-025

## Objetivo e problema

Registrar material realmente consumido e perdido, fechando custo e saldo após montagem.

## Impacto

- **Domínio:** Production, Inventory, Analytics.
- **Entidades:** `MaterialConsumption`, `WasteRecord`, `StockMovement`, `AssemblyJob`.
- **Banco:** consumo/waste append-only; movimentos linkam job/lote/cause; custo snapshot.
- **APIs:** comandos `/assembly-jobs/:id/consume` e `/waste`; leitura por job/lote.
- **Eventos:** `material.consumed`, `waste.recorded`, `assembly.yield-calculated`.

## Migration

Movimentos `perda` existentes permanecem sem job e recebem `source=legacy` apenas se backfill seguro.

## Riscos, dependências e testes

- **Riscos:** dupla baixa, edição de fato histórico, custo ausente.
- **Dependências:** 013, 019.
- **Testes:** atomicidade consumo+movement+lot; replay; waste reason; custo; cancelamento depois do consumo gera compensação documental, não delete.

## Ordem de implementação

1. facts append-only. 2. consume allocation. 3. waste. 4. yield projection. 5. relatório operacional.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock/schemas/stock-movement.schema.ts`; `stock.service.ts`  
**Concept:** perda atual  
**Evidence:** movement já aceita `perda`, porém sem AssemblyJob, causa estruturada ou yield.

## Resultado da implementação

**FACT:** o material que a bancada gasta vira fato append-only, com custo real.

**Project:** Floralist

**Path:** `api/src/modules/production/schemas/material-consumption.schema.ts`; `api/src/modules/production/production.service.ts`; `api/src/modules/stock/stock.service.ts`

**Concept:** `MaterialConsumption`

**Evidence:** `POST /assembly-jobs/:id/consume` percorre o material separado, baixa os lotes por FEFO (incremento 013), grava um `StockMovement` do tipo `consumo` ligado ao item e ao local, consome a reserva no mesmo compare-and-swap do saldo e registra o consumo com o **custo dos lotes efetivamente usados**. Consumo não se edita: engano vira registro novo, nunca reescrita.

Decisões de implementação:

- movimento de **material** passou a aceitar `productId` nulo: haste, folhagem e embalagem não são produtos vendáveis, e forçar um id ali inventaria uma relação que não existe;
- a baixa é uma só: com reserva, `reserved` e `onHand` caem no mesmo CAS; sem reserva, é saída direta — nos dois casos `onHand` cai exatamente uma vez;
- lote insuficiente **interrompe** o consumo em vez de baixar pela metade: meia baixa é um estoque que ninguém consegue explicar depois;
- a chave é `assembly:{job}:consume:{índice}` — reenviar o comando não gasta duas vezes.

**FACT:** perda tem causa, custo e dono.

**Project:** Floralist

**Path:** `api/src/modules/production/schemas/waste-record.schema.ts`

**Concept:** `WasteRecord`

**Evidence:** `POST /assembly-jobs/:id/waste` exige insumo, quantidade e **causa estruturada** (`quebra`, `murcha`, `aparo`, `sobra`, `erro_montagem`, `outro`), baixa o material de verdade e congela o custo perdido. Sem causa, "perda" vira um balde onde cabe tudo — e ninguém descobre se o problema é compra, manuseio ou receita. O registro guarda o id de quem lançou; o nome continua no audit log.

**FACT:** dá para comparar o que a receita prometeu com o que a bancada gastou.

**Project:** Floralist

**Path:** `api/src/modules/production/production.service.ts`; `api/src/modules/outbox`

**Concept:** `assembly.yield-calculated`

**Evidence:** cada consumo guarda também a quantidade **prevista** pela receita, e ao fim o job publica o rendimento (previsto, realizado e a razão entre eles). É o número que diz se a receita está honesta com a bancada — e a base do custo real do incremento 026.

### Limites preservados

- consumo e perda são append-only: cancelar um job **depois** do consumo não apaga nada; a compensação documental (devolução ao estoque) é operação explícita, não efeito colateral;
- movimentos de `perda` antigos ficam como estão — sem job, sem causa e sem custo. Preenchê-los seria transformar dado velho em fato falso;
- não há custo médio, curva ABC nem margem por pedido: isso é o incremento 026;
- não há substituição de material (021) nem recompra automática (027);
- o consumo não muda o estado do job: quem move a bancada é o operador.

### Verificação

- serviço: consumo baixa o separado com o custo congelado, marca a alocação como consumida e publica `material.consumed`; yield compara previsto (24) e realizado (26) com razão 1,0833; replay não gasta de novo; job que ainda não começou é recusado; lote insuficiente propaga o erro sem registrar consumo parcial;
- perda: baixa com causa e custo, guarda o autor, replay não baixa de novo, job inexistente é 404;
- migration reexecutada: perda antiga preservada sem causa inventada, unicidade do fato de consumo;
- e2e com replica set: rotas de consumo e perda exigem autenticação e job inexistente devolve 404;
- container: migration aplicada, rotas mapeadas, zero perdas antigas nesta base.

### Rollout e rollback

- executar `0026-material-consumption` antes de subir a aplicação nova;
- o consumo só existe para lojas com a fila de montagem ligada (incremento 019), então o rollout segue o mesmo ritmo;
- rollback da aplicação preserva consumos e perdas — são fatos, e o saldo já foi baixado;
- acompanhar `assembly.yield-calculated` por receita: razão consistentemente acima de 1 é receita otimista, não bancada desleixada.
