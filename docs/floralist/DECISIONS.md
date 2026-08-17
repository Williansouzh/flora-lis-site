# Floralist — decisões arquiteturais e de produto

Status: **proposto para aprovação**. Este documento é a síntese normativa da pesquisa; detalhes estão em [ADOPT](./adopt.md), [ADAPT](./adapt.md), [AVOID](./avoid.md), [INVENT](./invent.md), [modelo de domínio](./domain-model.md) e [estratégia](./product-strategy.md).

## Princípio diretor

**RECOMMENDATION:** o Floralist será uma plataforma SaaS de comércio e operação floral orientada a data prometida. Não será um commerce genérico nem um ERP completo.

## Registro de decisões

| ID | Classe | Prioridade | Decisão |
|---|---|---:|---|
| D-001 | **ADAPT** | P0 | manter NestJS/Mongoose, módulos verticais, repositories e boundaries do ADR 0002 |
| D-002 | **ADOPT** | P0 | preservar `tenantId` como boundary; branch/channel/location ficam abaixo do tenant |
| D-003 | **ADOPT** | P0 | dar identidade estável, SKU e política própria a `SellableVariant` |
| D-004 | **INVENT** | P0 | separar `CompositionTemplate`, `RecipeLine` e `InventoryItem` de Product/Variant |
| D-005 | **ADOPT** | P0 | manter snapshots imutáveis de OrderItem e versões de preço/receita/promessa |
| D-006 | **ADOPT** | P0 | separar estados de Order, Payment, Production e Fulfillment |
| D-007 | **ADOPT** | P0 | usar comandos de transição com expected state, actor, reason e idempotency key |
| D-008 | **ADOPT** | P0 | persistir estado + outbox atomicamente; callbacks entram por inbox idempotente |
| D-009 | **ADOPT** | P0 | modelar PaymentIntent, PaymentTransaction e Refund fora de flags agregadas |
| D-010 | **ADAPT** | P0 | tratar PIX offline como iniciação; confirmação manual é auditada, provider é preferível |
| D-011 | **ADOPT** | P0 | tornar ledger/lotes/reservas a base reconciliável de estoque |
| D-012 | **AVOID** | P0 | não manter `Product.stock` e lotes como duas fontes independentes permanentes |
| D-013 | **INVENT** | P0 | criar `AvailabilityQuote` por data, receita, lote, montagem e entrega |
| D-014 | **INVENT** | P1 | criar AssemblyJob, material allocation/consumption, yield e WasteRecord |
| D-015 | **INVENT** | P1 | criar política de substituição e consentimento; nunca substituir silenciosamente |
| D-016 | **ADAPT** | P1 | separar Fulfillment/DeliveryTask do pedido e versionar DeliveryPromise |
| D-017 | **INVENT** | P1 | controlar slot, cutoff, capacidade e blackout para datas comemorativas |
| D-018 | **ADAPT** | P1 | evoluir custom order para briefing → quote versionado → aprovação → recipe/order |
| D-019 | **ADAPT** | P1 | usar Category como taxonomia e Collection como curadoria/ocasião/campanha |
| D-020 | **ADAPT** | P1 | limitar promoções a condições/ações fechadas, prioridade e stacking explícito |
| D-021 | **ADAPT** | P1 | WhatsApp será canal de conversa/handoff; catálogo, quote e order vivem no core |
| D-022 | **ADOPT** | P1 | notificações e webhooks terão templates/versionamento, attempts, retry e delivery log |
| D-023 | **INVENT** | P2 | compras leves: sugestão, fornecedor, purchase order e goods receipt por lote |
| D-024 | **ADOPT** | P1 | permissions por capability/action, testadas também com escopo de tenant/filial |
| D-025 | **ADOPT** | P1 | analytics por eventos/projections sem PII; margem inclui consumo e perda reais |
| D-026 | **AVOID** | contínua | não adotar GraphQL geral, plugin runtime, hooks globais ou ORM fora de repositories |
| D-027 | **AVOID** | contínua | não construir contabilidade/manufatura genérica nem copiar framework pesquisado |

## Consequências obrigatórias

### Catálogo e composição

**RECOMMENDATION:** Product continua editorial. Variant torna-se a unidade vendável. Receita floral é versionada e pode ter linhas obrigatórias, flexíveis e grupos de substituição. Insumo possui unidade própria (`stem`, `unit`, `bundle`, `meter`) e conversão explícita.

### Estoque

**RECOMMENDATION:** a migração deve ser incremental:

1. atribuir IDs a variants e criar InventoryItem/links;
2. criar projection `StockBalance` a partir dos movimentos/lotes;
3. reconciliar com `Product.stock` e bloquear divergências novas;
4. mover disponibilidade/reserva para o novo modelo;
5. retirar `Product.stock` da decisão operacional, mantendo compatibilidade de leitura por período limitado.

### Checkout e pagamento

**RECOMMENDATION:** o checkout segue `quote → validate → reserve → create order/payment/outbox → initialize payment`. Falha externa compensa/libera reserva. O código PIX não muda Payment para `PAID`; somente evento autenticado ou ação manual autorizada e auditada.

### Produção e entrega

**RECOMMENDATION:** pagamento/aceite libera planejamento; AssemblyJob aloca lotes e registra consumo/perda; Fulfillment recebe a promessa congelada. Material consumido é compensado por resolução/perda, não por rollback fictício.

### Datas comemorativas

**RECOMMENDATION:** cada tenant configura capacidade de montagem e entrega, cutoffs e blackouts. Collection/campanha pode definir janela de pré-venda. O sistema deve parar de vender quando qualquer gargalo tornar a promessa insegura.

## Critérios de aceitação arquitetural

- nenhuma operação crítica depende de evento somente em memória;
- retries produzem o mesmo resultado observável;
- toda transição inválida falha como erro de domínio;
- toda consulta tenant-scoped é protegida pelo boundary atual;
- saldo pode ser reconstruído/reconciliado por movimentos;
- pedido permanece legível sem consultar catálogo/receita atuais;
- integração remota não ocorre dentro da transação de banco;
- analytics não altera o caminho transacional nem recebe conteúdo sensível.

## Evidências que sustentam as decisões

**FACT:** Medusa demonstra workflows com compensação e módulos separados.

**Project:** Medusa  
**Path:** `packages/core/core-flows`; `packages/modules/*`  
**Concept:** workflow e boundaries  
**Evidence:** steps compensáveis coordenam cart/order/payment/inventory entre módulos.

**FACT:** Vendure demonstra lifecycle explícito e contexto comercial subordinado.

**Project:** Vendure  
**Path:** `packages/core/src/service/helpers/*-state-machine`; `packages/core/src/api/common/request-context.ts`  
**Concept:** estados e contexto  
**Evidence:** Order/Payment/Fulfillment/Refund possuem state machines e RequestContext carrega channel.

**FACT:** Saleor demonstra snapshots, estados financeiros separados e idempotência de transações.

**Project:** Saleor  
**Path:** `saleor/order/models.py`; `saleor/payment/models.py`  
**Concept:** histórico e payment events  
**Evidence:** OrderLine congela dados; Order tem eixos de status; TransactionEvent tem chave idempotente.

**FACT:** ERPNext demonstra compra, recebimento, ledger e cancelamento documental, mas também forte acoplamento ao framework.

**Project:** ERPNext  
**Path:** `erpnext/buying`; `erpnext/stock`; `erpnext/hooks.py`  
**Concept:** operação e trade-off  
**Evidence:** Purchase Order/Receipt e ledgers são explícitos; hooks e ORM Frappe permeiam o código.

**FACT:** o Floralist já possui as sementes de várias decisões, mas seu estoque/variant atual limita a próxima etapa.

**Project:** Floralist  
**Path:** `api/src/modules/products/schemas/product.schema.ts`; `api/src/modules/orders/schemas/order.schema.ts`; `api/src/modules/stock`; `api/src/modules/payments`; `api/src/modules/outbox`; `api/src/modules/delivery-zones`; `api/src/modules/custom-orders`  
**Concept:** baseline  
**Evidence:** há variant embutida/estoque compartilhado, snapshots e estados de pedido/pagamento/refund, lotes FEFO best-effort, PIX, outbox, zonas e custom orders.

## Decisão de produto final

**INFERENCE:** os projetos pesquisados resolvem commerce ou ERP horizontal; nenhum recorte observado combina receita floral, perecibilidade, montagem, substituição consentida e promessa por data.

**RECOMMENDATION:** essa combinação deve ser o núcleo diferenciador do Floralist. Funcionalidades horizontais só entram quando reforçarem confiabilidade da promessa, margem da floricultura ou conversão dos canais onde ela já vende.
