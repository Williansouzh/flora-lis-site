# 027 — Compras leves e recebimento por lote

**Natureza:** RECOMMENDATION · **Decisões:** D-023, D-027

## Objetivo e problema

Fechar reposição sem construir contabilidade: sugerir necessidade, pedir ao fornecedor e receber em lotes.

## Impacto

- **Domínio:** Procurement, Inventory.
- **Entidades:** `Supplier`, `PurchaseSuggestion`, `PurchaseOrder`, `GoodsReceipt`.
- **Banco:** novas coleções tenant-scoped; lifecycle draft/sent/partially_received/received/cancelled.
- **APIs:** admin CRUD suppliers; suggestions; PO; receive gera StockLot/Movement.
- **Eventos:** `procurement.suggested`, `purchase-order.sent|received|cancelled`, `goods.received`.

## Migration

Nenhuma; fornecedores e compras começam vazios. Restocks manuais existentes continuam.

## Riscos, dependências e testes

- **Riscos:** virar ERP, recebimento duplicado, unidade/custo divergentes.
- **Dependências:** 002, 013; 026 para forecast futuro, não obrigatório.
- **Testes:** lifecycle; partial receipt; idempotência; lot/movement atômicos; unidade/custo; cancel restrictions.

## Ordem de implementação

1. Supplier. 2. PO manual. 3. GoodsReceipt. 4. partial receipt. 5. suggestions determinísticas. Fiscal/accounting ficam fora.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist; ERPNext  
**Path:** `api/src/modules/stock`; `erpnext/buying/doctype/purchase_order`; `erpnext/stock/doctype/purchase_receipt`  
**Concept:** lacuna e referência  
**Evidence:** Floralist só tem restock manual; ERPNext separa pedido de compra e recebimento, sem que o Floralist precise copiar seu ERP.
