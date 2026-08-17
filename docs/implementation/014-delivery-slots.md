# 014 — Slots, capacidade, cutoff e blackout

**Natureza:** RECOMMENDATION · **Decisões:** D-017

## Objetivo e problema

Impedir overbooking de montagem/entrega, especialmente em datas comemorativas.

## Impacto

- **Domínio:** Fulfillment.
- **Entidades:** `DeliveryCapacityRule`, `DeliverySlot`, `SlotReservation`.
- **Banco:** novas coleções tenant/zone/date/window, capacity/reserved/version; regras recorrentes e overrides.
- **APIs:** admin CRUD `/delivery-capacity`; storefront `GET /delivery-slots?date=&zipCode=`.
- **Eventos:** `delivery.slot.reserved|released|capacity-changed`, `delivery.blackout.created`.

## Migration

Criar regras default “unlimited” para preservar comportamento; exigir configuração somente por feature flag.

## Riscos, dependências e testes

- **Riscos:** timezone, DST, capacidade negativa, regra sobreposta.
- **Dependências:** delivery-zones existente; 007 para CAS padrão.
- **Testes:** timezone do tenant; cutoff; blackout; concorrência; overlap; fallback legado.

## Ordem de implementação

1. regras/calendário. 2. query slots. 3. reserva CAS. 4. admin. 5. feature flag por tenant.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/delivery-zones`; `api/src/modules/orders/schemas/order.schema.ts`  
**Concept:** entrega atual  
**Evidence:** existem zona, deliveryDate e janela; não há capacidade persistida observada.
