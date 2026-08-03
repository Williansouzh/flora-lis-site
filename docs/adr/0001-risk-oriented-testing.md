# ADR 0001 — Testes orientados a risco

- Status: aceito
- Data: 2026-08-01

## Decisão

Classificamos mudanças de C0 a C3 conforme a matriz em
[`../ENGINEERING_RISK_MATRIX.md`](../ENGINEERING_RISK_MATRIX.md). Regras C0
devem ser testadas por invariantes, incluindo recusa, retry e concorrência
quando a semântica depender deles.

O frontend usa Vitest, Testing Library e cobertura V8 para hooks e regras
críticas. A API usa Jest para unidades e um MongoDB replica set descartável nos
testes E2E transacionais. Mocks ficam nas fronteiras externas; transação,
índice, lock e compare-and-swap são demonstrados com persistência real.

O CI bloqueia regressão abaixo da baseline global atual da API e exige 60% nos
arquivos críticos já incluídos no escopo do frontend. Os thresholds sobem em
pequenos incrementos; a meta C0 é 75% de branches, sem substituir a matriz de
invariantes por um percentual.

## Consequências

Cobertura e relatórios passam a ser evidência de PR. Uma exceção temporária
precisa de owner, justificativa, prazo e issue; repetir testes até passar não é
estratégia de estabilidade.
