# 013 — Alocação FEFO atômica

**Natureza:** RECOMMENDATION · **Decisões:** D-011

## Objetivo e problema

Substituir consumo de lote best-effort por alocação/consumo transacional, com erro explícito quando lotes utilizáveis não sustentam o saldo.

## Impacto

- **Domínio:** Inventory.
- **Entidades:** `StockLot`, `LotAllocation`, `StockReservation`, `StockMovement`.
- **Banco:** lotes passam a referenciar InventoryItem/location e version; allocation registra quantidade por lote.
- **APIs:** restock/adjust/loss migram internamente; nenhuma quebra imediata nos endpoints `/stock`.
- **Eventos:** `inventory.lot.allocated|consumed`, `inventory.allocation.failed`.

## Migration

Vincular lotes a InventoryItem/location; criar lote de abertura não perecível para saldo sem cobertura, explicitamente marcado como legado.

## Riscos, dependências e testes

- **Riscos:** transações longas, lote de abertura mascarar dados ruins, deadlock lógico.
- **Dependências:** 002, 010, 012.
- **Testes:** ordem FEFO; lote sem validade por último; corrida; rollback; partial allocation proibida; migração e invariantes.

## Ordem de implementação

1. versionar lotes. 2. planner determinístico. 3. persistência atômica. 4. integrar reserva/consumo. 5. remover caminho best-effort de novas operações.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock/stock-lot.repository.ts`; `stock.service.ts`; `schemas/stock-lot.schema.ts`  
**Concept:** FEFO atual  
**Evidence:** ordenação FEFO existe, mas comentários declaram consumo best-effort.
