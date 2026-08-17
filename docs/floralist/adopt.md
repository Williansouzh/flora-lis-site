# ADOPT — padrões que o Floralist deve incorporar

## Convenção

- **FACT:** comprovado no código pesquisado ou no Floralist.
- **INFERENCE:** interpretação sustentada pelas evidências.
- **RECOMMENDATION:** decisão proposta para o Floralist.

## Decisões

| Capability | RECOMMENDATION | Resultado esperado |
|---|---|---|
| Product/Variant | **ADOPT** identidade estável para `SellableVariant`, com SKU e política de estoque próprias | preço, reserva e histórico deixam de depender do rótulo embutido |
| Order | **ADOPT** snapshots imutáveis de item, preço, custo, receita e promessa de entrega | pedido histórico continua explicável após mudanças no catálogo |
| Lifecycle | **ADOPT** eixos de estado independentes para pedido, pagamento, produção e fulfillment | evita um status único tentando representar quatro processos |
| Payment | **ADOPT** `PaymentIntent`, `PaymentTransaction` e `Refund` auditáveis e idempotentes | PIX/gateway deixam de ser apenas flags no pedido |
| Inventory | **ADOPT** ledger de movimentos, lotes e reservas como fatos de estoque | saldo pode ser reconciliado e concorrência fica explícita |
| Checkout | **ADOPT** workflow por etapas, com idempotência e compensação | falhas parciais entre preço, estoque, pagamento e pedido são controláveis |
| Events | **ADOPT** escrita atômica de estado + outbox e inbox para callbacks | nenhum efeito externo depende de publicação em memória |
| Returns | **ADOPT** resoluções append-only e reversões, sem reescrever a venda original | auditoria financeira, fiscal e de estoque preservada |
| Multi-tenancy | **ADOPT** `tenantId` obrigatório como boundary de segurança | channel, filial e ponto de estoque permanecem subordinados ao tenant |
| Permissions | **ADOPT** autorização declarativa por capability e ação | políticas testáveis e auditáveis sem espalhar condicionais |
| Notifications | **ADOPT** tentativas persistidas, templates versionados e idempotência | e-mail/WhatsApp deixam de ser efeitos opacos |
| Analytics | **ADOPT** eventos com taxonomia e projections; nunca consultar agregados críticos diretamente para dashboards | métricas reproduzíveis sem acoplar leitura à escrita |

## Motivos e limites

**FACT:** Medusa usa workflows/steps compensáveis; Vendure usa máquinas separadas para Order, Payment, Fulfillment e Refund; Saleor preserva snapshots e eventos financeiros idempotentes; ERPNext usa documentos submetidos/cancelados e ledgers.

**INFERENCE:** esses padrões convergem na separação entre intenção comercial, fato financeiro, compromisso de estoque e execução logística.

**RECOMMENDATION:** adotar a convergência, não as implementações de framework. O Floralist deve continuar NestJS/Mongoose e usar repositories, CAS, transactions e outbox já existentes.

## Evidências de código

**Project:** Medusa  
**Path:** `packages/core/core-flows/src/cart/workflows/complete-cart.ts`; `packages/core/core-flows/src/order/steps/create-orders.ts`  
**Concept:** workflow compensável  
**Evidence:** checkout é composto por steps e a criação de pedidos possui compensação.

**Project:** Vendure  
**Path:** `packages/core/src/service/helpers/*-state-machine`; `packages/core/src/config/{order,payment,fulfillment,refund}`  
**Concept:** lifecycle explícito  
**Evidence:** quatro máquinas de estado independentes com transições e hooks.

**Project:** Saleor  
**Path:** `saleor/order/models.py`; `saleor/payment/models.py:206-269`  
**Concept:** snapshot e idempotência financeira  
**Evidence:** OrderLine congela dados comerciais e TransactionEvent possui constraint por transaction/idempotency key.

**Project:** ERPNext  
**Path:** `erpnext/stock/services/stock_ledger_service.py`; doctypes com `on_submit`/`on_cancel`  
**Concept:** ledger e reversão documental  
**Evidence:** estoque e contabilidade são efeitos auditáveis, revertidos por lifecycle documental.

**Project:** Floralist  
**Path:** `api/src/modules/orders/schemas/order.schema.ts`; `api/src/modules/stock/schemas`; `api/src/modules/outbox`; `api/src/common/tenant-scope.plugin.ts`  
**Concept:** base já implementada  
**Evidence:** pedido já separa status de pagamento/refund, preserva snapshots e resoluções; estoque já tem lote/movimento; existe outbox e escopo de tenant.
