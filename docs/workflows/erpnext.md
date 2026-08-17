# ERPNext — workflows observados

Base: `/home/willian/Projects/open source stack/erpnext`. O workflow principal é o lifecycle documental Frappe: draft (`docstatus=0`) → submit (`1`) → cancel (`2`), combinado com status de negócio e hooks.

## Sales Order + stock reservation

**START**: Sales Order draft.  
↓ `validate()` confere cliente, datas, UOM, warehouse, drop ship, previous docs, serial delivery, coupon e reserva  
↓ auto-reserve pode ativar `reserve_stock` conforme Stock Settings  
↓ submit (`on_submit`) atualiza prevdoc, qty, schedules, credit/approval e cria Stock Reservation Entries  
↓ delivery/invoicing atualizam delivery/billing status  
↓ cancel (`on_cancel`) remove schedules, verifica next docs, cancela reservation entries e marca Cancelled  
**END**: Submitted/partially delivered/closed ou Cancelled.

- **Evidência:** `selling/doctype/sales_order/sales_order.py:219-256`, `455-508`; `services/status.py`; `services/reservation.py`.
- **Condições:** Closed não pode ser cancelado; next documents e status de linked docs podem impedir cancelamento; apenas stock items e itens elegíveis são reservados.
- **Efeitos:** `update_reserved_qty` atualiza Bin; `create_stock_reservation_entries` cria SRE; cupom incrementa usage no submit e decrementa/cancels no cancel.
- **Rollback:** não há Saga; cancelamento é operação documental compensatória e chama cancelamento das SREs. Falhas de validação impedem submit antes dos efeitos.

## Stock reservation

**START**: Sales Order item com `reserve_stock` e qty não entregue.  
↓ calcula reserved/unreserved por item/warehouse  
↓ cria `Stock Reservation Entry` para item/packed item  
↓ Bin `reserved_qty` é atualizado  
↓ entrega reduz quantidade não reservada  
↓ Sales Order cancelado ou reservation cancelada  
**END**: reserva ativa, parcialmente consumida ou cancelada.

- **Evidência:** `selling/doctype/sales_order/services/reservation.py:20-189`; `stock/doctype/stock_reservation_entry/`.
- **Idempotência:** `has_unreserved_stock` consulta SREs existentes e calcula diferença; não foi identificado um idempotency key de API.
- **Erros:** item não stock, feature desabilitada e quantidades entregues alteram/invalidam reserva; casos específicos estão nos testes de stock reservation/Sales Order.

## Purchase Order → Purchase Receipt

**START**: Purchase Order draft.  
↓ `validate()` confere supplier, schedule, itens, UOM, previous docs, minimum order qty, budget/blanket e intercompany  
↓ submit atualiza requested/ordered qty, prevdoc, blanket order e pode criar subcontracting order  
↓ Purchase Receipt recebe itens e afeta estoque  
↓ Purchase Invoice/Payment Entry liquida financeiro  
↓ cancel desfaz referências/quantidades conforme linked docs  
**END**: Ordered/partially received/closed ou Cancelled.

- **Evidência:** `buying/doctype/purchase_order/purchase_order.py:195-220`, `405-445`; `stock/doctype/purchase_receipt/`.
- **Transações:** superclasses Frappe e `ignore_linked_doctypes` protegem/organizam efeitos de ledger durante cancelamento.
- **Erros:** supplier, minimum qty, previous docs, approval/budget e UOM são validações explícitas.

## POS Invoice / payment

**START**: POS Invoice draft.  
↓ valida cliente, mode of payment, UOM, warehouse, serial/batch, return qty, stock, payment amount/full payment  
↓ submit cria efeitos de invoice, estoque, loyalty e payment ledger  
↓ pagamento completo → status Paid/Submitted conforme status service  
↓ return usa `return_against` e linhas negativas/validadas  
↓ cancel cancela efeitos, coupon usage e status  
**END**: Paid/Submitted, Return ou Cancelled.

- **Evidência:** `accounts/doctype/pos_invoice/pos_invoice.py:202-308`, `377-469`, `497-575`; tests `test_pos_invoice*.py`.
- **Condições:** ao menos um modo de pagamento; total pago é validado; retorno não aceita quantidade positiva.
- **Efeitos:** estoque pode ser atualizado quando `update_stock`; loyalty ledger é criado no submit; payments são child rows.

## Payment Entry → GL

**START**: Payment Entry draft.  
↓ `validate()` confere tipo, party, referências, contas, alocação, valores e transaction reference  
↓ submit cria/atualiza Payment Ledger/GL e reconcilia referências  
↓ cancel desfaz/reverte efeitos ledger e relações  
**END**: Submitted ou Cancelled.

- **Evidência:** `accounts/doctype/payment_entry/payment_entry.py:64`, `173-203`, `297`, `358-420`, `924-965`; `services/gl_composer.py`.
- **Rollback:** cancelamento documental/reversão contábil; não é rollback automático de todo o workflow comercial.

## Fulfillment / shipment / return

- **Fulfillment/shipment:** `Delivery Note` é o documento operacional principal; `Shipment` trata transporte. O fluxo comprovado é Sales Order → Delivery Note/Stock Ledger, condicionado a status e quantities.
- **Return:** Sales Invoice/POS Invoice usam `return_against`; Delivery Note e documentos de estoque possuem tratamento de cancel/return. Não foi encontrado um state machine genérico `Return`.
- **Eventos:** hooks Frappe em `erpnext/hooks.py` registram `validate`, `on_submit`, `on_cancel` e scheduler; efeitos são disparados por lifecycle de documento.

## Product lifecycle

**START**: Item master novo/alterado.  
↓ `validate()` verifica item type, barcode, variants, UOM, serial/batch e defaults  
↓ save/update mantém cadastro  
↓ disabled/end-of-life impede novos usos conforme validações  
**END**: ativo, desabilitado ou expirado; não há um workflow transacional único de Product.

## FACTS / INFERENCE

**FACT:** ERPNext implementa transições como lifecycle de documentos e hooks, com `validate`, `on_submit` e `on_cancel` em doctypes.  
**Evidence:** SalesOrder, PurchaseOrder, POSInvoice, PaymentEntry e `erpnext/hooks.py`.

**INFERENCE:** o cancelamento é o mecanismo de compensação mais importante do ERPNext, apoiado por ledgers e documentos vinculados, em vez de um rollback distribuído estilo workflow engine.  
**Evidence:** `on_cancel`, `ignore_linked_doctypes`, GL/Stock Ledger e cancelamento de SRE.
