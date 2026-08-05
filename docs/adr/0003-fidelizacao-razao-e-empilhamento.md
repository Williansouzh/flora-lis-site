# ADR 0003 — Fidelidade: razão append-only e teto de empilhamento

- Status: aceito
- Data: 2026-08-05

## Contexto

A proposta original de fidelização pedia pontos, cashback, níveis, cupons
automáticos e assinatura, todos somando benefícios no mesmo pedido. Duas
decisões da proposta não sobreviveriam ao contato com uma floricultura real:

1. **Saldo como campo mutável.** `CustomerWallet.cashback_balance` incrementado
   a cada evento não tem como provar de onde veio, não sobrevive a um webhook
   de pagamento repetido e não permite expirar por lote.
2. **Empilhamento livre.** Nível de 20% + cupom de 15% + cashback de 5% + frete
   grátis, sem teto, vende abaixo do custo. A margem bruta típica de uma
   floricultura não passa de 50%, e boa parte do catálogo é perecível.

## Decisão

**Cashback e pontos vivem num razão append-only** (`LoyaltyEntry`), nunca num
saldo editável. Cada crédito é um lote com `remaining` e `expiresAt`; o consumo
é FIFO **pelo vencimento**, para que o cliente nunca perca saldo que poderia ter
usado. Toda operação carrega uma `dedupeKey` derivada do fato que a originou
(`cashback:earn:<orderId>`), única por loja — retry da outbox, webhook duplicado
e duplo clique convergem para o mesmo saldo. O campo `*Balance` na conta é cache
escrito na mesma sessão do razão, e `reconcile()` recalcula pelo razão quando há
divergência.

**Existe um teto explícito de desconto**, em três camadas:

- `couponStackingMode` decide se cupom e nível somam. O padrão é `best_of`:
  vale o maior dos dois, nunca a soma.
- `maxTotalDiscountPercent` (padrão 30%) limita o desconto sobre a mercadoria,
  qualquer que seja a origem.
- `maxCashbackPercentOfOrder` (padrão 50%) limita quanto do pedido pode ser
  quitado com saldo. **Cashback não é desconto, é meio de pagamento** — por
  isso fica fora do teto de desconto e dentro do seu próprio, que também impede
  o total chegar a R$ 0,00 (Pix de valor zero é cobrança inválida).

A regra inteira vive em funções puras (`api/src/modules/loyalty/loyalty-policy.ts`),
sem Mongo e sem Nest, porque é a única regra do módulo que precisa ser lida por
quem não é da engenharia e a única que, errada, custa dinheiro em silêncio.

**A chave de identidade do comprador é o e-mail normalizado por loja**, não o
`customerId`. No Flora & Lis o login do comprador é opcional e a maior parte dos
pedidos nasce como convidado; amarrar a carteira à conta faria o cliente perder
saldo ao comprar sem logar. Em contrapartida, **resgatar exige sessão**: um
endpoint que devolvesse saldo por e-mail seria enumeração de clientes e, com o
resgate, gasto do saldo alheio.

**O acúmulo acontece na entrega, não no pagamento.** Creditar antes significaria
emitir passivo por pedido que ainda pode ser cancelado — e cada estorno desses
vira saldo já gasto que a loja não recupera.

## Consequências

- Todo crédito/débito passa por `LoyaltyLedgerService`; nenhum serviço escreve
  saldo diretamente. Ajuste manual do painel também é entrada de razão, com
  motivo obrigatório e registro de auditoria.
- O checkout ganhou um caminho condicional: com o programa desligado, o cálculo
  é byte a byte o de antes. É o que permite ligar o módulo numa base viva.
- A migração `0007` carimba todo pedido anterior como já acumulado. Sem isso, a
  primeira varredura emitiria cashback retroativo sobre o histórico inteiro.
- O programa fica no plano `pro` para cima (`allowLoyalty`): cashback é passivo
  financeiro, e uma loja no plano grátis não deveria emitir dívida em mercadoria
  sem ter relatórios e CRM para acompanhá-la.
