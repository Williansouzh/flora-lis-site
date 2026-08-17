# ADAPT — padrões que exigem tradução para floriculturas

## Convenção

FACT é evidência; INFERENCE é interpretação; RECOMMENDATION é decisão para o Floralist.

## Decisões

| Capability | RECOMMENDATION | Adaptação necessária |
|---|---|---|
| Catalog | **ADAPT** Category/Collection | Category é taxonomia estável; Collection é curadoria sazonal, ocasião ou campanha |
| Product | **ADAPT** Product/Variant | separar oferta vendável de receita, ingrediente e insumo |
| Pricing | **ADAPT** preço contextual | começar por variant + canal + vigência; acrescentar custo real e margem após perdas |
| Promotion | **ADAPT** conditions/actions | conjunto fechado de condições; prioridade e política de empilhamento explícitas |
| Customer | **ADAPT** grupos para segmentos | grupo não é permissão: corporativo, recorrente, cerimonial e varejo são contextos comerciais |
| Cart | **ADAPT** cart persistente | reservar apenas no checkout/hold curto; adicionar data, CEP e slot cedo para calcular promessa |
| Checkout | **ADAPT** saga | transação local para pedido/reserva/outbox e compensação para gateway/notificações |
| Inventory | **ADAPT** StockLocation/Warehouse | localização abaixo de tenant/filial; estoque de ingrediente e de item pronto são naturezas diferentes |
| Fulfillment | **ADAPT** fulfillment separado | dividir montagem, retirada, entrega própria e entrega por parceiro |
| Returns | **ADAPT** pós-venda | flores raramente retornam ao estoque; priorizar reentrega, crédito, refund e substituição auditada |
| Purchasing | **ADAPT** ERPNext | compras leves orientadas a necessidade, recebimento em lote e fornecedor; não contabilidade geral |
| APIs | **ADAPT** Admin/Store split | manter REST/OpenAPI e contratos distintos; BFF somente se uma tela provar necessidade |
| Plugins | **ADAPT** providers/strategies | contratos tipados para payment, notification, fiscal, geocoding e delivery em deploy-time |
| Observability | **ADAPT** timeline de workflow | correlação por tenant/order/payment/assembly/delivery e métricas de retry/DLQ |

## Adaptação essencial: disponibilidade não é `stock > 0`

**INFERENCE:** para uma floricultura, disponibilidade depende de data prometida, validade do lote, receita, substituições permitidas, capacidade de montagem e capacidade de entrega.

**RECOMMENDATION:** expor uma `AvailabilityQuote` com validade curta. A cotação deve informar `available`, `promise`, `price`, `substitutionRisk` e motivos; somente a confirmação gera reservas.

## Evidências de código

**Project:** Medusa  
**Path:** `packages/modules/{product,pricing,promotion,inventory,fulfillment}`  
**Concept:** módulos especializados  
**Evidence:** variant, preço, promoção, inventário e fulfillment são capacidades separadas.

**Project:** Vendure  
**Path:** `packages/core/src/entity/channel`; `entity/stock-level`; `config/order/default-stock-allocation-strategy.ts`  
**Concept:** contexto e alocação  
**Evidence:** channel atravessa preço/estoque e estratégia decide quando alocar.

**Project:** Saleor  
**Path:** `saleor/product/models.py`; `saleor/order/actions.py`; `saleor/warehouse/models.py`  
**Concept:** catálogo por canal e fulfillment  
**Evidence:** preço/listing é contextual e fulfillment liga linhas a stock/warehouse.

**Project:** ERPNext  
**Path:** `erpnext/buying/doctype/purchase_order`; `erpnext/stock/doctype/purchase_receipt`; `erpnext/accounts/doctype/pricing_rule`  
**Concept:** compra e pricing operacional  
**Evidence:** compra, recebimento e regras comerciais são documentos/capabilities explícitas.

**Project:** Floralist  
**Path:** `api/src/modules/delivery-zones`; `api/src/modules/custom-orders`; `api/src/modules/orders/schemas/order.schema.ts`; `api/src/modules/payments`  
**Concept:** pontos de extensão existentes  
**Evidence:** já há zonas, pedidos personalizados, data/janela de entrega, substituição e PIX; falta uni-los numa promessa operacional.
