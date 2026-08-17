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

## Resultado da implementação

**FACT:** o Floralist agora possui um contrato puro, fechado e versionado para precificação.

**Project:** Floralist

**Path:** `api/src/modules/pricing/pricing.contracts.ts`; `api/src/modules/pricing/pricing.engine.ts`; `api/src/modules/pricing/pricing.service.ts`

**Concept:** PriceQuote, PriceAdjustment e PromotionPolicy

**Evidence:** `price-quote/v1` calcula exclusivamente em centavos inteiros, recebe linhas e frete, produz breakdown reconciliável e aplica apenas condições/ações discriminadas no código. A quote não contém relógio, identificador aleatório ou documento persistido, portanto a mesma entrada produz a mesma saída.

Decisões de implementação:

- `PriceAdjustment.amount` representa benefício positivo e explicita origem, alvo, tipo e prioridade;
- preço promocional de Product é um adjustment de catálogo anterior às promoções de pedido;
- percentuais usam basis points e arredondamento determinístico;
- promoções combináveis são aplicadas por prioridade decrescente e desempate pelo ID;
- havendo política `exclusive`, somente a exclusiva elegível de maior prioridade é aplicada;
- descontos são limitados ao saldo do alvo e o total nunca fica negativo;
- condições e ações desconhecidas falham fechadas, sem execução de expressões ou scripts configuráveis;
- o contrato v1 aceita somente BRL e preço efetivo menor ou igual ao preço de lista.

**FACT:** os modelos atuais de Product e Coupon possuem adaptadores explícitos para o contrato.

**Project:** Floralist

**Path:** `api/src/modules/products/product-pricing.adapter.ts`; `api/src/modules/coupons/coupon-pricing.adapter.ts`

**Concept:** anti-corruption adapters de pricing

**Evidence:** o adaptador de Product preserva `discountPrice` para produto simples e o preço final próprio da variant, aceitando identidade estável ou label legado. O adaptador de Coupon traduz `percent`, `fixed` e `free_shipping` para o conjunto fechado de ações e leva `minOrder` para a condição de valor mínimo.

**FACT:** a validação pública de cupom foi expandida sem remover o contrato anterior.

**Project:** Floralist

**Path:** `api/src/modules/coupons/coupons.service.ts`; `api/src/modules/coupons/coupons.controller.ts`; `lib/repositories/coupon.repository.api.ts`

**Concept:** breakdown incremental de promoção

**Evidence:** a resposta mantém `coupon`, `discountAmount` e `freeShipping`, acrescentando `pricingVersion` e uma lista sanitizada de `adjustments`. Expiração, limite global, mínimo, destinatário e limite por cliente continuam validados antes do cálculo.

### Limites preservados

- não foi criada coleção, migration ou CRUD genérico de PromotionPolicy;
- Coupon continua sendo a política promocional persistida desta etapa;
- o cálculo principal do checkout e do PDV não foi trocado neste incremento;
- Order ainda não persiste `pricingVersion` ou breakdown; isso pertence ao incremento 006;
- `promotion.applied|rejected` no fechamento depende da integração transacional do incremento 017;
- categoria de Coupon permanece no modelo legado, mas não foi reinterpretada sem linhas categorizadas no contexto de quote;
- não foi criado endpoint público novo nem motor de regras arbitrárias.

### Verificação

- aritmética em centavos e proteção contra inteiros inseguros;
- prioridade, desempate e exclusividade;
- mínimo de compra e frete grátis;
- arredondamento percentual e limite do desconto ao subtotal;
- replay determinístico;
- matriz de propriedade para total não negativo;
- produto simples, variant por ID/label e variant inativa;
- cupom percentual, fixo, frete grátis, expirado, esgotado e limite por cliente;
- compatibilidade da resposta pública existente.
