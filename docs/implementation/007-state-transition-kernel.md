# 007 — Kernel de transições de estado

**Natureza:** RECOMMENDATION · **Decisões:** D-006, D-007

## Objetivo e problema

Padronizar transições CAS com `expectedState`, actor, reason e idempotency key antes de criar novos lifecycles.

## Impacto

- **Domínio:** transversal; primeiro Sales.
- **Entidades:** `OrderTransition` (audit/event), estado de Order existente.
- **Banco:** orders mantém estado; índice/event record ou audit log recebe idempotency key única por tenant+aggregate.
- **APIs:** estender `PATCH /orders/:id/status` sem quebrar payload legado; novos comandos exigirão expected state.
- **Eventos:** `order.state-transitioned` com from/to/actor/reason/correlation.

## Migration

Sem alteração destrutiva; transições antigas continuam no audit existente. Criar índice idempotente antes de exigir chave.

## Riscos, dependências e testes

- **Riscos:** conflito com status service atual, replay emitindo evento duplicado, mapa de estados excessivo.
- **Dependências:** nenhuma.
- **Testes:** todas as arestas; estado esperado incorreto; replay; concorrência; outbox atômica; autorização.

## Ordem de implementação

1. contrato e tabela de transições. 2. repository CAS. 3. idempotência. 4. adaptar endpoint. 5. migrar chamadores internos.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/order-status.service.ts`; `order-write.repository.ts`; `order-status.constants.ts`  
**Concept:** transição atual  
**Evidence:** já há transição condicional e testes; falta contrato transversal/versionado.
