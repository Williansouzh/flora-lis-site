# 017 — Workflow transacional de checkout

**Natureza:** RECOMMENDATION · **Decisões:** D-008, D-013

## Objetivo e problema

Formalizar `quote → validate → reserve → order/payment/outbox → initialize payment`, com compensação observável.

## Impacto

- **Domínio:** Sales, Pricing, Inventory, Payments, Fulfillment.
- **Entidades:** `CheckoutAttempt`, `AvailabilityQuote`, `StockReservation`, `Order`, `PaymentIntent`.
- **Banco:** attempt/idempotency; transação Mongo para reserva/order/intent/outbox; integração remota depois do commit.
- **APIs:** `POST /orders` mantém rota, exige quote/promise IDs na versão nova; idempotency header obrigatório gradualmente.
- **Eventos:** `checkout.started|completed|failed`, `order.placed`; detalhes de step sanitizados.

## Migration

Nenhuma destrutiva; feature flag seleciona workflow novo por tenant e preserva checkout legado para rollback.

## Riscos, dependências e testes

- **Riscos:** compensação incompleta, pagamento iniciado após expiração, duplicate order.
- **Dependências:** 005, 006, 008, 012, 015, 016.
- **Testes:** matriz de falha por step; retry; transação abortada; provider timeout; reserva liberada; eventos uma vez; e2e legado/novo.

## Ordem de implementação

1. definir step contracts. 2. persistir attempt. 3. transação local. 4. post-commit payment. 5. compensações. 6. rollout canário.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/orders/checkout.service.ts`; `payment-initialization.service.ts`; `api/src/modules/outbox`  
**Concept:** checkout atual  
**Evidence:** checkout, inicialização e outbox já existem, mas não sob contrato único de workflow/compensação.

## Resultado da implementação

**FACT:** o checkout passou a registrar em qual passo cada tentativa morreu.

**Project:** Floralist

**Path:** `api/src/modules/orders/schemas/checkout-attempt.schema.ts`; `api/src/modules/orders/checkout-workflow.service.ts`; `api/src/modules/orders/checkout.service.ts`

**Concept:** `CheckoutAttempt` e os passos do workflow

**Evidence:** cada tentativa grava os passos concluídos (`quote → validate → reserve → persist → payment`), o passo que falhou e uma mensagem sanitizada, além de publicar `checkout.started|completed|failed`. O checkout já era transacional; o que faltava era **saber onde ele morre** — sem isso, "o cliente disse que não conseguiu comprar" é uma investigação que começa do zero.

Decisões de implementação:

- a trilha é observabilidade e **nunca derruba a venda**: falha ao registrá-la é engolida e logada;
- a tentativa não guarda PII — nome, e-mail, telefone e endereço continuam apenas no pedido, que é onde precisam estar. A mensagem de falha passa por sanitização que remove token e e-mail;
- retenção de 30 dias por TTL: é diagnóstico, não fato de negócio;
- as compensações continuam sendo as que já existiam (abort da transação com sessão; `rollbackStock` sem sessão) — o incremento tornou a falha **observável**, não trocou o mecanismo que já funcionava.

**FACT:** existe um checkout estrito, ligável por loja, que exige as cotações mostradas ao comprador.

**Project:** Floralist

**Path:** `api/src/modules/orders/checkout-strict.validator.ts`; `api/src/modules/settings/schemas/settings.schema.ts`

**Concept:** feature flag `checkoutStrictWorkflow`

**Evidence:** com a flag ligada, o pedido de entrega exige `deliveryPromiseId`, exige data de entrega e exige uma cotação de disponibilidade por item com variação — cada uma validada contra variação, quantidade, data e prazo. Com a flag desligada (padrão em todas as lojas), o caminho legado continua idêntico. **Desligar a flag é o rollback**, e nenhum dado precisa ser desfeito.

- o validador vive fora do checkout de propósito: a regra é decisão de contrato por loja, e o caminho legado precisa continuar legível ao lado dela;
- item **sem** identidade de variação segue pelo caminho legado mesmo no modo estrito: a cotação de material é por variant, e completar essa identidade em todo produto é assunto do incremento de variants, não deste;
- a cotação de entrega já era aceita e congelada desde o 015; o estrito apenas passa a exigi-la.

### Limites preservados

- `POST /orders` manteve rota, contrato e compatibilidade: os dois campos novos são opcionais;
- o header de idempotência continua opcional (o campo `idempotencyKey` do corpo segue sendo a chave);
- nenhuma compensação nova foi inventada, e nenhuma existente foi removida;
- PDV não passa pelo workflow estrito: a venda de balcão não tem cotação a exigir;
- rollout canário fica a cargo de quem opera: a flag é por loja.

### Verificação

- trilha: abre a tentativa, marca cada passo, conclui com o pedido, falha com passo e motivo, não republica evento de tentativa já encerrada, engole falha de infraestrutura e **não vaza e-mail nem token** na mensagem;
- checkout: os cinco passos são marcados na ordem; falha de estoque marca `reserve`; recusa do validador marca `validate` e **não chega a mexer no estoque**;
- validador: desligado não consulta nada; ligado valida item a item; entrega sem cotação de frete recusada; retirada exige data mas não frete; item sem variação segue legado; conflito da disponibilidade propaga;
- migration reexecutada: TTL de 30 dias e flag desligada em quem ainda não escolheu — loja que já ligou **não** é revertida;
- e2e com replica set: com a flag ligada, pedido sem cotações recebe 400, com só a de entrega recebe 400, com as duas fecha e congela a promessa; cotação de outra data recebe 409;
- container: migration aplicada, 6 lojas com o estrito desligado.

### Rollout e rollback

- executar `0023-checkout-workflow` antes de subir a aplicação nova;
- ligar a flag loja a loja, só depois que a vitrine daquela loja enviar `deliveryPromiseId` e `availabilityQuoteIds`;
- rollback é desligar a flag — o caminho legado nunca saiu do lugar;
- acompanhar `checkout.failed` por passo: concentração em `validate` significa vitrine desatualizada; em `reserve`, disputa real de estoque; em `payment`, gateway.

### Dívida registrada

Quatro specs que sobem MongoDB em memória rodavam sem `jest.setTimeout`, e falhavam de forma intermitente quando a máquina estava ocupada (o padrão de 5s do Jest não cobre o boot do servidor). Passaram a declarar 60s, como os demais — isso elimina o falso negativo que aparecia na suíte completa sob carga.
