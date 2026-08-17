# Padrões de domínio comuns

Este documento compara apenas padrões observados nos quatro projetos. Não contém recomendação final para o Floralist.

## Product e Variant

| Projeto | Modelo observado |
|---|---|
| Medusa | `Product` possui `ProductVariant`; categorias/collections são relações do módulo de catálogo. |
| Saleor | `Product` pertence a `ProductType`, tem `ProductVariant`, `Category`, `Collection` e listings por Channel. |
| Vendure | `Product` e `ProductVariant` são entidades do core; Variant concentra preço, tax category e relações de stock. |
| ERPNext | `Item` acumula produto, estoque e configuração de variant por atributos; não há separação equivalente obrigatória. |

**INFERENCE:** Product tende a ser uma identidade editorial/catalogal e Variant a unidade comercial/estoque, exceto no ERPNext onde o Item é um documento master mais abrangente.  
**Evidence:** models citados nos mapas individuais.

## Customer, grupo e contexto

- Medusa possui `Customer` e `CustomerGroup` no módulo customer.
- Saleor usa User/customer-facing e `CustomerType`; não foi identificado `CustomerGroup` com esse nome.
- Vendure possui Customer, CustomerGroup e Channel como relações explícitas.
- ERPNext possui Customer e Customer Group como doctypes, além de Supplier Group.

**FACT:** Channel em Saleor/Vendure e Sales Channel em Medusa aparecem ligados a preços, moeda, catálogo, estoque ou pedido.  
**Evidence:** `saleor/checkout/models.py`, `saleor/product/models.py`, `vendure/packages/core/src/entity/channel/channel.entity.ts`, `medusa/packages/modules/*`.

## Cart, Checkout, Order

- Medusa separa Cart e Order; Cart tem `completed_at`, totais calculados e itens, enquanto Order possui status, version, transactions, returns e shipping.
- Saleor separa Checkout/CheckoutLine de Order/OrderLine; problemas de checkout são objetos explícitos e Order mantém snapshots de linha.
- Vendure usa Order ativo e estratégias/state machine; uma entidade Cart autônoma não foi confirmada no reconhecimento.
- ERPNext prioriza Sales Order, Sales Invoice e POS Invoice; Cart/Checkout não são o eixo documental principal.

**INFERENCE:** os projetos headless tratam checkout como fase anterior ao pedido, enquanto ERPNext trata venda como documento submetível e integrado ao backoffice.  
**Evidence:** arquivos de Cart/Checkout/Order do Medusa e Saleor; Order state do Vendure; doctypes e hooks do ERPNext.

## Pagamento, refund e eventos financeiros

- Medusa separa Payment, PaymentSession, PaymentCollection, Capture e Refund.
- Saleor separa Payment, Transaction, TransactionEvent e granted refund; usa idempotency key em eventos de transação.
- Vendure possui Payment e Refund ligados a Order e eventos de transição.
- ERPNext usa Payment Entry e pagamentos em invoice/POS, com efeitos em contas/GL e lifecycle documental.

**FACT:** nenhum dos quatro modelos apresentados reduz toda a realidade de pagamento a um único booleano de “pago”.  
**Evidence:** entidades, estados e eventos financeiros listados acima.

## Estoque, stock location e warehouse

- Medusa usa InventoryItem, InventoryLevel, ReservationItem e StockLocation.
- Saleor usa Warehouse/Stock e FulfillmentLine ligada a Stock.
- Vendure usa StockLevel com unicidade por ProductVariant + StockLocation, além de StockMovement.
- ERPNext usa Warehouse hierárquico, Stock Entry e ledger/bin services.

**INFERENCE:** “disponível” é separado de uma simples quantidade de catálogo em todos os modelos examinados, embora cada projeto use nomes e granularidades diferentes.  
**Evidence:** reservation/level/stock/ledger models citados.

## Pricing, promotion, discount e tax

- Medusa separa pricing e promotion em módulos, com PriceList/PriceRule e Promotion/ApplicationMethod.
- Saleor coloca preço base/discounted no channel listing e regras em discount/promotion; tax é app separado.
- Vendure usa ProductVariantPrice, Promotion com conditions/actions e TaxCategory/TaxRate.
- ERPNext usa PricingRule/PromotionalScheme e tabelas de taxes embutidas nos documentos de venda/compra.

**INFERENCE:** pricing é frequentemente contextual (channel/region/customer/quantity), enquanto tax é aplicado no cálculo e também persistido/snapshotado em linhas ou documentos.  
**Evidence:** ProductVariantChannelListing, OrderLine tax lines, Promotion models e ERPNext pricing/tax fields.

## Fulfillment, return e exchange

- Medusa possui Fulfillment e entidades de Return/Exchange no módulo Order, com actions/workflows de pós-venda.
- Saleor possui Fulfillment/FulfillmentLine e refunds/granted refunds; Return/Exchange não apareceram como entidades de primeira classe no recorte.
- Vendure possui Fulfillment, Refund e OrderModification/line references; Return/Exchange não foram confirmados como entidades centrais.
- ERPNext usa Delivery Note, returns contra invoice e documentos de estoque; não foi identificada entidade genérica Exchange.

## Supplier, Purchase, POS e Accounting

| Projeto | Supplier | Purchase | POS | Accounting |
|---|---|---|---|---|
| Medusa | Não identificado como módulo core | Não identificado | Não identificado | Não identificado como domínio core |
| Saleor | Não identificado | Não identificado | Não identificado como POS central | Invoice/payment/tax, sem ERP geral identificado |
| Vendure | Seller existe; Supplier não confirmado | Não identificado | Não identificado | Não identificado |
| ERPNext | Supplier | Purchase Order/Receipt/Invoice | POSInvoice | Account, GL, Payment Entry, period closing |

**FACT:** ERPNext é o único dos quatro com Supplier, Purchase, POS e Accounting como partes explícitas do conjunto de doctypes reconhecido.  
**Evidence:** `erpnext/buying`, `erpnext/accounts`, `erpnext/stock`, `erpnext/hooks.py`.

## Padrões arquiteturais de domínio

1. **Módulos por capacidade:** Medusa separa models/services por módulo; Saleor separa Django apps; Vendure centraliza entidades e services em core; ERPNext separa módulos e doctypes.
2. **Estado explícito:** Medusa usa enums/status; Saleor usa múltiplos status no Order; Vendure usa state machines; ERPNext usa `docstatus` mais status de negócio.
3. **Snapshot histórico:** Saleor OrderLine e Vendure OrderLine preservam nomes/preços/contexto; ERPNext preserva documento submetido; Medusa mantém versão/summary e entidades de transação.
4. **Extensibilidade:** Medusa providers/workflows, Saleor apps/webhooks, Vendure strategies/plugins/EventBus e ERPNext hooks/controllers/services.

Esses quatro itens são descrições comparativas do código observado, não recomendações.
