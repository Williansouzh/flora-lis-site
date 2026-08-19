# 015 — Promessa de entrega versionada

**Natureza:** RECOMMENDATION · **Decisões:** D-016, D-017

## Objetivo e problema

Transformar data/taxa/turno calculados em `DeliveryPromise` verificável e congelável no Order.

## Impacto

- **Domínio:** Fulfillment, Sales.
- **Entidades:** `DeliveryPromise`, `DeliveryZone`, `DeliverySlot`.
- **Banco:** coleção curta/TTL para promises; snapshot completo no Order após checkout.
- **APIs:** `POST /delivery-promises/quote`; resposta inclui promiseId, fee, window, expiresAt e reasons.
- **Eventos:** `delivery.promise.quoted|accepted|expired`.

## Migration

Pedidos antigos recebem leitura adaptada a partir de deliveryDate/window/fee, sem documento Promise retroativo.

## Riscos, dependências e testes

- **Riscos:** tarifa muda entre quote/checkout, CEP ambíguo, promise expirada aceita.
- **Dependências:** 014 e delivery-zones.
- **Testes:** TTL/expiração; snapshot; zone overlap; fee; tenant/timezone; replay.

## Ordem de implementação

1. contrato. 2. adaptador de zona. 3. slot/capacidade. 4. persistir quote. 5. snapshot no Order via 017.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/delivery-zones/delivery-zones.service.ts`; `api/src/modules/orders/schemas/order.schema.ts`  
**Concept:** quote e snapshot atuais  
**Evidence:** zona calcula taxa e Order congela data/janela/taxa, mas sem identidade/expiração de promessa.

## Resultado da implementação

**FACT:** a entrega passou a ser cotada com identidade, motivo e prazo.

**Project:** Floralist

**Path:** `api/src/modules/delivery-capacity/schemas/delivery-promise.schema.ts`; `api/src/modules/delivery-capacity/delivery-promise.service.ts`

**Concept:** `delivery-promise/v1`

**Evidence:** `POST /delivery-promises/quote` devolve `promiseId`, taxa, data, janela, disponibilidade, `expiresAt` e os **motivos** (`zone_matched`, `zone_default_fee`, `pickup_no_fee`, `capacity_unlimited|limited|full`, `date_blocked`, `window_closed`). A cotação vale 30 minutos e o documento expira por TTL em 24 horas — cotação sem prazo viraria promessa que a loja não fez.

Decisões de implementação:

- a promessa reúne as duas fontes que já existiam separadas: taxa da zona (ou taxa padrão da loja) e capacidade da janela (incremento 014);
- os motivos existem para explicar uma taxa ou uma recusa sem reconstruir o cálculo de cabeça;
- o documento é **descartável**: o que vira compromisso é o snapshot congelado no pedido;
- retirada não consulta zona nem capacidade de entrega: cota zero com motivo próprio.

**FACT:** a taxa cotada é a taxa cobrada, e fica congelada no pedido.

**Project:** Floralist

**Path:** `api/src/modules/orders/checkout.service.ts`; `api/src/modules/orders/schemas/order.schema.ts`

**Concept:** aceitação e snapshot

**Evidence:** com `deliveryPromiseId` no checkout, a taxa do pedido é a da cotação (a zona não é consultada de novo) e o pedido guarda `promiseSnapshot` com promessa, zona, taxa, data e janela, além de `promiseSnapshotVersion`. A aceitação é escrita condicional em `quoted` dentro da transação do pedido: **a mesma cotação não gera dois pedidos**, e cotação vencida ou que não corresponde à forma/data/janela é recusada.

- sem `deliveryPromiseId` o checkout segue exatamente como antes, com a taxa calculada da zona — a promessa é opcional aqui e vira obrigatória no incremento 017;
- a leitura da cotação acontece antes da transação (para compor o preço) e a aceitação dentro dela (para ser atômica com o pedido);
- promessa vencida é marcada como `expired` e publica o evento antes de recusar.

**FACT:** pedido antigo não ganha promessa retroativa.

**Project:** Floralist

**Path:** `api/src/database/migrations/0021-delivery-promise.ts`

**Concept:** leitura adaptada

**Evidence:** a migration cria apenas índices e o TTL. Pedido anterior continua legível pelo que já congelou (`deliveryDate`, `deliveryTimeWindow`, `deliveryFee`) e sem `promiseSnapshotVersion` — fabricar um documento de cotação para o passado seria inventar uma promessa que a loja nunca fez.

### Limites preservados

- a promessa não reserva vaga: quem reserva é o checkout, com a capacidade do incremento 014;
- não há promessa por item nem por composição — é o incremento 016 (disponibilidade material);
- a vitrine ainda não consome o endpoint de cotação;
- pedido sem promessa continua válido; tornar obrigatória é o incremento 017.

### Verificação

- serviço: cotação por zona, taxa padrão sem zona, retirada sem taxa, indisponibilidade por blackout/prazo/lotação, janela sem regra como ilimitada, data inválida e entrega sem CEP recusadas;
- aceitação: snapshot congelado, cotação vencida expira/publica/recusa, divergência de forma/data/janela recusada, mesma cotação não gera dois pedidos, cotação inexistente recusada;
- checkout: com promessa a zona não é consultada e a taxa cotada é persistida; sem promessa nada muda;
- migration reexecutada, TTL de 24h e nenhum documento retroativo;
- e2e com replica set: cotação → pedido com a mesma taxa → snapshot no pedido → segunda tentativa com a mesma cotação recebe 409; cotação de outra janela é recusada;
- container: `POST /delivery-promises/quote` responde público com motivos e prazo.

### Rollout e rollback

- executar `0021-delivery-promise` antes de subir a aplicação nova;
- o campo `deliveryPromiseId` é opcional: vitrines antigas continuam fechando pedido sem cotação;
- rollback da aplicação preserva os snapshots já congelados nos pedidos — eles não dependem da coleção de cotações, que é descartável;
- acompanhar `delivery.promise.quoted|accepted|expired` para dimensionar a validade de 30 minutos antes de exigir promessa no 017.
