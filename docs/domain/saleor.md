# Saleor — mapa de domínio

Escopo: apps Django e GraphQL dos domínios de catálogo, cliente, checkout, order, payment, warehouse, pricing/discount, tax e shipping. Path base: `/home/willian/Projects/open source stack/saleor`.

## Catálogo

### Category / Product / Variant / Collection

- **Arquivos / models:** `saleor/product/models.py`: `Category` (linha 57), `ProductType` (127), `Product` (176), `ProductVariant` (350), `ProductVariantChannelListing` (479), `CollectionProduct` (623), `Collection` (638).
- **Responsabilidades:** Category é árvore MPTT e SEO; Product pertence a ProductType e pode ter category/default variant; Variant é a unidade com SKU e inventário; Collection é agrupamento many-to-many com ordem via `CollectionProduct`.
- **Relacionamentos:** Product tem variantes e categoria; Variant pertence a Product e tem listings por Channel; Collection relaciona Products por tabela intermediária.
- **Estados / invariantes:** Variant tem `track_inventory`, preorder e limite por cliente; `ProductVariantChannelListing` exige combinação única `(variant, channel)` e mantém moeda/preço/discounted price.
- **Regras observáveis:** `ProductVariant.get_price()` usa preço do channel listing e regras de promoção; `is_preorder_active()` depende de flag e data.
- **Testes / API:** `saleor/product/tests/`, `saleor/graphql/product/` e schemas/mutations por produto.

## Cliente e checkout

### Customer / Customer Group

- **Model real:** não há classe `Customer` separada no trecho de `saleor/account/models.py`; o cliente é modelado pelo `User` customer-facing, endereços e `CustomerType`.
- **Arquivos:** `saleor/account/models.py`: `Address` (63), `CustomerType` (144), `User` e `CustomerEvent` (392); GraphQL em `saleor/graphql/account/`.
- **Responsabilidade:** User representa identidade; CustomerType agrupa perfis de cliente e permissões/atributos; Address é entidade reutilizável.
- **Relacionamentos:** User tem customer type, endereços, pedidos e endereços default; Checkout e Order referenciam user/address.
- **Observação:** `Customer Group` não aparece com esse nome; `CustomerType` é o conceito estrutural mais próximo, sem assumir equivalência semântica.

### Checkout / CheckoutLine

- **Arquivos / models:** `saleor/checkout/models.py`: `Checkout` (110), `CheckoutLine` (434), `CheckoutDelivery` (38).
- **Responsabilidade:** checkout mantém token, channel, endereços, shipping method, collection point, moeda e linhas antes da criação do pedido.
- **Relacionamentos:** Checkout pertence a Channel, relaciona user, addresses, shipping, delivery e payments; CheckoutLine referencia ProductVariant e quantidade.
- **Estados / invariantes:** problemas explícitos em `saleor/checkout/problems.py` incluem estoque insuficiente, variante indisponível e método de entrega stale/invalid; error codes registram falhas de criação/transformação.
- **API / testes:** `saleor/graphql/checkout/`, `saleor/checkout/tests/` e `saleor/graphql/checkout/tests/`.

## Order, fulfillment e financeiro

### Order / OrderLine

- **Arquivos / models:** `saleor/order/models.py`: `Order` (109), `OrderLine` (542).
- **Responsabilidade:** Order é o registro persistido após checkout; OrderLine conserva variant, nomes/SKU, flags de shipping/gift, quantidade, preço net/gross e descontos.
- **Estados:** Order tem `status`, `authorize_status` e `charge_status` independentes; enums estão em `saleor/order/__init__.py`.
- **Invariantes:** `OrderLine.quantity >= 1`; `quantity_fulfilled >= 0`; Order guarda snapshots de nomes, SKU, tipo e preços, reduzindo dependência do catálogo atual.
- **Relacionamentos:** user, endereços, shipping method, collection point, lines, payments, fulfillments, events e granted refunds.
- **Eventos / testes:** `OrderEvent` (868), `saleor/order/events.py`, `saleor/order/tasks.py`, `saleor/order/tests/` e GraphQL order tests.

### Payment / Transaction / Refund

- **Arquivos:** `saleor/payment/models.py`: `Payment` (273), `Transaction` (461), `TransactionEvent` (206); `saleor/order/models.py`: `OrderGrantedRefund` (915) e lines (967).
- **Responsabilidade:** Payment liga método/gateway a checkout/order; Transaction e TransactionEvent registram ações/efeitos; granted refund registra autorização de reembolso ligada ao order.
- **Estados / invariantes:** Payment mantém charge status e captured amount; TransactionEvent tem idempotência por `(transaction_id, idempotency_key)`; múltiplos métodos e transações são suportados por pedido.
- **Eventos / testes:** enums e eventos em `saleor/payment/__init__.py`, `payment/transaction_item_calculations.py`, `payment/events.py` quando aplicável; testes em `saleor/payment/tests/` e GraphQL payment tests.

### Fulfillment / Shipping / Warehouse / Stock

- **Arquivos:** `saleor/order/models.py`: `Fulfillment` (751), `FulfillmentLine` (831); `saleor/shipping/models.py`: ShippingZone/ShippingMethod; `saleor/warehouse/models.py`: Warehouse/Stock.
- **Responsabilidade:** Fulfillment agrupa linhas entregues e status/tracking; FulfillmentLine liga quantidade a OrderLine e Stock; Warehouse/Stock representam localização e disponibilidade.
- **Estados / invariantes:** Fulfillment inicia `FULFILLED` no model observado e não pode ser editado quando `CANCELED`; linha possui quantidade positiva/stock opcional.
- **Observação:** `Warehouse` é o conceito explícito; não foi identificado um model chamado `StockLocation`.

## Pricing, promotion, tax e conceitos ausentes

- **Pricing/discount:** `saleor/discount/models.py` contém vouchers, promotion rules e `CheckoutLineDiscount`; preço por canal fica em `ProductVariantChannelListing`.
- **Tax:** `saleor/tax/models.py` contém `TaxClass`, `TaxClassCountryRate`, `TaxConfiguration` e configuração por país.
- **Return / Exchange:** não foram identificados models de primeira classe `Return` ou `Exchange` no recorte; há fulfillment/refund e eventos de order.
- **Supplier / Purchase / POS / Accounting:** não foram identificados como domínios principais do Saleor neste reconhecimento. Há invoice, payment e tax, mas não um ERP de compras/contabilidade geral.

## FACTS e INFERENCE

**FACT:** Saleor separa status de fulfillment, autorização e cobrança no Order, e mantém eventos/transações em modelos próprios.  
**Evidence:** `saleor/order/models.py:117-130`, `751-880`; `saleor/payment/models.py`.

**INFERENCE:** o modelo favorece reconstrução histórica do pedido por snapshots, linhas e eventos, em vez de depender apenas do estado atual do catálogo.  
**Evidence:** campos denormalizados de `OrderLine` em `saleor/order/models.py:559-619`.
