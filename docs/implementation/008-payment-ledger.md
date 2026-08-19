# 008 — PaymentIntent, Transaction e Refund

**Natureza:** RECOMMENDATION · **Decisões:** D-009

## Objetivo e problema

Retirar fatos financeiros progressivamente do documento Order sem perder compatibilidade com flags existentes.

## Impacto

- **Domínio:** Payments.
- **Entidades:** `PaymentIntent`, `PaymentTransaction`, `Refund`.
- **Banco:** novas coleções tenant-scoped; unique provider/event/idempotency keys; Order mantém projection legada.
- **APIs:** endpoints admin/read em `/payments/intents/:id`; checkout retorna intent; webhook escreve transaction.
- **Eventos:** `payment.intent.created`, `payment.pending|paid|failed`, `refund.requested|completed|failed`.

## Migration

Criar intents sintéticos para pedidos com gateway/PIX; marcar `legacyImported`; não fabricar transactions sem evidência.

## Riscos, dependências e testes

- **Riscos:** dupla verdade durante dual-write, status financeiro incorreto, exposição de payload.
- **Dependências:** 007, outbox existente.
- **Testes:** idempotência; soma de transactions; refund <= paid; webhook repetido; redaction; projection em Order.

## Ordem de implementação

1. schemas/repos. 2. dual-write. 3. backfill. 4. leitura preferencial nova. 5. reconciler Order projection.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/schemas/order.schema.ts`; `api/src/modules/payments/schemas/payment-webhook-event.schema.ts`  
**Concept:** pagamento atual  
**Evidence:** status, gateway IDs e refund vivem em Order; webhook inbox já é durável/idempotente.

## Resultado da implementação

**FACT:** o Floralist possui `PaymentIntent`, `PaymentTransaction` e `Refund` tenant-scoped, com chaves idempotentes próprias.

**Project:** Floralist

**Path:** `api/src/modules/payments/schemas`; `api/src/modules/payments/payment-intents.repository.ts`; `api/src/modules/payments/payment-transactions.repository.ts`; `api/src/modules/payments/refunds.repository.ts`; `api/src/database/migrations/0014-payment-ledger.ts`

**Concept:** ledger financeiro v1

**Evidence:** a intenção guarda pedido, trilho, referência do provedor, valor devido, pago e devolvido; a transaction é append-only e nunca é atualizada; o refund tem ciclo próprio (`requested → completed | failed`). Cada coleção tem índice único `tenantId + idempotencyKey`, e a migration cria os índices antes do backfill.

Decisões de implementação:

- a chave da intenção é `order:{orderId}`, o que sustenta "uma intenção por pedido" sem um segundo índice único;
- a chave da transaction é `{source}:{providerPaymentId}:{status}` — é a identidade do evento do provedor traduzida em comando, então webhook repetido não vira segundo fato;
- `refundedAmount` só cresce com devolução **concluída**, sob `$expr` que garante `refund <= paid`;
- `PaymentIntent.status` usa o eixo financeiro de D-006; `authorized` existe no contrato e nenhum trilho atual o produz;
- o índice de `providerPaymentId` não é único de propósito: recusar a importação de um pedido legado com referência duvidosa seria pior do que importá-lo marcado;
- `Refund` guarda `actorType`/`actorId`, nunca nome ou e-mail — a pessoa continua no audit log.

**FACT:** a escrita dupla é atômica onde cabe em transação e best-effort onde já existe saga com chamada externa.

**Project:** Floralist

**Path:** `api/src/modules/orders/checkout.service.ts`; `api/src/modules/orders/order-status.service.ts`; `api/src/modules/orders/payment-initialization.service.ts`; `api/src/modules/orders/order-refund.service.ts`; `api/src/modules/orders/order-resolution.service.ts`

**Concept:** convivência com a projeção legada de `Order`

**Evidence:** o checkout abre a intenção na MESMA transação do pedido e a confirmação do gateway grava a transaction na MESMA transação do compare-and-swap financeiro — nesses dois pontos uma falha aborta tudo e não existe dupla verdade. A criação da instrução de cobrança e as devoluções (integral e parcial) escrevem no ledger fora da transação, sem poder derrubar o fluxo que move dinheiro: a falha é contada em `paymentLedger.writeFailures` e a divergência em `paymentLedger.divergences`.

- `Order.paymentStatus`, `gatewayPaymentId`, `refundStatus` e `refundedAmount` continuam sendo a projeção que a aplicação lê e decide;
- nenhuma leitura de negócio passou a depender do ledger neste incremento;
- vendas de PDV não abrem intenção: o balcão não tem cobrança a iniciar, e inventá-la criaria fato financeiro sem trilho;
- a confirmação manual de PIX continua fora de escopo (incremento 009); `source: 'manual'` já existe no contrato da transaction.

**FACT:** o backfill cria intenção sintética e não fabrica transaction nem refund.

**Project:** Floralist

**Path:** `api/src/database/migrations/0014-payment-ledger.ts`; `api/src/database/migrations/0014-payment-ledger.spec.ts`

**Concept:** importação conservadora

**Evidence:** entram apenas pedidos não-PDV com trilho comprovável (`paymentRail`, `gatewayPaymentId` ou `pixCode`). O documento nasce com `legacyImported: true`, status e valores derivados da projeção do pedido, e nenhum fato de provedor é inventado: as coleções de transaction e refund permanecem vazias. A execução é idempotente (`$setOnInsert` por `tenantId + idempotencyKey`).

**FACT:** o ledger publica contrato externo versionado sem repetir efeitos do pedido.

**Project:** Floralist

**Path:** `api/src/modules/payments/payment-ledger.service.ts`; `api/src/modules/outbox`; `api/src/modules/integrations/integration-events.ts`

**Concept:** eventos financeiros

**Evidence:** `payment.intent.created`, `payment.pending`, `payment.paid`, `payment.failed`, `refund.requested`, `refund.completed` e `refund.failed` são enfileirados na outbox e entregues apenas às integrações — o worker os trata como eventos de domínio não-Order, sem tocar em estoque, financeiro, fidelidade ou notificação. O payload contém IDs, trilho, valor, moeda e status; não contém nome, e-mail, telefone, endereço nem conteúdo do pedido.

**FACT:** a reconciliação cura o que é comprovável e torna o resto visível.

**Project:** Floralist

**Path:** `api/src/modules/payments/payment-ledger-reconciliation.service.ts`; `api/src/modules/observability/operational-metrics.service.ts`

**Concept:** reconciler da projeção

**Evidence:** a cada 15 minutos, loja por loja, o serviço varre intenções sem desfecho entre 5 minutos e 7 dias de idade. Quando o pedido já tem trilho e a intenção não, ele completa a inicialização. Quando o pedido está em estado financeiro terminal sem fato de cobrança no ledger, ele NÃO inventa a transaction: conta e registra a divergência. `GET /observability/metrics` expõe `criticalFlows.paymentLedger`.

**FACT:** a leitura do ledger é administrativa e não altera o contrato existente de pedidos.

**Project:** Floralist

**Path:** `api/src/modules/payments/payment-ledger.controller.ts`; `api/openapi/v1.json`; `api/test/app.e2e-spec.ts`

**Concept:** leitura preferencial nova

**Evidence:** `GET /payments/intents/:id` e `GET /payments/intents?orderId=` devolvem intenção, transactions e refunds para papéis administrativos. O e2e comprova que a intenção nasce com o pedido, que a rota exige autenticação e que a resposta não contém dados do comprador.

### Limites preservados

- `Order` continua sendo a fonte lida pelo checkout, pelo webhook e pelas telas;
- não houve captura em duas etapas, split, multi-moeda, nem segunda intenção por pedido;
- nenhuma transaction foi criada a partir da projeção — nem no backfill, nem no reconciler;
- PDV, confirmação manual de PIX e conciliação bancária ficam fora deste incremento;
- nenhum evento legado (`order.created`, `order.status_changed`) mudou de payload ou de efeito.

### Verificação

- repositories em MongoDB real: unicidade por loja, estado terminal não sobrescrito, `refund <= paid` sob concorrência e dedupe de webhook repetido;
- serviço: replay não republica evento, falha transacional propaga, falha best-effort é contada, payload sem PII;
- migration `up` reexecutada, seleção conservadora e unicidade por loja;
- reconciler: cura de trilho, divergência sem invenção de fato, isolamento entre lojas;
- e2e com replica set: intenção criada na transação do checkout e leitura autenticada.

### Rollout e rollback

- executar `0014-payment-ledger` antes de subir a aplicação nova (o backfill é idempotente e pode ser reexecutado);
- kill switch operacional: como nenhuma decisão de negócio lê o ledger, basta reverter a aplicação — as coleções novas ficam paradas e íntegras;
- rollback não apaga fato financeiro algum: `paymentintents`, `paymenttransactions` e `refunds` são aditivos;
- acompanhar `criticalFlows.paymentLedger` antes de qualquer leitura preferencial por tenant.
