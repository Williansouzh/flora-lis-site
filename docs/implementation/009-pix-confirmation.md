# 009 — Confirmação segura de PIX

**Natureza:** RECOMMENDATION · **Decisões:** D-010

## Objetivo e problema

Garantir que gerar BR Code não marque pagamento como concluído e que confirmação manual seja autorizada/auditada.

## Impacto

- **Domínio:** Payments, Audit.
- **Entidades:** `PaymentIntent`, `PaymentTransaction`, `PaymentConfirmationEvidence`.
- **Banco:** transaction recebe source (`provider|manual`), actor, externalId e evidence metadata sanitizada.
- **APIs:** admin `POST /payments/intents/:id/confirm-manual`; manter webhook; checkout apenas inicia.
- **Eventos:** `payment.confirmed-manually`, `payment.paid`, `payment.reconciliation-required`.

## Migration

Classificar intents legados `pix_offline`; nenhum status é alterado automaticamente.

## Riscos, dependências e testes

- **Riscos:** fraude interna, confirmação duplicada, PII em evidência.
- **Dependências:** 008, 025 para permission final.
- **Testes:** RBAC provisório/admin; replay; paid já existente; trilha de auditoria; nenhum log com chave/payload.

## Ordem de implementação

1. invariantes. 2. comando manual. 3. webhook/provider. 4. projection Order. 5. alertas de reconciliação.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/payments/pix.service.ts`; `api/src/modules/orders/payment-initialization.service.ts`  
**Concept:** PIX atual  
**Evidence:** sistema gera BR Code offline e possui fallback; confirmação precisa ser distinguida da iniciação.

## Resultado da implementação

**FACT:** gerar BR Code continua sem pagar nada; só um comando autorizado confirma recebimento de PIX.

**Project:** Floralist

**Path:** `api/src/modules/payments/manual-payment.controller.ts`; `api/src/modules/orders/order-status.service.ts`; `api/src/modules/orders/order-write.repository.ts`

**Concept:** comando `confirm-manual`

**Evidence:** `POST /payments/intents/:id/confirm-manual` exige papel administrativo, valor igual ao total do pedido e trilho `pix_offline`. A confirmação aplica CAS financeiro (`pending → approved`), grava a transaction com `source: 'manual'`, publica os eventos e avança o pedido — tudo na mesma transação. A inicialização da cobrança e o webhook permanecem intocados.

Decisões de implementação:

- confirmação manual só existe para `pix_offline`: pedido com cobrança no gateway é recusado com 409, porque o provedor é a fonte preferível (D-010);
- o CAS manual usa um método próprio de repositório que **não** escreve `gatewayPaymentId` — carimbar a referência do banco ali faria a saga de reembolso tentar estornar uma cobrança que não existe;
- a idempotência é do comando, não do formulário: a chave vira `manual:{orderId}:{idempotencyKey}` na transaction, e o reenvio devolve o mesmo resultado sem auditar, faturar ou creditar de novo;
- uma segunda confirmação com chave diferente recebe 409 — o pagamento já é terminal;
- se o operador já tiver adiantado o pedido (`em_preparo`, por exemplo), o pagamento é confirmado e o eixo operacional é preservado: os estados são independentes (D-006);
- o papel exigido é o mesmo do reembolso (`ADMIN_ROLES`), por consistência com as demais operações que movem dinheiro; a capability dedicada `payment.confirm_manual` fica para o incremento 025.

**FACT:** a evidência é metadado sanitizado, e o evento externo não a expõe.

**Project:** Floralist

**Path:** `api/src/modules/payments/schemas/payment-transaction.schema.ts`; `api/src/modules/payments/dto/manual-payment.dto.ts`

**Concept:** `PaymentConfirmationEvidence`

**Evidence:** a transaction guarda `actorType`/`actorId`, `externalId` e um subdocumento `evidence` com tipo, referência curta e observação. Referência e `externalId` passam por um padrão que só aceita caracteres de referência bancária, e a observação é limitada a 300 caracteres. O evento `payment.confirmed-manually` publica papel do actor, tipo de evidência e se houve identificador externo — nunca a observação livre, o comprovante, a chave Pix ou dados do comprador.

Decisão: a evidência ficou **embutida na transaction**, não em coleção própria. Ela nasce, vive e morre com o fato que justifica; uma segunda coleção com o mesmo ciclo de vida só acrescentaria join e chance de órfão.

**FACT:** o que não pôde ser confirmado fica visível em vez de silencioso.

**Project:** Floralist

**Path:** `api/src/modules/payments/payment-ledger-reconciliation.service.ts`; `api/src/modules/observability/operational-metrics.service.ts`; `api/src/database/migrations/0015-manual-pix-confirmation.ts`

**Concept:** alerta de conciliação

**Evidence:** a varredura de conciliação passou a listar cobranças `pix_offline` paradas entre 48 horas e 7 dias e publica `payment.reconciliation-required` uma única vez por intenção (chave de deduplicação da outbox), contando `criticalFlows.paymentLedger.manualConfirmationAlerts`. A janela é fechada dos dois lados de propósito: antes de 48h o cliente ainda está pagando; depois de 7 dias é carrinho abandonado, não dinheiro perdido. A migration cria o índice dessa fila e **não altera nenhum status**.

### Limites preservados

- checkout, webhook e inicialização de cobrança continuam com o mesmo comportamento;
- não há confirmação parcial: o valor precisa ser o total do pedido;
- não há upload de comprovante — a evidência é metadado, não arquivo;
- cancelar um pedido confirmado manualmente continua exigindo tratativa humana: a saga de reembolso integral depende do gateway e recusa (com mensagem explícita) um pagamento sem referência de provedor. A devolução manual segue pelo fluxo de resolução pós-venda;
- nenhum status de intent legado foi alterado pela migration;
- a autorização por capability (`payment.confirm_manual`) fica para o incremento 025.

### Verificação

- unitários: trilho recusado, valor divergente, pedido inexistente, replay do mesmo comando, segunda confirmação com chave diferente, pedido já adiantado, payload do evento sem a observação do operador;
- repositório: CAS manual não escreve referência de gateway; fila de confirmação filtra trilho, status e janela;
- migration `up` reexecutada, índice criado e nenhum status alterado;
- e2e com replica set: 401 sem token, 409 com valor divergente, confirmação com transaction `manual`/`actorType: user`, pedido `confirmado`/`approved` sem `gatewayPaymentId`, reenvio idempotente e segunda chave recusada.

### Rollout e rollback

- executar `0015-manual-pix-confirmation` antes de servir o comando;
- o comando é opt-in por natureza: sem chamada, nada muda no fluxo atual;
- rollback da aplicação preserva as transactions manuais já gravadas — elas são fatos, não estado derivado;
- acompanhar `criticalFlows.paymentLedger.manualConfirmationAlerts` para dimensionar a fila de confirmação por loja.
