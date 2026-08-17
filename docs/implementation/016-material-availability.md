# 016 — Cotação de disponibilidade material

**Natureza:** RECOMMENDATION · **Decisões:** D-013

## Objetivo e problema

Calcular se uma variant simples/composta pode ser produzida para uma data, sem reservar ainda.

## Impacto

- **Domínio:** Inventory, Floral Design.
- **Entidades:** `AvailabilityQuote`, `CompositionVersion`, `StockLot`, `StockBalance`.
- **Banco:** coleção TTL para quotes ou cache persistente; guardar inputs/version hashes e reasons.
- **APIs:** `POST /availability/quote` com variant, quantity, targetDate.
- **Eventos:** apenas `availability.quote.failed` para diagnóstico; não emitir evento para toda leitura por padrão.

## Migration

Nenhuma; variant sem composição usa InventoryItem linked como finished good.

## Riscos, dependências e testes

- **Riscos:** quote stale, explosão combinatória de alternativas, custo de consulta.
- **Dependências:** 003, 010, 013.
- **Testes:** simple/composite; validade mínima; FEFO; quantidade; quote TTL; sem mutação; isolamento tenant.

## Ordem de implementação

1. avaliador puro. 2. query de lotes/saldo. 3. reasons. 4. persistir hash/TTL. 5. performance budget.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock`; `api/src/modules/products`  
**Concept:** disponibilidade atual  
**Evidence:** disponibilidade deriva do saldo de Product; não considera receita nem data do lote.
