# 022 — Orçamentos versionados para pedidos personalizados

**Natureza:** RECOMMENDATION · **Decisões:** D-018

## Objetivo e problema

Evoluir briefing em orçamento aprovável e convertível uma única vez em composição/order.

## Impacto

- **Domínio:** Floral Design, Sales.
- **Entidades:** `CustomDesignRequest`, `Quote`, `QuoteVersion`, `CompositionTemplate`, `Order`.
- **Banco:** quotes/version append-only, status/expiry/token e `convertedOrderId` único.
- **APIs:** `/custom-orders/:id/quotes`, publish/accept/reject/convert; preservar CRUD atual.
- **Eventos:** `custom-quote.published|accepted|rejected|expired|converted`.

## Migration

Converter `quotedPrice` atual em QuoteVersion legado apenas quando presente; status original é preservado.

## Riscos, dependências e testes

- **Riscos:** conversão dupla, quote aceita após expirar, alteração de briefing.
- **Dependências:** 003, 005, 006, 017.
- **Testes:** versionamento; token; expiry; conversion idempotente; snapshot; migration.

## Ordem de implementação

1. Quote/version. 2. publish. 3. customer acceptance. 4. recipe draft. 5. conversion checkout/order.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/custom-orders/schemas/custom-order-request.schema.ts`; `custom-orders.service.ts`  
**Concept:** custom order atual  
**Evidence:** request já possui briefing, status e quotedPrice, mas não versão/aprovação/conversão formal.
