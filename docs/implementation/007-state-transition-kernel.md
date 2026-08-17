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

## Resultado da implementação

**FACT:** o Floralist possui uma trilha append-only e tenant-scoped para comandos de transição aceitos.

**Project:** Floralist

**Path:** `api/src/modules/state-transitions`; `api/src/database/migrations/0013-state-transition-kernel.ts`

**Concept:** kernel persistente de transições

**Evidence:** `StateTransition` registra agregado, estados anterior/novo/esperado, actor, reason, correlation, versão e idempotency key. O índice único usa `tenantId + aggregateType + aggregateId + idempotencyKey`; a migration cria os índices de integridade antes do uso em produção e é reexecutável.

**FACT:** a mudança de estado de Order grava CAS, trilha e outbox na mesma transação.

**Project:** Floralist

**Path:** `api/src/modules/orders/order-status.service.ts`; `api/src/modules/orders/order-write.repository.ts`; `api/src/modules/outbox`

**Concept:** comando `state-transition/v1`

**Evidence:** o serviço limita o CAS ao `expectedState`, grava o fato `StateTransition` e publica os eventos com a mesma `ClientSession`. Replay da mesma chave lê o fato anterior sem repetir CAS, estoque, auditoria ou outbox; reuso da chave com intenção diferente retorna conflito.

Decisões de implementação:

- `PATCH /orders/:id/status` continua aceitando `{ status }` para compatibilidade;
- o contrato novo exige `expectedState` e `idempotencyKey` em conjunto e aceita `reason` e `correlationId` limitados;
- o actor é derivado da identidade autenticada, nunca aceito do body;
- chamadas legadas recebem chave determinística por Order+target e preservam o replay já existente;
- a confirmação do gateway usa o mesmo kernel com actor `integration` e chave derivada do pagamento;
- `order.status_changed` permanece responsável pelos efeitos existentes;
- `order.state-transitioned` é um evento externo versionado e não repete notificações, financeiro, fidelidade ou estoque;
- o evento versionado contém IDs operacionais e papel do actor, mas não inclui nome, email, telefone, endereço ou conteúdo do pedido;
- o mapa de estados de Order não foi ampliado neste incremento.

**FACT:** concorrência e autorização foram verificadas no endpoint real.

**Project:** Floralist

**Path:** `api/test/app.e2e-spec.ts`; `api/src/modules/orders/order-status.service.spec.ts`; `api/src/modules/state-transitions/state-transitions.repository.spec.ts`

**Concept:** serialização e replay

**Evidence:** o teste em MongoDB replica set dispara duas requisições simultâneas com a mesma chave e comprova uma única transição persistida, resposta idempotente para ambas, rejeição sem autenticação e conflito para reuso divergente. Testes unitários cobrem arestas, expected state incorreto, sessão compartilhada, payload sem PII e ausência de efeitos duplicados.

### Limites preservados

- Payment, Production e Fulfillment ainda não receberam novos estados;
- a semântica comercial das arestas de Order continua em `allowedSourcesFor`;
- a auditoria legada `order.status_changed` permanece para a tela atual;
- não foi criado plugin runtime, DSL de state machine ou engine genérica;
- transições históricas não são inventadas por backfill.

### Rollout e rollback

- executar a migration `0013-state-transition-kernel` antes de servir comandos novos;
- clientes antigos podem continuar enviando somente `status` durante a janela de compatibilidade;
- clientes novos devem persistir e reenviar a mesma idempotency key no retry;
- rollback de aplicação preserva `statetransitions` e eventos já gravados; nenhuma remoção de dados é necessária.
