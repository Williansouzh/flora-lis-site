# 028 — Cutover e desativação de Product.stock

**Natureza:** RECOMMENDATION · **Decisões:** D-011, D-012

## Objetivo e problema

Tornar StockBalance/ledger/lotes a fonte operacional e remover a dualidade permanente, com rollback seguro.

## Impacto

- **Domínio:** Catalog, Inventory, Sales.
- **Entidades:** `Product` (campo legado), `StockBalance`, `StockLot`, `StockMovement`.
- **Banco:** parar writes em Product.stock; manter projection de compatibilidade temporária; depois remover campo/índices em migration separada.
- **APIs:** products retornam `availability` via query service; endpoints `/stock` operam InventoryItem; versionar contratos incompatíveis.
- **Eventos:** `inventory.source-of-truth.switched`, alertas de divergence/cutover rollback.

## Migration

Pré-condições mensuráveis: reconciliação sem divergências por janela definida, todos os products vinculados, consumidores inventariados. Rollout por tenant com kill switch; remoção física somente após estabilização.

## Riscos, dependências e testes

- **Riscos:** oversell, consumidor oculto do campo, rollback impossível.
- **Dependências:** 001, 002, 010-013, 011 obrigatoriamente verde; 017 migrado.
- **Testes:** shadow reads; canary; carga/concorrência; rollback; API compatibility; invariantes; relatório zero-divergence.

## Ordem de implementação

1. inventariar reads/writes. 2. shadow compare. 3. bloquear writes legados. 4. canário tenant. 5. rollout. 6. deprecar resposta. 7. remover campo em release posterior.

## Base factual

**FACT:** baseline comprovada no código atual.

**Project:** Floralist  
**Path:** `api/src/modules/products/schemas/product.schema.ts`; `api/src/modules/stock`  
**Concept:** fonte de verdade atual  
**Evidence:** Product.stock é declarado saldo atômico e lotes são best-effort; o cutover encerra essa arquitetura sem big bang.

## Resultado da implementação

**FACT:** existe um único lugar onde a venda decide se há estoque.

**Project:** Floralist

**Path:** `api/src/modules/stock/inventory-source.service.ts`; `api/src/modules/orders/checkout.service.ts`; `api/src/modules/orders/pos-sale.service.ts`

**Concept:** adaptador da fonte de verdade

**Evidence:** checkout e PDV deixaram de chamar `products.decrementStock` direto e passam pelo adaptador. Com a loja em `product` — o padrão de todas — o comportamento é **idêntico ao de antes**: o compare-and-swap no campo legado recusa a venda. Com a loja em `balance`, o campo vira espelho sem guarda e quem recusa é a **reserva** que o checkout já criava desde o incremento 013, e que o `recordSales` já sabia transformar em saída sem aplicar o delta duas vezes.

O adaptador existe justamente por isso: "parar de escrever em `Product.stock`" só é verificável quando há um lugar só onde isso acontece no caminho de venda. Antes, eram quatro chamadas espalhadas.

Decisões de implementação:

- em `balance`, o PDV também reserva (a venda de balcão não reservava): é a reserva que enxerga o disponível real, com as reservas de outros pedidos já descontadas. Com a flag desligada, o PDV segue exatamente como estava;
- o espelho é um `$inc` **sem guarda** (`mirrorStock`): recusar ali deixaria o campo mentindo enquanto o saldo projetado já decidiu a venda. Ele existe para os consumidores antigos — vitrine, feeds, PDV e painel — continuarem coerentes durante a transição;
- a reserva recusada só derruba a venda quando a projeção manda. No legado ela continua sendo proteção de janela, e falhar nela nunca derrubou uma venda.

**FACT:** o portão do cutover é medido, não declarado.

**Project:** Floralist

**Path:** `api/src/modules/stock/inventory-source.service.ts`; `api/src/modules/stock/stock-reconciliation.repository.ts`

**Concept:** `readiness()` como pré-condição executável

**Evidence:** `GET /inventory-source` responde a fonte vigente e as pendências. A conferência de estoque (incremento 011) já comparava `Product.stock` com o saldo projetado e registrava a diferença como `legacy_stock`; aqui essa medição **vira o portão**: sem conferência concluída, com divergência aberta ou com produto sem saldo projetado, `PUT /inventory-source {"source":"balance"}` responde 409 com o motivo. O gate do roadmap ("zero divergência não explicada") deixou de depender de alguém lembrar de olhar.

Voltar para `product` **nunca** é bloqueado — é o rollback, e rollback com pré-condição não é rollback.

**FACT:** a disponibilidade tem contrato próprio, e ele não finge zero.

**Project:** Floralist

**Path:** `api/src/modules/stock/inventory-source.controller.ts`

**Concept:** `GET /inventory-source/availability`

**Evidence:** devolve `onHand`, `reserved`, `available` e **de onde veio o número**. Produto sem projeção responde pelo campo legado marcado como `source: 'product'`: dizer "zero" porque a projeção ainda não existe esconderia estoque que existe — e esse é o erro que faria a loja parar de vender no dia do cutover.

**FACT:** ninguém foi trocado, e o campo legado não foi removido.

**Project:** Floralist

**Path:** `api/src/database/migrations/0034-inventory-source-cutover.ts`

**Concept:** declaração explícita + kill switch

**Evidence:** a migration escreve `inventorySourceOfTruth: 'product'` em todas as lojas — comportamento inalterado — e preserva quem já tiver escolhido `balance`. A remoção física de `Product.stock` **não acontece aqui**: enquanto vitrine, feeds, PDV e painel lerem o campo, apagá-lo seria trocar a fonte e derrubar os consumidores no mesmo deploy.

### O que este incremento deliberadamente NÃO faz

A ordem de implementação do incremento vai até "remover o campo em release posterior". Foram entregues os passos **1 a 3** (inventariar, comparar, adaptador com escrita legada centralizada e chaveável) mais o portão automático. Os passos seguintes são **operação**, não código:

- **canário e rollout por loja** dependem de alguém escolher a loja, acompanhar e decidir — a ferramenta (`PUT /inventory-source`) está pronta e é por loja;
- **depreciar a resposta e remover o campo** exigem migrar os consumidores que hoje leem `product.stock` (vitrine, `feed/meta.csv`, `feed/google-merchant.xml`, PDV, tabela do painel, upsell do checkout) para `availability`. Enquanto eles não migrarem, remover o campo quebra a loja;
- nenhuma loja foi trocada nesta entrega, e o inventário de consumidores acima é o trabalho restante antes do passo 6.

### Passo 6 — consumidores migrados para `availability`

**FACT:** a resposta do produto passou a dizer quanto dá para vender.

**Project:** Floralist

**Path:** `api/src/modules/products/product-availability.service.ts`; `lib/product-availability.ts`

**Concept:** `availability` no contrato do produto

**Evidence:** listagem, listagem do painel e detalhe do produto passaram a devolver `availability` (`onHand`, `reserved`, `available` e a **origem** do número). Enquanto a loja está no campo legado — o padrão de todas —, a disponibilidade é derivada dele **sem consulta nenhuma**: o cutover não pode custar uma query a mais por produto para quem sequer trocou. Com a projeção mandando, a página inteira é resolvida em **duas** consultas (itens e saldos), nunca uma por produto, e saldos do mesmo produto em locais diferentes são somados — a loja vende do que tem, não de um depósito.

Os sete consumidores que decidiam "esgotado" pelo campo legado passaram a usar `availableOf`/`isSoldOut`: página do produto (incluindo o JSON-LD), feed do Meta, feed do Google Merchant, upsell do PDV, catálogo do PDV, upsell do checkout, seleção de produto nas configurações e a tabela do painel (contagem e alerta de estoque baixo). O helper **cai no campo legado** quando `availability` não vem: deploy fora de ordem ou produto sem projeção não pode fazer a vitrine mostrar tudo esgotado.

`Product.stock` continua na resposta durante a transição — remover o campo agora quebraria qualquer cliente que ainda não subiu.

### Correção do portão

A primeira versão de `readiness()` contava "produtos sem saldo projetado" via `StockBalance.productId` — campo que **não existe**: a projeção é por item de inventário e local, e o vínculo com o produto vive no `sourceKey` do item (`legacy-product:{id}`). O efeito era o portão contar todo produto com saldo como pendente (91 na base local), o que o deixava permanentemente fechado — falha segura, mas inútil. A contagem passou a seguir o caminho real (produto → item → saldo) e, conferida contra o banco do container, mostra **50 produtos com saldo, 50 cobertos, 0 sem projeção**.

### Verificação

- adaptador: no legado o débito é o compare-and-swap do campo e sem saldo a venda é recusada como sempre; com a projeção mandando o campo é só espelho e o débito não passa por guarda; a reserva recusada derruba a venda **apenas** quando a projeção manda; a disponibilidade vem da projeção quando existe e do campo legado quando não;
- portão: sem conferência concluída fica bloqueado, divergência com o campo legado bloqueia com o número na mensagem, produto sem saldo projetado também bloqueia, conferência limpa libera e publica `inventory.source-of-truth.switched`, voltar para o legado nunca é bloqueado e trocar para a fonte vigente não faz nada;
- checkout e PDV: as 40 asserções existentes seguem válidas com o débito pelo adaptador, incluindo a que verifica que ele carrega a sessão da transação;
- migration reexecutada: todas as lojas declaradas em `product`, quem já escolheu `balance` **não** é revertido, e nenhum `Product.stock` é apagado;
- e2e com replica set: a loja começa em `product`; a troca respeita o portão (409 com pendência, ida e volta quando limpo); a disponibilidade responde pela projeção com o campo como reserva; as rotas exigem autenticação;
- disponibilidade: no legado deriva do produto **sem consultar saldo**, com a projeção responde saldo e reservado, soma os locais, cai no campo legado quando o produto não tem projeção, página vazia não consulta nada e uma página inteira custa duas consultas;
- helper da vitrine: prefere a disponibilidade da API, cai no campo legado quando ela não vem, e trata `available: 0` como esgotado em vez de ausência;
- container: migration aplicada, **6 lojas em `product`, nenhuma em `balance`**; a listagem devolve `availability` com `source: 'product'`; vitrine e os dois feeds respondem 200 com a disponibilidade correta (50 `in_stock`, 1 `out_of_stock`); cobertura da projeção conferida no banco real: 50 de 50 produtos.

### Rollout e rollback

- executar `0034-inventory-source-cutover` antes de subir a aplicação nova; nada muda de comportamento ao aplicar;
- antes de trocar qualquer loja: rodar a conferência de estoque e confirmar `GET /inventory-source` com `ready: true`;
- trocar **uma** loja (canário), acompanhar por uma janela acordada `inventory.discrepancy.detected`, `inventory.allocation.failed` e a taxa de 409 no checkout;
- rollback: `PUT /inventory-source {"source":"product"}` naquela loja. O espelho seguiu sendo escrito o tempo todo, então o campo legado continua correto e nenhum fato de estoque é apagado;
- só depois de estabilizar, migrar os consumidores de `product.stock` para `availability` — e a remoção do campo fica para uma release posterior, com migração própria.

### Dívida registrada

Dois testes e2e dependiam de **drenar a fila da outbox inteira** para valer, e passaram a falhar à medida que os incrementos anteriores encheram a fila do cenário compartilhado. Não era regressão de produto: o teste do log de notificações passou a processar **o evento do próprio pedido**, e o da reconstrução analítica passou a conferir contra a coleção de pedidos (a autoridade) em vez de contra o que a fila conseguiu processar. Teste que depende do vizinho esvaziar a fila é teste que quebra sozinho no próximo incremento.
