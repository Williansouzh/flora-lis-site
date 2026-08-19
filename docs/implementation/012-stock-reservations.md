# 012 — Reservas de estoque com expiração

**Natureza:** RECOMMENDATION · **Decisões:** D-011, D-013

## Objetivo e problema

Separar on-hand, reserved e available e suportar holds curtos do checkout sem reservar no cart comum.

## Impacto

- **Domínio:** Inventory, Sales.
- **Entidades:** `StockReservation`, `StockBalance`.
- **Banco:** nova coleção com ownerType/ownerId, item, location, qty, state, expiresAt, idempotencyKey; índice de expiração e unicidade.
- **APIs:** inicialmente internos; admin read/release para suporte.
- **Eventos:** `inventory.reservation.created|released|expired|committed`.

## Migration

Nenhum backfill; pedidos ativos antigos não ganham reserva retroativa.

## Riscos, dependências e testes

- **Riscos:** oversell em corrida, expiração durante pagamento, leak de reserva.
- **Dependências:** 010, 007.
- **Testes:** concorrência real; CAS; replay; expiry job com lease; commit/release; available nunca negativo.

## Ordem de implementação

1. modelo. 2. reserve CAS. 3. release/commit. 4. expiry worker. 5. admin diagnostics.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/stock`; `api/src/modules/orders/checkout.service.ts`  
**Concept:** ausência de reserva  
**Evidence:** saldo é debitado na venda; não há entidade StockReservation observada.

## Resultado da implementação

**FACT:** o Floralist separa `onHand`, `reserved` e `available`, e o pedido online segura saldo até a saída entrar no ledger.

**Project:** Floralist

**Path:** `api/src/modules/stock/schemas/stock-reservation.schema.ts`; `api/src/modules/stock/stock-reservation.service.ts`; `api/src/modules/orders/checkout.service.ts`

**Concept:** hold curto do checkout

**Evidence:** o checkout cria uma `StockReservation` por item, na mesma transação do pedido, e o saldo projetado passa a descontar a quantidade em `available` sem tocar em `onHand`. Quando o worker registra a saída no ledger, a reserva **vira** a saída num único compare-and-swap (`reserved -= q`, `onHand -= q`, `available` inalterado). O intervalo entre "pedido feito" e "saída registrada" deixa de ser um buraco em que a mesma flor pode ser vendida duas vezes.

Decisões de implementação:

- a chave do comando é `order:{orderId}:reservation:{index}`, única por loja: replay do checkout não segura saldo duas vezes;
- o consumo é um CAS só, e não "libera + aplica delta": duas escritas deixariam uma janela em que o disponível volta a subir;
- PDV não reserva: a venda de balcão grava a saída na mesma transação, então não existe janela a cobrir;
- venda sem reserva (PDV, pedido anterior ao incremento) continua aplicando o delta direto — o caminho antigo não foi removido;
- toda reserva tem prazo (2h). Reserva sem expiração vira estoque preso por um fluxo que morreu no meio, e ninguém descobre até faltar flor na bancada;
- `Product.stock` continua sendo a verdade da disponibilidade: uma reserva que não cabe no saldo projetado NÃO recusa a venda — ela é encerrada e a divergência é contada.

**FACT:** reserva não vira saldo preso.

**Project:** Floralist

**Path:** `api/src/modules/stock/stock-reservation.service.ts`; `api/src/modules/stock/stock-reservation.controller.ts`

**Concept:** expiração e suporte

**Evidence:** o cancelamento libera a reserva que ainda não virou saída; um worker a cada cinco minutos expira as vencidas, loja por loja, devolvendo o disponível e contando `criticalFlows.stockBalance.reservationsExpired`. `GET /stock/reservations` mostra o que está segurando saldo e `POST /stock/reservations/:id/release` libera manualmente. Não existe endpoint de criação: reservar é papel do fluxo de venda, não de uma chamada avulsa.

- sair de `held` é uma escrita condicional: quem perde a corrida (cancelamento e expiração simultâneos) não devolve saldo duas vezes;
- produto que nunca se moveu tem o saldo de abertura semeado no momento da reserva — sem isso, todo primeiro pedido de produto novo nasceria sem cobertura;
- `inventory.reservation.created|committed|released|expired` são publicados na mesma transação, e o consumo também emite `inventory.balance.changed`: quem acompanha saldo não precisa saber qual caminho interno escreveu.

### Limites preservados

- carrinho não reserva nada: o hold nasce com o pedido, não com a navegação;
- não há reserva por lote (o incremento 013 faz FEFO atômico), nem por produção (019);
- nenhum backfill: pedido antigo não ganha reserva retroativa, porque a saída dele já foi ou não registrada — inventar hold agora criaria saldo preso sem dono;
- a expiração não cancela pedido nem devolve `Product.stock`: ela só solta a projection.

### Verificação

- repositório em MongoDB real: duas reservas concorrentes sobre o mesmo saldo — só uma vence; disponível nunca fica negativo; consumo baixa `onHand` e `reserved` sem mexer no disponível; liberação devolve o disponível e não pode ser aplicada duas vezes;
- serviço: replay não segura saldo de novo, saldo insuficiente encerra a reserva com divergência, falha de infraestrutura não derruba o checkout, consumo publica os dois eventos, cancelamento de reserva já consumida não devolve nada, expiração conta métrica, varredura não sobrepõe execuções, suporte libera e recusa reserva encerrada;
- `StockService`: venda com reserva consome o hold em vez de aplicar o delta de novo; estorno libera o que nunca virou saída;
- migration reexecutada, unicidade por loja e comando, sem criar reserva alguma;
- e2e com replica set: depois do pedido o saldo fica `onHand 5 / reserved 2 / available 3`; depois da outbox, `onHand 3 / reserved 0 / available 3`, com `ledgerOnHand` igual e divergência zero;
- base real do container: nenhum saldo com `available` negativo ou inconsistente com `onHand - reserved`.

### Rollout e rollback

- executar `0018-stock-reservations` antes de subir a aplicação nova;
- reservas são aditivas: nenhuma decisão de venda depende delas, então desligar é reverter a aplicação;
- ao reverter, as reservas `held` remanescentes expiram sozinhas em duas horas e devolvem o disponível;
- acompanhar `criticalFlows.stockBalance.reservationsExpired` — expiração recorrente significa saída que não está chegando ao ledger.
