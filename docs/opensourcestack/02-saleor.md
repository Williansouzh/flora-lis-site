# Saleor

## FACTS

### Checkout é entidade própria e contextualizada por canal

**Project:** Saleor  
**Path:** `/home/willian/Projects/open source stack/saleor/saleor/checkout/models.py:110-180`  
**Concept:** checkout  
**Evidence:** `Checkout` possui token UUID, referência a `Channel`, endereços de cobrança/entrega, método de frete, ponto de coleta e moeda. O checkout não é apenas uma lista transitória no cliente.

### Pagamento e transação são separados

**Project:** Saleor  
**Path:** `/home/willian/Projects/open source stack/saleor/saleor/payment/models.py:206-285` e `273-319`  
**Concept:** pagamento  
**Evidence:** há `TransactionEvent` com constraint de idempotência por `(transaction_id, idempotency_key)`; `Payment` documenta que vários métodos podem existir em um pedido e que cada método pode ter várias transações.

### Webhooks são configuráveis e filtráveis

**Project:** Saleor  
**Path:** `/home/willian/Projects/open source stack/saleor/saleor/webhook/models.py:18-75`  
**Concept:** integração  
**Evidence:** `Webhook` possui app, URL, ativo/inativo, segredo, query de assinatura, headers e filtros por canais; `WebhookEvent` registra o tipo de evento.

## INFERENCE

**Project:** Saleor  
**Path:** arquivos acima  
**Concept:** consistência financeira  
**Evidence:** a combinação de eventos idempotentes, múltiplas transações e estados de captura permite tratar callbacks repetidos e operações parciais sem sobrescrever o histórico do pagamento. Isso é uma inferência do modelo, não uma afirmação sobre todos os fluxos de runtime.

## RECOMMENDATION para o Floralist

**Project:** Floralist  
**Path:** `api/src` e `app/api`  
**Concept:** pagamentos e integrações  
**Evidence:** introduzir uma tabela/aggregate de eventos de pagamento com chave de idempotência e histórico de captura/estorno; processar webhooks por evento persistido. Manter o status do pedido como projeção derivada, não como único registro financeiro.
