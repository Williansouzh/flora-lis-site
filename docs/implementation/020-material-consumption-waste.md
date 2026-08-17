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
