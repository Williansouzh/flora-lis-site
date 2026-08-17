# ERPNext

## FACTS

### O domínio é documental e transacional

**Project:** ERPNext  
**Path:** `/home/willian/Projects/open source stack/erpnext/erpnext/selling/doctype/sales_order/sales_order.py:20-30`, `40-120`  
**Concept:** entidades e regras de negócio  
**Evidence:** `SalesOrder` herda de `SellingController`, importa serviços de entrega, reserva de estoque, status e subcontracting, e possui campos de cliente, itens, totais, impostos, entrega, faturamento e pontos de fidelidade.

### Eventos de documento centralizam validações e efeitos

**Project:** ERPNext  
**Path:** `/home/willian/Projects/open source stack/erpnext/erpnext/hooks.py:339-388`  
**Concept:** workflow  
**Evidence:** `pre_submit_validation_doctypes` inclui Sales Invoice, Delivery Note, Purchase Receipt e Sales Order; `doc_events` registra validações globais e ações de `on_submit`/`on_cancel` para documentos como Stock Entry.

### Há automações agendadas para manutenção operacional

**Project:** ERPNext  
**Path:** `/home/willian/Projects/open source stack/erpnext/erpnext/hooks.py:497-527`  
**Concept:** jobs  
**Evidence:** o hook diário agenda atualização de status de invoices, criação de fiscal year, tarefas vencidas, manutenção de estoque, reavaliação cambial, ledger health checks, assinaturas e outras rotinas.

### O modelo cobre estoque, financeiro, compras e vendas

**Project:** ERPNext  
**Path:** `/home/willian/Projects/open source stack/erpnext/erpnext/hooks.py:81-104`, `339-358`  
**Concept:** domínio ERP  
**Evidence:** o código lista Warehouse, Customer, Item e grupos como masters; e lista Sales Invoice, Payment Entry, Delivery Note, Stock Entry e Purchase Receipt como documentos sujeitos a fechamento de período.

## INFERENCE

**Project:** ERPNext  
**Path:** hooks e SalesOrder acima  
**Concept:** trade-off documental  
**Evidence:** o vínculo entre documentos, submissão/cancelamento, validações e fechamento de período favorece auditabilidade e reconciliação, mas é mais pesado que um modelo de checkout direto. Esse custo parece adequado quando o objetivo é fiscal/financeiro completo.

## RECOMMENDATION para o Floralist

**Project:** Floralist  
**Path:** `api/src/database/migrations`, `app/api/cash-sessions` e módulos financeiros  
**Concept:** trilha operacional  
**Evidence:** adotar documentos mínimos para venda, pagamento, movimento de caixa e ajuste de estoque, com estados de submissão/cancelamento e motivos auditáveis. Evoluir para rotinas agendadas apenas para tarefas comprovadamente assíncronas, como conciliação e alertas.
