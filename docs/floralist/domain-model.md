# Modelo de domínio recomendado

## Princípio

**RECOMMENDATION:** modelar o Floralist como uma plataforma de comércio floral orientada a promessa: vender implica conseguir precificar, compor, montar e entregar um produto perecível em uma data.

## Bounded contexts

| Contexto | Entidades principais | Responsabilidade |
|---|---|---|
| Tenancy & Access | `Tenant`, `Branch`, `SalesChannel`, `User`, `Role`, `Permission` | isolamento, plano e autorização |
| Catalog | `Product`, `SellableVariant`, `Category`, `Collection`, `Addon` | apresentação e unidade vendável |
| Floral Design | `CompositionTemplate`, `RecipeLine`, `SubstitutionPolicy`, `CustomDesignRequest`, `Quote` | definição artesanal e alternativas |
| Pricing | `Price`, `PriceList`, `Promotion`, `Coupon`, `Adjustment` | valor contextual e explicável |
| Inventory | `InventoryItem`, `StockLocation`, `StockLot`, `Reservation`, `StockMovement`, `WasteRecord` | saldo, perecibilidade e custeio |
| Procurement | `Supplier`, `PurchaseSuggestion`, `PurchaseOrder`, `GoodsReceipt` | reposição leve e recebimento por lote |
| Production | `AssemblyJob`, `MaterialAllocation`, `MaterialConsumption` | montagem, fila, yield e consumo |
| Sales | `Cart`, `Checkout`, `Order`, `OrderItem`, `OrderResolution` | intenção, confirmação e histórico |
| Payments | `PaymentIntent`, `PaymentTransaction`, `Refund` | fatos financeiros e reconciliação |
| Fulfillment | `DeliveryPromise`, `Fulfillment`, `DeliveryTask`, `Pickup`, `DeliveryZone`, `DeliverySlot` | execução e última milha |
| Customer & CRM | `Customer`, `Address`, `Occasion`, `Consent`, `ConversationRef` | relacionamento e preferências |
| Communications | `Notification`, `TemplateVersion`, `DeliveryAttempt`, `WebhookSubscription` | mensagens confiáveis por canal |
| Analytics | `DomainEvent`, projections de vendas/estoque/produção/entrega | leitura e decisão operacional |

## Distinções essenciais

### Product, Variant, Composition e InventoryItem

- `Product`: identidade editorial, SEO, imagens e narrativa.
- `SellableVariant`: unidade comprável com ID, SKU, atributos, preço e política de produção.
- `CompositionTemplate`: receita versionada de um produto composto.
- `InventoryItem`: material controlado: haste, folhagem, vaso, embalagem, fita, cartão ou item pronto.
- `RecipeLine`: quantidade/unidade, perda esperada, obrigatoriedade e grupo de substituição.

**Invariant — RECOMMENDATION:** OrderItem referencia o variant, mas congela nome, atributos, preço, custo estimado, versão da composição e promessa. Mudanças futuras não alteram o pedido.

### Estoque e disponibilidade

- `StockLot` é o fato perecível: recebimento, quantidade, custo, qualidade e validade comercial.
- `StockMovement` é append-only e explica toda mudança.
- `StockBalance` é projection reconciliável; não é uma segunda fonte independente.
- `Reservation` possui quantidade, lote opcional, owner, purpose, status e expiração.
- `AvailabilityQuote` é uma cotação temporária, não estoque reservado.

**Invariant — RECOMMENDATION:** nenhum saldo pode ficar negativo; toda saída confirmada aponta para movimento e, quando aplicável, consumo de lote. Reservas expiram idempotentemente.

### Estados independentes

```text
Order:       DRAFT → PLACED → CONFIRMED → COMPLETED | CANCELLED
Payment:     REQUIRES_ACTION → PENDING → AUTHORIZED/PAID → REFUNDED | FAILED
Production:  NOT_REQUIRED/PLANNED → ALLOCATED → ASSEMBLING → READY | BLOCKED
Fulfillment: UNASSIGNED → SCHEDULED → OUT_FOR_DELIVERY → DELIVERED | FAILED/CANCELLED
```

**RECOMMENDATION:** transições são comandos com `expectedState`, actor, reason e idempotency key. Estados derivados para UI podem ser projections; não substituem os eixos.

## Workflow de venda composta

```text
Cart + data + destino
  → AvailabilityQuote
  → Checkout valida preço/promoção/promessa
  → cria Order + PaymentIntent + reservas + outbox
  → pagamento confirmado
  → AssemblyJob aloca lotes por política floral
  → montagem consome materiais e registra perda
  → Fulfillment agenda/expede
  → entrega conclui pedido e dispara comunicação/analytics
```

Compensações: expirar/liberar reserva; cancelar intent; refund; desfazer alocação ainda não consumida. Material consumido não sofre “rollback”: gera resolução/perda.

## Regras florais

1. Uma substituição precisa respeitar política do template e consentimento do comprador.
2. Cor/estilo/volume podem ser invariantes mais importantes que espécie em produtos flexíveis.
3. Produto “exato” não permite substituição silenciosa.
4. Lote só é elegível se mantiver vida útil mínima após a data prometida.
5. Capacidade de montagem e entrega limita ATP, mesmo com material disponível.
6. Pedido personalizado só vira Order após orçamento versionado aceito.
7. Retorno físico de perecível não implica restock; requer inspeção explícita.

## Multi-tenancy e permissões

**RECOMMENDATION:** todas as entidades de negócio carregam `tenantId`; `branchId`, `channelId` e `stockLocationId` são escopos subordinados. Permissões usam capability/action (`inventory.adjust`, `order.refund`, `recipe.publish`, `delivery.dispatch`) e podem restringir filial.

## Evidência factual de partida

**Project:** Floralist  
**Path:** `api/src/modules/products/schemas/product.schema.ts`; `api/src/modules/orders/schemas/order.schema.ts`; `api/src/modules/stock/schemas`; `api/src/common/tenant-scope.plugin.ts`  
**Concept:** modelo atual  
**Evidence:** já existem Product/variant embutida, snapshots de OrderItem, eixos de pagamento/refund, resoluções, lotes/movimentos e tenant obrigatório.

**Project:** Vendure; Saleor; Medusa; ERPNext  
**Path:** caminhos registrados em `docs/domain/` e `docs/workflows/`  
**Concept:** padrões de referência  
**Evidence:** variant vendável, estados separados, reserva/ledger, fulfillment e lifecycle documental sustentam as partes genéricas; composição floral é uma invenção do Floralist.
