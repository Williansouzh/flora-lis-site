# 019 — Fila de montagem

**Natureza:** RECOMMENDATION · **Decisões:** D-014

## Objetivo e problema

Criar unidade operacional para planejar, alocar, montar e deixar pronto cada item composto.

## Impacto

- **Domínio:** Production.
- **Entidades:** `AssemblyJob`, `AssemblyJobLine`, `MaterialAllocation`.
- **Banco:** novas coleções tenant/branch/date/state; unique orderItem+compositionVersion; version CAS.
- **APIs:** admin `/assembly-jobs` e comandos allocate/start/ready/block.
- **Eventos:** `assembly.planned|allocated|started|ready|blocked|cancelled`.

## Migration

Não criar jobs retroativos; somente orders novos habilitados. Feature flag por tenant.

## Riscos, dependências e testes

- **Riscos:** job duplicado, receita alterada, fila sem prioridade clara.
- **Dependências:** 003, 006, 007, 013, 017.
- **Testes:** idempotent creation; lifecycle; recipe snapshot; cancellation before/after consumption; query por data/prioridade.

## Ordem de implementação

1. modelo/state. 2. criação por order event. 3. allocation command. 4. painel/query. 5. bloqueios/recovery.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `docs/floralist/domain-model.md`; `api/src/modules/orders`  
**Concept:** produção ausente  
**Evidence:** decisão define Production separado; Order atual não possui AssemblyJob.
