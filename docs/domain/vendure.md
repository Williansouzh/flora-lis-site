# Vendure — mapa de domínio

Escopo: entidades e serviços do core Vendure, mais API, EventBus e testes. Path base: `/home/willian/Projects/open source stack/vendure`.

## Catálogo

### Product / ProductVariant

- **Arquivos / classes:** `packages/core/src/entity/product/product.entity.ts` / `Product`; `product-variant/product-variant.entity.ts` / `ProductVariant`.
- **Responsabilidade:** Product é o produto editorial; Variant é a unidade vendável com preço, tax category e estoque.
- **Relacionamentos:** Product tem variants, assets, translations, facet values/options e collections; Variant pertence a Product e relaciona preços, stock levels, stock movements, options, collections e channels.
- **Estados / invariantes:** Variant possui estratégia de inventário, `outOfStockThreshold` e flags de herança/global settings; preço e imposto são calculados conforme contexto.
- **Testes:** `packages/core/e2e/`, specs de entities e serviços de catalog.

### Category / Collection

- **Arquivos:** `packages/core/src/entity/collection/collection.entity.ts`, `collection-translation.entity.ts`, `collection-asset.entity.ts`; categorias aparecem no core de catálogo e GraphQL, devendo ser localizadas com os resolvers de product/collection.
- **Observação:** Collection é entidade explícita; o reconhecimento inicial não confirmou uma entidade `Category` com o mesmo papel universal do Saleor.

## Customer e canais

### Customer / CustomerGroup

- **Arquivos / classes:** `packages/core/src/entity/customer/customer.entity.ts` / `Customer`; `customer-group/customer-group.entity.ts` / `CustomerGroup`.
- **Responsabilidade:** Customer guarda identidade, email, endereços, pedidos e custom fields; CustomerGroup agrupa clientes.
- **Relacionamentos:** Customer many-to-many com groups e channels; one-to-many com addresses e orders; one-to-one com User.
- **Estados / invariantes:** Customer implementa `SoftDeletable`; canais restringem escopo comercial e administrativo.

### Channel

- **Arquivo / classe:** `packages/core/src/entity/channel/channel.entity.ts` / `Channel`.
- **Responsabilidade:** contexto de venda que configura moeda, idioma, tax/shipping zones, produtos, estoque, promoções, payment/shipping methods e permissões.
- **Observação arquitetural:** Channel participa das relações de ProductVariant, Customer, Order, StockLocation e Promotion; é uma dimensão transversal.

## Compra

### Order / OrderLine

- **Arquivos / classes:** `packages/core/src/entity/order/order.entity.ts` / `Order`; `order-line/order-line.entity.ts` / `OrderLine`.
- **Responsabilidade:** Order guarda linhas, customer, addresses, payments, fulfillments, promotions, currency e channel; OrderLine guarda variant, quantidade, preço, impostos e ajustes.
- **Estados:** Order possui `state`, `active` e `orderPlacedAt`, governados por OrderState/state machine; OrderLine separa quantidade atual e `orderPlacedQuantity`.
- **Invariantes:** OrderLine tem quantidade e preços capturados no contexto; `listPriceIncludesTax` registra se o preço inclui imposto; referências de fulfillment/refund/cancellation ligam efeitos pós-compra.
- **Testes / eventos:** `packages/core/src/entity/order/order.entity.spec.ts`, `packages/core/src/event-bus/events/order-event.ts`, `order-placed-event.ts`, `order-state-transition-event.ts`.

### Payment / Refund

- **Arquivos / classes:** `packages/core/src/entity/payment/payment.entity.ts` / `Payment`; `refund/refund.entity.ts` / `Refund`.
- **Responsabilidade:** Payment registra método, amount, state e transactionId; Refund registra total, método, razão, state e linhas.
- **Relacionamentos:** Payment pertence a Order e possui Refunds; Refund pertence a Payment e possui RefundLines.
- **Estados / eventos:** `PaymentState`, `RefundState` e eventos de state transition estão no EventBus.

### Fulfillment / Shipping

- **Arquivos:** `fulfillment/fulfillment.entity.ts`, `fulfillment-line/fulfillment-line.entity.ts`, `shipping-method/`, `shipping-line/`.
- **Responsabilidade:** Fulfillment guarda state, método, handler e tracking; suas lines ligam itens do pedido ao fulfillment.
- **Observação:** não há uma entidade `Return`/`Exchange` equivalente identificada no conjunto de entidades; OrderModification e referências de linha cobrem extensões/pós-venda, mas não devem ser tratados como equivalência sem investigação específica.

## Estoque, preço e promoção

### Stock / StockLocation

- **Arquivos / classes:** `stock-level/stock-level.entity.ts` / `StockLevel`; `stock-location/stock-location.entity.ts` / `StockLocation`; `stock-movement/*`.
- **Responsabilidade:** StockLevel liga ProductVariant a StockLocation e mantém `stockOnHand` e `stockAllocated`; movements representam alterações.
- **Invariante estrutural:** índice único em `(productVariantId, stockLocationId)`.

### Pricing / Promotion / Tax

- **Arquivos:** `product-variant-price/product-variant-price.entity.ts`; `promotion/promotion.entity.ts`; `tax-category/`, `tax-rate/`.
- **Responsabilidade:** preço pertence a variant/contexto; Promotion compõe conditions/actions, código, janelas e limites; TaxCategory/TaxRate modelam classificação e taxa.
- **Estados / invariantes:** Promotion tem enabled, startsAt/endsAt, usage limits e `priorityScore`; actions podem operar em item, linha, ordem ou shipping.
- **Testes / eventos:** pricing/promotion services em `packages/core/src/service/` e eventos em `packages/core/src/event-bus/events/`.

## Conceitos não identificados

- **Supplier / Purchase / POS / Accounting:** não foram identificados como entidades centrais do core Vendure.
- **Warehouse:** o nome usado pelo core é `StockLocation`; Seller existe e se relaciona ao modelo de marketplace.
- **Cart / Checkout:** o core usa sessão/active order e estratégias de order; não foi confirmada uma entidade persistente denominada `Cart` no reconhecimento.

## FACTS e INFERENCE

**FACT:** Order, Payment, Refund, Fulfillment, StockLevel e Promotion são entidades TypeORM no core e se conectam a Channel/EventBus.  
**Evidence:** arquivos indicados acima.

**INFERENCE:** Vendure usa state machines, estratégias e plugins para manter comportamento variável fora de entidades simples.  
**Evidence:** `packages/core/src/service/helpers/order-state-machine/`, `packages/core/src/config/` e `packages/core/src/event-bus/`.
