# Medusa

## FACTS

### Monorepo modular

**Project:** Medusa  
**Path:** `/home/willian/Projects/open source stack/medusa/package.json:4-19`  
**Concept:** arquitetura  
**Evidence:** os workspaces incluem `packages/modules/*`, `packages/plugins/*`, `packages/core/*`, CLI, admin, design system e integrações. O repositório também contém módulos separados para order, inventory, payment, fulfillment, promotion, pricing, region e workflow engine.

### Workflows são compostos de steps

**Project:** Medusa  
**Path:** `/home/willian/Projects/open source stack/medusa/packages/core/core-flows/src/order/steps/create-orders.ts:31-50`  
**Concept:** workflow e compensação  
**Evidence:** `createOrdersStep` chama o serviço de pedidos, retorna `StepResponse` com ids criados e define uma função de compensação que apaga os pedidos criados. No fluxo de refund, `refund-payment.ts:129-169` compõe queries e validação condicional dentro de `createWorkflow`.

### O domínio inclui operações pós-venda

**Project:** Medusa  
**Path:** `/home/willian/Projects/open source stack/medusa/packages/core/core-flows/src/order/steps` e `.../payment/workflows`  
**Concept:** entidades/workflows  
**Evidence:** existem steps para return, exchange, cancel fulfillment, order changes, refund e capture/authorize payment. Isso demonstra que o ciclo do pedido não termina na criação.

## INFERENCE

**Project:** Medusa  
**Path:** caminhos acima  
**Concept:** trade-off  
**Evidence:** a separação entre módulos permite trocar capacidades e executar fluxos complexos, mas aumenta custo de coordenação, contratos e testes de integração. A compensação explícita é especialmente valiosa quando uma operação altera mais de um módulo.

## RECOMMENDATION para o Floralist

**Project:** Floralist  
**Path:** `api/src`  
**Concept:** workflow operacional  
**Evidence:** para fechamento de caixa, baixa de estoque e confirmação de pagamento, definir steps transacionais e compensações antes de adicionar novos provedores. Não aplicar o padrão a CRUD simples: a recomendação é restrita a operações com efeitos parciais ou externos.
