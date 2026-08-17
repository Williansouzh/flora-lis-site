# ERPNext — mapa de domínio

Escopo: doctypes e serviços de vendas, compras, estoque, clientes, POS, pricing, pagamentos e contabilidade. Path base: `/home/willian/Projects/open source stack/erpnext`.

## Catálogo e parceiros

### Item / Variant / Item Group

- **Arquivos / classes:** `erpnext/stock/doctype/item/item.py` / `Item`; `item.json`; `erpnext/setup/doctype/item_group/item_group.py` / `Item Group`.
- **Responsabilidade:** Item é master de produto/serviço/estoque; campos incluem `item_code`, item group, UOM, flags de compra/venda/estoque, serial/batch, variantes, fornecedores e taxes.
- **Relacionamentos:** child tables para attributes, barcodes, defaults, reorder, supplier/customer details e taxes; item group é hierarquia/cadastro de agrupamento.
- **Estados / invariantes:** Item tem `disabled`, end-of-life, flags `is_stock_item`, `has_variants`, serial/batch; validações explícitas incluem variant, UOM, barcode, estoque e regras de alteração.
- **Observação:** não há `Product` e `Variant` separados como em plataformas headless; o próprio Item suporta template/variant por atributos.

### Customer / Customer Group

- **Arquivos / classes:** `erpnext/selling/doctype/customer/customer.py`; `erpnext/setup/doctype/customer_group/customer_group.py`.
- **Responsabilidade:** Customer é party comercial com grupo, território, contas e dados de contato; Customer Group é classificação hierárquica.
- **Testes:** `erpnext/selling/doctype/customer/test_customer.py`, `erpnext/setup/doctype/customer_group/test_customer_group.py`.

### Supplier

- **Arquivo / classe:** `erpnext/buying/doctype/supplier/supplier.py` / Supplier.
- **Responsabilidade:** party de compra com grupo e dados relacionados à cadeia de fornecimento.
- **Observação:** Supplier é primeiro-classe no ERPNext e participa de Purchase Order, Purchase Receipt, Purchase Invoice e pricing.

## Venda e POS

### Sales Order / Sales Order Item

- **Arquivos / classes:** `erpnext/selling/doctype/sales_order/sales_order.py` / `SalesOrder`; `sales_order_item/sales_order_item.py` / `SalesOrderItem`.
- **Responsabilidade:** documento de venda com customer, company, itens, quantidades, moeda, preços, impostos, delivery/billing status e payment schedule.
- **Relacionamentos:** items são child table; serviços separados em `sales_order/services/` incluem delivery schedule, reservation, status e subcontracting; mappers geram documentos posteriores.
- **Estados:** status de faturamento/entrega e `docstatus` (draft/submitted/cancelled) participam do lifecycle.
- **Testes / eventos:** `test_sales_order.py`; hooks globais em `erpnext/hooks.py` incluem Sales Order em pre-submit validation.

### POS Invoice / Sales Invoice / Payment Entry

- **Arquivos / classes:** `accounts/doctype/pos_invoice/pos_invoice.py` / `POSInvoice`; `sales_invoice.py` / `SalesInvoice`; `payment_entry.py` / `PaymentEntry`.
- **Responsabilidade:** POSInvoice herda de SalesInvoice e adiciona pagamentos, estoque, troco, validação de cliente e loyalty; PaymentEntry liquida/relaciona pagamentos e documentos contábeis.
- **Estados / invariantes:** POS valida ao menos um modo de pagamento, valor pago, estoque, serial/batch e quantidade de retorno; `on_submit` e `on_cancel` alteram efeitos e status.
- **Eventos / testes:** `test_pos_invoice.py`, `test_pos_invoice_merge.py`, `test_payment_entry.py`; métodos `validate`, `on_submit`, `on_cancel` são lifecycle hooks do Frappe.

## Compras, estoque e logística

### Purchase Order / Purchase Receipt

- **Arquivos / classes:** `buying/doctype/purchase_order/purchase_order.py` / `PurchaseOrder`; `stock/doctype/purchase_receipt/purchase_receipt.py` / `PurchaseReceipt`.
- **Responsabilidade:** Purchase Order registra fornecedor, itens, preços, impostos, entrega e pagamento; Purchase Receipt registra recebimento e efeitos de estoque.
- **Estados / invariantes:** Purchase Order tem advance payment status; valida fornecedor, quantidades e documentos anteriores; submit/cancel atualizam documentos relacionados.
- **Testes / serviços:** `test_purchase_order.py`, `test_purchase_receipt.py`, `services/` dos doctypes.

### Warehouse / Stock Entry / Stock Ledger

- **Arquivos / classes:** `stock/doctype/warehouse/warehouse.py` / `Warehouse`; `stock/doctype/stock_entry/stock_entry.py` / `Stock Entry`; `stock/services/stock_ledger_service.py`.
- **Responsabilidade:** Warehouse é NestedSet hierárquico por empresa, com conta de inventário; Stock Entry representa receipt/issue/transfer/manufacturing; ledger services aplicam movimentos.
- **Invariantes:** Warehouse valida conta de inventário e atualiza nested set; Stock Entry possui serviços para material transfer, serial/batch, manufacturing e GL.
- **Eventos / testes:** hooks `on_submit`/`on_cancel` em `erpnext/hooks.py`; `test_stock_entry.py`, `stock/tests/`.

### Delivery Note / Shipment

- **Arquivos:** `stock/doctype/delivery_note/delivery_note.py`; `stock/doctype/shipment/shipment.py`.
- **Responsabilidade:** Delivery Note registra expedição/entrega por itens e warehouse; Shipment trata informações logísticas de transporte.
- **Estados:** delivery status e docstatus; Delivery Note está em pre-submit validation e period closing hooks.

## Pricing, discount e tax

### PricingRule / PromotionalScheme

- **Arquivos / classes:** `accounts/doctype/pricing_rule/pricing_rule.py` / `PricingRule`; `accounts/doctype/promotional_scheme/promotional_scheme.py`.
- **Responsabilidade:** PricingRule decide preço/desconto por item, item group, brand, cliente/grupo, fornecedor/grupo, quantidades, datas, warehouse e condições; pode oferecer free item.
- **Invariantes:** valida min/max qty/amount, rate versus discount, max discount, datas, recursão e campos obrigatórios; aplicação central em `apply_pricing_rule`.
- **Testes:** `test_pricing_rule.py`, `test_promotional_scheme.py`.

### Tax / Accounting

- **Arquivos:** tabelas de taxes em Sales/Purchase Invoice; `accounts/doctype/account/`, `journal_entry/`, `payment_entry/`; services `gl_composer.py` em invoices, stock e payments.
- **Responsabilidade:** impostos, contas, GL entries e fechamento contábil integram os documentos transacionais.
- **Estados / invariantes:** documentos submetidos/cancelados e period closing doctypes são controlados por hooks; não é um ledger isolado apenas de pedidos.

## Loyalty, Return/Exchange e conceitos ausentes

- **Loyalty:** `accounts/doctype/loyalty_program/` e `sales_invoice/services/loyalty.py`; POSInvoice valida/resgata pontos.
- **Return:** aparece como Sales Invoice/POS return com `return_against` e validações de quantidade; não foi identificada entidade genérica `Return` separada.
- **Exchange:** não foi identificada entidade genérica de exchange no recorte.
- **Cart/Checkout:** `shopping_cart/` existe, mas o núcleo ERP usa documentos Sales Order/Sales Invoice/POS Invoice; Cart/Checkout não são os agregados centrais observados.

## FACTS e INFERENCE

**FACT:** ERPNext modela Item, Customer, Supplier, Sales Order, Purchase Order, Warehouse, Stock Entry, Invoice e Payment Entry como doctypes com lifecycle e child tables.  
**Evidence:** arquivos/classes acima e hooks em `erpnext/hooks.py`.

**INFERENCE:** o domínio é orientado a documentos submetíveis/canceláveis e seus efeitos em estoque e contabilidade, mais do que a um agregado único de checkout.  
**Evidence:** `docstatus`, `on_submit`, `on_cancel`, `period_closing_doctypes` e os serviços `gl_composer`/ledger.
