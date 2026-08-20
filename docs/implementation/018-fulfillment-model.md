# 018 — Fulfillment separado do Order

**Natureza:** RECOMMENDATION · **Decisões:** D-006, D-016

## Objetivo e problema

Modelar retirada, entrega própria e parceiro sem usar apenas status do pedido.

## Impacto

- **Domínio:** Fulfillment.
- **Entidades:** `Fulfillment`, `FulfillmentLine`, `DeliveryTask`.
- **Banco:** novas coleções tenant-scoped; state/version, promise snapshot, tracking e attempts.
- **APIs:** admin `/fulfillments`; transições schedule/out-for-delivery/delivered/failed; Order read inclui projection.
- **Eventos:** `fulfillment.created|scheduled|dispatched|delivered|failed|cancelled`.

## Migration

Criar fulfillment legado para orders ativos com deliveryMethod; mapear status sem alterar Order.

## Riscos, dependências e testes

- **Riscos:** estados inconsistentes com Order, fulfillment duplicado, PII de endereço.
- **Dependências:** 007, 015, 006.
- **Testes:** state machine; partial lines; pickup/delivery; backfill; idempotência; redaction; tenant.

## Ordem de implementação

1. schemas. 2. lifecycle. 3. backfill. 4. dual transition/projection. 5. APIs admin.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/schemas/order.schema.ts`; `order-status.service.ts`  
**Concept:** fulfillment implícito  
**Evidence:** em_preparo/em_entrega/entregue residem no status do Order; não há Fulfillment próprio.

## Resultado da implementação

**FACT:** entregar deixou de ser um status do pedido e virou um trabalho com estado próprio.

**Project:** Floralist

**Path:** `api/src/modules/fulfillment/schemas/fulfillment.schema.ts`; `api/src/modules/fulfillment/fulfillment.service.ts`

**Concept:** eixo de execução

**Evidence:** `Fulfillment` guarda método, estado (`unassigned → scheduled → out_for_delivery → delivered | failed | cancelled`), versão, linhas do pedido cobertas e a promessa congelada. As transições usam compare-and-swap por versão e gravam a mesma trilha append-only do pedido (kernel 007), com replay por `idempotencyKey`: duas telas abertas no mesmo pedido não despacham duas vezes.

Decisões de implementação:

- retirada **não** passa por `out_for_delivery`: quem retira vem até a loja, e forçar o estado seria inventar uma saída que nunca houve;
- `failed` volta para `scheduled`: entrega falha por motivo banal — ninguém em casa — e a segunda tentativa não é um pedido novo;
- `DeliveryTask` nasce no despacho e fecha no desfecho, com tentativas e motivo. **Não guarda endereço**: ele já está no pedido, e copiá-lo só espalharia PII por mais uma coleção;
- a execução nasce junto com o pedido, na mesma transação — precisa existir antes de alguém agendar;
- PDV fica de fora: venda de balcão não tem execução a acompanhar.

**FACT:** os dois eixos andam juntos sem se empurrar em círculo.

**Project:** Floralist

**Path:** `api/src/modules/orders/fulfillment-orchestrator.service.ts`; `api/src/modules/orders/order-status.service.ts`; `api/src/modules/fulfillment/fulfillment-states.ts`

**Concept:** dual transition e projeção

**Evidence:** mover a execução projeta no pedido (saída para entrega → `em_entrega`; entrega concluída → `entregue`) e **não reprojeta**; mover o pedido pela tela atual sincroniza a execução e para ali. Cada direção é idempotente e silenciosa quando o outro lado já está no estado correspondente — sem essa regra, os dois ficariam se empurrando.

- o mapa entre os eixos vive num único arquivo, para venda e execução não passarem a discordar por causa de dois mapas parecidos;
- projeção recusada (pedido já adiante, transição inválida) **não desfaz a execução**: ela é fato, e a divergência fica no log;
- sincronização recusada não derruba a venda: pedido que não avança é pior do que execução fora de sincronia;
- o módulo de execução não conhece o módulo de pedidos — a dependência é de mão única, e quem compõe os dois é o orquestrador do lado de Sales.

**FACT:** os pedidos existentes ganharam execução sem que nada no `Order` mudasse.

**Project:** Floralist

**Path:** `api/src/database/migrations/0024-fulfillment.ts`

**Concept:** backfill por status

**Evidence:** a migration cria um fulfillment por pedido não-PDV, traduzindo o status atual (`em_preparo → scheduled`, `em_entrega → out_for_delivery`, `entregue → delivered`, `cancelado → cancelled`), copiando itens e promessa. Nenhum carimbo de despacho ou entrega é inventado: só a data que o pedido já registrava. Reexecutar não duplica (único por loja + pedido).

### Limites preservados

- `Order` continua sendo a leitura oficial: nenhuma tela passou a depender do fulfillment;
- entrega parcial é possível no modelo (linhas por execução), mas ainda há **uma** execução por pedido — dividir é decisão de operação, não deste incremento;
- não há roteirização, otimização de rota nem integração com parceiro logístico;
- `DeliveryTask` não expõe endereço nem telefone;
- PDV e pedidos legados de balcão seguem sem execução.

### Verificação

- serviço: criação idempotente por pedido, despacho abrindo tarefa, replay da chave sem repetir efeito, retirada recusada para saída, transição impossível recusada com os dois estados, entrega e falha fechando a tarefa com motivo, despacho repetido sem segunda tarefa, versão disputada relida antes de desistir;
- orquestrador: despacho e entrega projetam no pedido, agendar e falhar não mexem na venda, projeção recusada não desfaz a execução, relatório com tarefas e 404;
- `OrderStatusService`: mover o pedido sincroniza a execução no mesmo commit, execução fora de sincronia não derruba a venda, retirada não é empurrada para saída;
- migration reexecutada: status mapeado, PDV de fora, `Order` intocado, unicidade por pedido;
- e2e com replica set: execução nasce `unassigned`, agenda, despacha (pedido vira `em_entrega`), reenvio idempotente, tarefa aberta com entregador, entrega conclui (pedido vira `entregue`) e fecha a tarefa; mover o pedido pela tela antiga agenda a execução; rotas exigem autenticação;
- base real do container: **74 execuções para 74 pedidos online**, nenhuma órfã.

### Rollout e rollback

- executar `0024-fulfillment` antes de subir a aplicação nova;
- a tela atual de pedidos continua funcionando sem mudança: a execução acompanha por trás;
- rollback da aplicação preserva execuções e tarefas — elas são aditivas e ninguém lê delas ainda;
- acompanhar `fulfillment.failed` e a distância entre `scheduledFor` e `deliveredAt` para dimensionar a operação antes de trocar a tela.
