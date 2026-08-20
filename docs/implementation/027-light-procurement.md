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

## Resultado da implementação

### Correção da base factual

A base factual deste incremento ("Floralist só tem restock manual") **estava errada** sobre o código atual. O módulo financeiro já tinha `Supplier`, `PurchaseOrder` com ciclo `draft → ordered → partially_received → received`, itens com quantidade pedida/recebida, custo e validade, recebimento parcial em `POST /finance/purchases/:id/receive` — e ainda contas a pagar a partir do plano de pagamento, que este incremento nem pedia.

A primeira versão desta implementação criou um módulo `procurement` paralelo, com `Supplier` e `PurchaseOrder` próprios. Foi **descartada** ao descobrir a duplicação: dois cadastros de fornecedor e dois pedidos de compra na mesma loja é pior do que qualquer lacuna que eles fechariam. O incremento foi reescrito sobre o que existe.

**FACT:** receber duas vezes deixou de duplicar o estoque.

**Project:** Floralist

**Path:** `api/src/modules/finance/schemas/goods-receipt.schema.ts`; `api/src/modules/finance/finance-purchase.service.ts`

**Concept:** `GoodsReceipt` idempotente

**Evidence:** `receive` não tinha chave de idempotência: **dois cliques em "Receber tudo" davam entrada no estoque duas vezes**, e o painel tem exatamente esse botão. Agora a conferência é um fato com chave única por loja; reenviar a mesma chave devolve a compra sem tocar no estoque. O recebido por item passou a ser **derivado** das conferências em vez de acumulado (`+=`), então repetir não soma de novo nem por outro caminho.

Decisões de implementação:

- cada linha é **reservada antes** da entrada no estoque (`claimed → applied`, com o id do movimento). Uma queda no meio do recebimento deixa a linha visivelmente pendente, em vez de transformar a próxima tentativa em entrada duplicada — o erro que ninguém percebe olhando o saldo;
- o custo do que **chegou** vale mais do que o combinado: `unitCost` na conferência sobrescreve o do pedido, e é ele que vira custo do lote;
- a conferência guarda quem recebeu e quando — a compra já sabia *quanto* havia chegado, mas não *quem conferiu*;
- `GET /finance/purchases/:id/receipts` mostra as conferências, e é onde uma linha reservada e não confirmada aparece.

**FACT:** a loja passa a ver o que precisa comprar, calculado na hora.

**Project:** Floralist

**Path:** `api/src/modules/finance/finance-purchase.service.ts`

**Concept:** sugestão determinística

**Evidence:** `GET /finance/purchases/suggestions` devolve, para cada produto no limite de alerta, quanto comprar para sair dele e cobrir o período (limite + cobertura − saldo, nunca menos que 1). **Não existe coleção de sugestões**: uma sugestão guardada fica errada na venda seguinte, e o valor está no cálculo, não na cópia. Por isso também não há evento `procurement.suggested` — nada aconteceu para ser anunciado.

**FACT:** a compra agora avisa o resto do sistema.

**Project:** Floralist

**Path:** `api/src/modules/finance/finance-purchase.service.ts`; `api/src/modules/outbox`

**Concept:** eventos de compra

**Evidence:** confirmar publica `purchase-order.sent`, cada conferência publica `goods.received` e completar publica `purchase-order.received` — entregues pelo webhook por assinatura do incremento 023. Publicar é observabilidade e **nunca desfaz** um recebimento já aplicado.

### Limites preservados

- nenhuma entidade nova de compras: fornecedor e pedido continuam sendo os do financeiro;
- receber continua usando a **mesma reposição** da tela de estoque (`StockService.restock`), então lote, movimento, custo e saldo saem idênticos aos de uma entrada manual — procurement não inventou um segundo caminho para o estoque;
- não há cancelamento de compra (a rota nunca existiu) e por isso não há evento de cancelamento: registrar um tipo que ninguém emite é contrato morto;
- prazo de entrega por fornecedor (`leadTimeDays`) **não** foi adicionado: a sugestão atual não o usa, e campo que não entra em conta nenhuma é promessa vazia;
- imposto, nota de entrada e aprovação em níveis seguem fora (D-027).

### Verificação

- serviço: conferência registrada com custo congelado, parcial e completa mudam o estado, **reenviar a mesma chave não chama o estoque de novo** (uma criação, uma entrada, recebido derivado), custo do que chegou sobrepõe o combinado, quantidade acima do pedido é recusada antes de tocar no estoque, compra em rascunho não recebe, e a sugestão calcula limite + cobertura − saldo (nunca zero);
- migration reexecutada: compras existentes preservadas com o `receivedQuantity` que tinham, **nenhuma conferência retroativa inventada** (não há como saber quem conferiu o que já entrou), chave única por loja e a mesma chave livre em outra loja;
- e2e com replica set: sugestão a partir do estoque baixo; conferência parcial dá entrada com lote e custo do que chegou; **repetir a conferência não mexe no saldo**; receber acima do pedido é 400; a última conferência fecha a compra em `received` com 10 de 10; as duas conferências aparecem com todas as linhas `applied` e com movimento; conferência sem chave é 400; rotas exigem autenticação;
- painel: o botão "Receber tudo" passou a mandar uma chave derivada do que está pendente — dois cliques são a mesma conferência;
- container: migration aplicada, índices no lugar, zero conferências e zero compras nesta base, rota protegida.

### Rollout e rollback

- executar `0033-light-procurement` antes de subir a aplicação nova;
- **quebra de contrato deliberada**: `POST /finance/purchases/:id/receive` passou a exigir `idempotencyKey`. Sem ela a chamada é recusada, e é isso que se quer — a versão antiga do painel duplicava estoque em silêncio. Publicar API e painel juntos;
- rollback da aplicação volta ao recebimento sem chave (e ao risco de duplicar); as conferências gravadas continuam legíveis;
- acompanhar linhas `claimed` sem `movementId`: cada uma é um recebimento que caiu no meio e precisa de conferência humana.
