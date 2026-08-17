# Padrões de workflow entre projetos

## Modelos de lifecycle

| Projeto | Forma principal | Exemplo de fluxo comprovado |
|---|---|---|
| Medusa | Workflows compostos de steps e compensações | Cart → validações → Order pending → inventory/payment → cart completed |
| Saleor | Actions, mutations, tasks e eventos; múltiplos eixos de status | Checkout → Order; TransactionEvents → charge/refund; Order → Fulfillment |
| Vendure | State machines configuráveis + services transacionais | Created → payment/fulfillment states → Delivered/Cancelled |
| ERPNext | Lifecycle documental + hooks | Draft → Submit → efeitos em stock/GL → Cancel |

## Estado e transição

**FACT:** Vendure explicita máquinas para Order, Payment, Fulfillment e Refund; ERPNext usa docstatus mais status; Saleor separa Order/authorize/charge/fulfillment; Medusa usa status em models e workflows de operação.  
**Evidence:** arquivos `*-state-machine`, `erpnext` doctypes/hooks, enums Saleor e `OrderStatus`/workflows Medusa.

**INFERENCE:** o mesmo “pedido” pode ser entendido como vários eixos independentes: estado comercial, pagamento, estoque e execução logística.  
**Evidence:** Saleor mantém status independentes; Vendure tem state machines distintas; Medusa separa modules; ERPNext separa documentos.

## Validações e erros

- Medusa: `validate-cart`, `validate-variant-prices`, `confirm-inventory`, providers e steps; erro aborta workflow e pode disparar compensação.
- Saleor: problems/error codes de checkout/order/payment; falhas externas entram como TransactionEvents e webhooks.
- Vendure: `canTransition`, `onTransitionStart`, strategies e ErrorResult GraphQL; transição inválida não muda estado.
- ERPNext: `validate()` antes de submit; Frappe exceptions impedem a submissão; cancelamento tem validações contra documentos dependentes.

## Eventos

- Medusa: event bus e steps `emit-event`; workflows de payment são acionados por webhook/provider.
- Saleor: `OrderEvent`, `CustomerEvent`, payment transaction events e webhook event types.
- Vendure: EventBus publica state transition, order, payment, fulfillment, stock movement e refund events.
- ERPNext: hooks `doc_events`, métodos de lifecycle e scheduler; não foi encontrado um EventBus único equivalente no recorte.

## Transação, idempotência e rollback

| Aspecto | Evidência observada |
|---|---|
| Transação | Vendure envolve state save/hooks/event publish em transação; ERPNext usa transações do Frappe/document lifecycle; Medusa usa workflow engine, locks e compensations; Saleor usa constraints/actions e transações Django em pontos específicos. |
| Idempotência | Saleor tem unique `(transaction_id, idempotency_key)` e testes de eventos repetidos; Medusa usa lock no processamento de payment; Vendure testa não realocação em transição repetida; ERPNext usa documentos/consultas existentes, sem chave geral identificada. |
| Rollback | Medusa expõe compensação por `StepResponse`; Vendure rollback transacional de state/hooks; Saleor persiste operações posteriores de cancel/refund/return; ERPNext usa cancelamento/reversão documental e ledger. |
| Efeito externo | Medusa providers/webhooks; Saleor payment apps/webhooks; Vendure handlers/plugins; ERPNext intercompany, GL, stock ledger e jobs/hooks. |

## Estoque

**FACT:** os quatro separam, em algum nível, disponibilidade de execução da venda: Medusa reservation/inventory, Saleor Warehouse/Stock/FulfillmentLine, Vendure StockLevel + Allocation/Release/Sale, ERPNext SRE/Bin/Stock Ledger.  
**Evidence:** workflows e testes indicados nos documentos individuais.

**INFERENCE:** estoque não é apenas validação inicial: ele participa de cancelamento, fulfillment, return/refund e/ou compra/recebimento.  
**Evidence:** Medusa cancel/return steps, Saleor fulfillment actions, Vendure stock e2e, ERPNext reservation cancel/on_submit/on_cancel.

## Limites do reconhecimento

- Nem todos os workflows de Saleor são centralizados em arquivos com nome `workflow`; alguns seguem de mutations para actions/tasks.
- Product lifecycle aparece como CRUD/estratégia nos quatro, sem uma sequência única universal.
- Purchasing só foi encontrado como fluxo de primeira classe no ERPNext.
- Onde a implementação completa depende de provider/plugin/configuração, o documento registra o ponto de extensão e não inventa a sequência interna.
