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
