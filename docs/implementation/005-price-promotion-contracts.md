# 005 — Contratos de preço e promoção

**Natureza:** RECOMMENDATION · **Decisões:** D-020

## Objetivo e problema

Centralizar cálculo explicável sem criar motor arbitrário. Hoje preço/discountPrice, coupons e descontos de pedido estão distribuídos.

## Impacto

- **Domínio:** Pricing/Promotion.
- **Entidades:** `PriceQuote`, `PriceAdjustment`, `PromotionPolicy`; Coupon existente permanece.
- **Banco:** inicialmente nenhum novo banco obrigatório; acrescentar `pricingVersion` e breakdown somente aos snapshots futuros.
- **APIs:** serviço interno de quote; estender validação de cupom para devolver adjustments; nenhum endpoint público novo na primeira entrega.
- **Eventos:** `pricing.quoted` apenas se necessário para diagnóstico; `promotion.applied|rejected` no fechamento do pedido.

## Migration

Nenhuma. Pedidos legados mantêm subtotal/discount/total sem breakdown novo.

## Riscos, dependências e testes

- **Riscos:** arredondamento, stacking divergente, exposição de regra interna.
- **Dependências:** 001 para preço por variant.
- **Testes:** centavos; prioridade/stacking; cupom expirado/limite; replay determinístico; property tests de total não negativo.

## Ordem de implementação

1. contrato puro. 2. adaptador do Product/Coupon atual. 3. breakdown. 4. integrar checkout em tarefa 017.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/products/schemas/product.schema.ts`; `api/src/modules/coupons`; `api/src/modules/orders/checkout.service.ts`  
**Concept:** pricing atual  
**Evidence:** preço/discountPrice vivem em Product/variant e coupon é capability separada usada no checkout.
