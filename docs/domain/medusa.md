# Medusa — mapa de domínio

Escopo: modelos e testes dos módulos `product`, `customer`, `cart`, `order`, `payment`, `inventory`, `pricing`, `promotion`, `tax` e `fulfillment`. Os caminhos são relativos a `/home/willian/Projects/open source stack/medusa`.

## Catálogo

### Product

- **Projeto / arquivo / model:** Medusa / `packages/modules/product/src/models/product.ts` / `Product`.
- **Responsabilidade:** produto vendável; título, handle, conteúdo, status, medidas, origem, códigos fiscais, `discountable`, metadata.
- **Relacionamentos:** `hasMany` `ProductVariant`; `manyToMany` tags, options e categories; `belongsTo` type e collection; imagens.
- **Estados / invariantes:** `status` usa `ProductUtils.ProductStatus` e inicia em `DRAFT`; handle tem índice único para registros não deletados; variantes/imagens são cascaded no delete.
- **Eventos / testes:** eventos são definidos fora do model, em `packages/core/utils/src/product/events.ts`; testes de módulo ficam em `packages/modules/product/integration-tests`.
- **Observação arquitetural:** o model usa DSL `model.define`, não uma classe ORM tradicional.

### ProductVariant

- **Arquivo / model:** `packages/modules/product/src/models/product-variant.ts` / `ProductVariant`.
- **Responsabilidade:** unidade comercial identificável, com SKU, barcode/EAN/UPC, opções, dimensões e política de inventário.
- **Relacionamentos:** pertence a `Product`; relaciona imagens e `ProductOptionValue`.
- **Estados / invariantes:** `allow_backorder=false`, `manage_inventory=true`, `variant_rank=0`; SKU, barcode, EAN e UPC têm índices únicos parciais.
- **Observação:** estoque e preço não ficam incorporados no variant: são providos pelos módulos `inventory` e `pricing`.

### Category / Collection

- **Arquivos / models:** `packages/modules/product/src/models/product-category.ts` / `ProductCategory`; `product-collection.ts` / `ProductCollection`.
- **Responsabilidade:** agrupamentos de catálogo. Product se relaciona com categorias por pivot e com uma collection por relação `belongsTo`.
- **Estados / invariantes:** não foram aprofundados neste reconhecimento; índices e regras específicas devem ser estudados nos arquivos dos models e testes de product.

## Cliente e compra

### Customer / Customer Group

- **Arquivos / models:** `packages/modules/customer/src/models/customer.ts` / `Customer`; `customer-group.ts` / `CustomerGroup`; `customer-group-customer.ts` / pivot.
- **Responsabilidade:** identidade comercial, dados de contato e associação a grupos.
- **Relacionamentos:** customer possui endereços e associações com customer groups; o módulo é acessado por `customer-module.ts`.
- **Estados / invariantes:** não há estado de lifecycle identificado no trecho inicial; testes de integração estão em `packages/modules/customer/integration-tests`.

### Cart

- **Arquivo / model:** `packages/modules/cart/src/models/cart.ts` / `Cart`.
- **Responsabilidade:** composição pré-pedido, com região, cliente, sales channel, moeda, locale, endereços, itens, créditos e frete.
- **Relacionamentos:** `hasMany` line items, credit lines e shipping methods; contém totais calculados de itens, descontos, impostos, gift cards e frete.
- **Estados / invariantes:** `completed_at` registra conversão para pedido; totais são campos computed e separados em valores originais e após ajustes.

### Order / Order Item

- **Arquivos / models:** `packages/modules/order/src/models/order.ts` / `Order`; `order-item.ts` / `OrderItem`; `line-item.ts` / `OrderLineItem`.
- **Responsabilidade:** pedido persistido e suas quantidades/preços; inclui endereços, resumo, itens, shipping methods, transactions, credit lines e returns.
- **Estados / invariantes:** `status` inicia em `OrderStatus.PENDING`; `version` inicia em 1; `display_id` é autoincrementado; `custom_display_id` é único entre não deletados.
- **OrderItem:** guarda quantidade, preço unitário e contadores de fulfilled, delivered, shipped, returns requested/received/dismissed e written off.
- **Eventos / testes:** ações de pós-venda ficam em `packages/modules/order/src/services/actions`; workflows em `packages/core/core-flows/src/order`; testes em `packages/modules/order/src/services/__tests__` e integration-tests.
- **Observação:** o pedido referencia módulos por IDs (`customer_id`, `region_id`, `sales_channel_id`), enquanto relações locais do módulo order são modeladas no próprio módulo.

## Pagamento e pós-venda

### Payment / Refund

- **Arquivos / models:** `packages/modules/payment/src/models/payment.ts` / `Payment`; `refund.ts` / `Refund`; `capture.ts`, `payment-session.ts`, `payment-collection.ts`.
- **Responsabilidade:** payment registra valor, moeda, provider, dados e timestamps de captura/cancelamento; refund e capture são entidades filhas.
- **Relacionamentos:** payment pertence a payment collection/session e possui refunds/captures; payment provider é abstraído por `payment-provider.ts`.
- **Estados / invariantes:** `Payment` tem TODO explícito indicando possível substituição por `PaymentSession`; isso é uma decisão em evolução. Testes em `packages/modules/payment/integration-tests`.

### Pricing / Promotion / Discount

- **Arquivos / models:** `packages/modules/pricing/src/models/price.ts`, `price-set.ts`, `price-list.ts`, `price-rule.ts`; `packages/modules/promotion/src/models/promotion.ts`, `promotion-rule.ts`, `application-method.ts`.
- **Responsabilidade:** pricing mantém preços, listas e regras; promotion mantém código/automaticidade, tipo, status, limites de uso e regras de aplicação.
- **Estados / invariantes:** price list inicia em `DRAFT`; promotion inicia em `DRAFT`, possui `used`, `limit` e código único; application method separa como o desconto é aplicado.
- **Testes:** `packages/modules/pricing/integration-tests/__tests__/services/pricing-module`; `packages/modules/promotion/integration-tests/__tests__/services/promotion-module`.

### Tax / Shipping / Fulfillment

- **Arquivos / models:** `packages/modules/tax/src/models/tax-region.ts`, `tax-rate.ts`, `tax-rate-rule.ts`; `packages/modules/fulfillment/src/models/fulfillment.ts`, `shipping-option.ts`, `service-zone.ts`, `fulfillment-provider.ts`.
- **Responsabilidade:** tax separa região, taxa, regra e provider; fulfillment separa fulfillment, item, opção, zona, profile e provider.
- **Relacionamentos:** shipping options pertencem a estruturas de fulfillment; providers são contratos de integração.
- **Observação:** não há uma entidade `Shipping` única; frete aparece como opção/método, zona e fulfillment.

## Inventory, stock e conceitos ausentes

- **Inventory:** `packages/modules/inventory/src/models/inventory-item.ts`, `inventory-level.ts`, `reservation-item.ts`; representa SKU inventariável, níveis e reservas.
- **Stock location / warehouse:** `packages/modules/stock-location/src/models/stock-location.ts`; o nome usado é `StockLocation`, não `Warehouse`.
- **Supplier / Purchase / POS / Accounting:** não foram identificados como módulos de domínio de primeira classe no recorte do monorepo. O reconhecimento encontrou commerce, pricing, payment, inventory e fulfillment, mas não entidades equivalentes próprias.
- **Return / Exchange:** existem como models `return.ts`, `return-item.ts`, `exchange.ts`, `exchange-item.ts` no módulo order, além de actions e workflows de pós-venda.

## FACTS e INFERENCE

**FACT:** Medusa separa catálogo, customer, pricing, promotion, order, payment, inventory e fulfillment em módulos e models próprios.  
**Evidence:** os caminhos acima e os `integration-tests` por módulo.

**INFERENCE:** as fronteiras modulares permitem que os fluxos de pedido coordenem capacidades sem concentrar todas as entidades num único pacote.  
**Evidence:** `packages/core/core-flows`, contratos em `packages/core/types` e módulos separados.
