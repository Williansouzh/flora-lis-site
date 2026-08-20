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

## Resultado da implementação

**FACT:** cada item composto de um pedido pode virar um trabalho de bancada com estado próprio.

**Project:** Floralist

**Path:** `api/src/modules/production/schemas/assembly-job.schema.ts`; `api/src/modules/production/production.service.ts`

**Concept:** `AssemblyJob`

**Evidence:** o job guarda pedido, posição do item, quantidade, data prometida e a receita, e caminha por `planned → allocated → assembling → ready`, com `blocked` e `cancelled` como saídas. As transições usam CAS por versão e a mesma trilha append-only do pedido (kernel 007). O índice único `loja + pedido + item` impede job duplicado.

Decisões de implementação:

- a receita vem **congelada do pedido**, não do template atual: republicar a composição amanhã não pode mudar o que a florista começou a montar hoje;
- `blocked` volta para a fila quando o material aparece — faltar flor é rotina, não fim de linha;
- a fila é ordenada pela **data prometida**: é ela que diz o que a bancada faz primeiro;
- job só existe para item com composição publicada; produto simples não ocupa a bancada.

**FACT:** separar material segura estoque de verdade, e o que falta bloqueia o job.

**Project:** Floralist

**Path:** `api/src/modules/production/schemas/material-allocation.schema.ts`; `api/src/modules/stock/stock-reservation.service.ts`

**Concept:** `MaterialAllocation` e reserva de montagem

**Evidence:** `POST /assembly-jobs/:id/allocate` calcula a necessidade de cada linha (quantidade × perda esperada × unidades), reserva o saldo projetado com `ownerType: 'assembly'` e grava uma `MaterialAllocation` por insumo. Material **obrigatório** sem saldo bloqueia o job com o motivo; linha opcional não bloqueia. Cancelar devolve as reservas e libera as alocações.

- separar não é gastar: o consumo real e a perda entram no incremento 020, e a alocação nasce `held`;
- a reserva de montagem tem prazo maior (7 dias) que a da venda (2h): material é separado com antecedência;
- a chave da alocação é `assembly:{job}:{linha}` — reexecutar o comando não separa material duas vezes.

**FACT:** a fila é opcional por loja e não olha para trás.

**Project:** Floralist

**Path:** `api/src/database/migrations/0025-assembly-jobs.ts`; `api/src/modules/settings/schemas/settings.schema.ts`

**Concept:** flag `assemblyQueueEnabled`

**Evidence:** a migration cria índices, desliga a fila em todas as lojas que ainda não escolheram e **não cria nenhum job retroativo** — pedido antigo já foi montado (ou não), e encher a fila com o passado só produziria tarefa que ninguém executa. Loja que já tivesse ligado não é revertida.

### Limites preservados

- sem consumo de lote, sem registro de perda e sem custo real: é o incremento 020;
- sem substituição de material nem consentimento do comprador: incremento 021;
- sem prioridade manual, atribuição por florista ou capacidade de bancada — a ordem é a data prometida;
- o pedido não muda de estado por causa da montagem: os eixos seguem independentes (D-006);
- PDV e pedidos sem composição continuam fora da fila.

### Verificação

- serviço: job planejado com a versão da receita do pedido, replay não duplica, separação com perda embutida (10 hastes + 20% × 2 = 24), material obrigatório faltando bloqueia, linha opcional não bloqueia, job em montagem não separa de novo, transição impossível recusada com os dois estados, cancelamento devolve material, bloqueio guarda motivo e a saída limpa, replay da chave não repete;
- checkout: job só é criado com a fila ligada e apenas para item com composição;
- migration reexecutada: nenhum job retroativo, flag desligada para quem não escolheu, unicidade por pedido+item;
- e2e com replica set: com a fila ligada, produto simples não gera job; rotas exigem autenticação;
- container: migration aplicada, 6 lojas com a fila desligada, zero jobs.

### Rollout e rollback

- executar `0025-assembly-jobs` antes de subir a aplicação nova;
- ligar a fila loja a loja, junto com o treino da bancada;
- rollback é desligar a flag: os jobs já criados permanecem legíveis e nenhum pedido depende deles;
- acompanhar `assembly.blocked` por insumo — bloqueio recorrente é sinal de compra, não de produção.
