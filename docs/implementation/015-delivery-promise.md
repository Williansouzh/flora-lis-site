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
