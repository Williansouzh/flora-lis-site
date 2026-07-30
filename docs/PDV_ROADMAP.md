# Roadmap do PDV (Ponto de Venda) — não fiscal

Plano para um **PDV de balcão** — a venda presencial na loja física, ao lado da
vitrine online que já existe. **Início não fiscal**: o PDV registra a venda,
baixa estoque, recebe o pagamento (inclusive **dinheiro**) e imprime o recibo
que já temos — sem emitir NF-e/NFC-e ainda. A emissão fiscal é um passo separado
(ver [`FISCAL_ROADMAP.md`](FISCAL_ROADMAP.md)); o PDV será o principal ponto de
emissão de NFC-e quando aquele módulo existir.

> A auditoria já apontava o PDV como o **módulo mais próximo** de fazer sentido
> (ver [`PACKAGING_ROADMAP.md`](PACKAGING_ROADMAP.md)): floricultura com loja
> física, não só online. Este documento detalha esse módulo.

## O que muda em relação ao checkout online

| | Checkout online (existe) | PDV de balcão (novo) |
|---|---|---|
| Quem opera | O comprador, sozinho | O atendente da loja |
| Entrega | Entrega ou retirada, com endereço/data | Venda no balcão (retirada imediata) |
| Pagamento | Pix / cartão (Mercado Pago), assíncrono | **Dinheiro (com troco)**, Pix, cartão na maquininha — confirmado na hora |
| Cliente | Cadastro/convidado | Em geral avulso ("consumidor") |
| Velocidade | Fluxo guiado | Rápido, poucos toques, touch/teclado |
| Documento | — | Recibo impresso (não fiscal) |

## Princípio: reusar, não recriar

O PDV é, no fundo, **outra forma de criar um pedido pago**. Ele reaproveita o
núcleo que já está pronto e testado:

| Reusa (já existe) | Adiciona (novo) |
|---|---|
| Schema/serviço de **pedido** | Campo `origin: online \| pdv` + operador + pagamentos do PDV |
| **Baixa de estoque** atômica (`recordSales`/`reverseSale`, transação) | — |
| **Recibo** `/admin/pedidos/[id]/recibo` | Variante de impressão **80mm** (bobina) |
| **RBAC** (`master`/`gerente`) | Papel `caixa` (opcional, fase 2) |
| **Devolução/substituição** (`order.resolutions`) | Botão de devolução no próprio PDV |
| **Métricas/dashboard** | Recorte por origem (PDV × online) e por operador |
| Geração de **BR Code Pix** | — |

## Fases

### Fase 1 — Venda no balcão (MVP) ✅ **implementado**
Tela `/admin/pdv`: busca/grade de produtos → comanda → pagamento → finaliza →
abre o recibo. Entrega o essencial reusando o pedido:

- Adicionar itens (busca por nome; variação/quantidade), ajustar quantidade,
  remover, **desconto no total**.
- **Formas de pagamento**: dinheiro (com cálculo de **troco**), Pix, cartão
  débito/crédito (**registrado**, não integrado). **Pagamento dividido**.
- Finalizar → `POST /orders/pos` cria um pedido `origin: pdv`,
  `deliveryMethod: retirada`, `paymentStatus: approved`, `status: entregue`,
  com débito de estoque **e** gravação no ledger na mesma transação (sem
  notificação — venda de balcão é silenciosa).
- Abre o **recibo** (variante de impressão 80mm) numa nova aba.
- Registra o **operador** (usuário logado) e as `payments[]` no pedido.

**Onde:** `PosSaleService` + `POST /orders/pos` (API); `/admin/pdv` +
`PdvTerminal` (web); recibo em `/admin/pedidos/[id]/recibo` (agora ciente de
origem PDV + `@page 80mm`). Cobertura: `pos-sale.service.spec.ts` (7 testes).

### Fase 2 — Caixa (controle de dinheiro) ✅ **implementado** (menos o papel `caixa`)
Onde mora a responsabilidade sobre o dinheiro físico:

- **Abertura de caixa** com fundo de troco; **sangria** (retirada) e
  **suprimento** (reforço); **fechamento** com contagem e **conferência**
  (esperado × contado × diferença). ✅
- Toda venda em dinheiro do PDV fica vinculada à sessão aberta
  (`Order.cashSessionId`); o **esperado** é derivado dessas vendas + movimentos,
  nunca digitado. ✅
- Relatório de **fechamentos recentes** por operador. ✅
- **Papel `caixa`** (operador de balcão sem acesso ao painel completo) ✅:
  `POS_ROLES` autoriza só PDV + Caixa + leitura de produtos + recibo; todo o
  resto do painel segue restrito a `ADMIN_ROLES` (o `caixa` recebe 403). Um
  `middleware.ts` mantém o operador nas telas permitidas; a nav mostra só PDV +
  Caixa; o `master` cria um usuário `caixa` pela tela de Equipe.

**Onde:** módulo `cash-sessions` (schema `CashSession` + `CashSessionsService`
com o cálculo do esperado a partir das vendas; controller `open/current/movement/
close` + relatório). Web: `/admin/caixa` + `CaixaPanel`, banner de status no
`/admin/pdv`. Cobertura: `cash-sessions.service.spec.ts` (5 testes). Um índice
único parcial garante **um caixa aberto por operador**.

### Fase 3 — Operação de varejo
- **SKU / código de barras** no produto + leitor (atua como teclado → busca por
  código).
- **Cliente rápido**: avulso ("consumidor") ou vincular a um cadastro existente.
- **Desconto por item** e por total, com permissão por papel.
- **Devolução no PDV** reusando `order.resolutions` (reembolso em dinheiro sai do
  caixa e entra na conferência).
- **Impressora térmica** 80mm (primeiro via impressão do navegador; depois
  ESC/POS + abertura de gaveta).
- **Resiliência de rede**: reenvio idempotente ao finalizar (chave de
  idempotência, que o pedido já suporta) para o balcão não perder venda em queda
  momentânea. Modo verdadeiramente offline (local-first) fica fora do MVP.

### Fase 4 — Ponte fiscal
Quando o módulo fiscal existir, o PDV passa a **emitir NFC-e** no ato da venda
(o varejo é o caso de uso principal da NFC-e). Contingência offline e
cancelamento na janela curta entram junto. Detalhe em
[`FISCAL_ROADMAP.md`](FISCAL_ROADMAP.md).

## Modelo de dados (concreto)

- **`Order`** (aditivos):
  - `origin: 'online' | 'pdv'` (default `online`, indexado) — separa relatórios.
  - `operatorId` — quem registrou a venda no PDV.
  - `payments: [{ method: 'dinheiro'|'pix'|'cartao_debito'|'cartao_credito'|'outro', amount }]`
    — suporta **split**; para dinheiro, guarda o valor recebido e o `changeDue`
    (troco). `paymentMethod` hoje é string livre, então é uma extensão natural.
  - `cashSessionId` — vínculo com a sessão de caixa (fase 2).
- **`CashSession`** (coleção nova, escopada por tenant):
  `{ tenantId, operatorId, openedAt, openingFloat, movements: [{type:'sangria'|'suprimento', amount, reason, at, by}], closedAt, countedCash, expectedCash, difference, status: 'open'|'closed' }`.
- **`Product`**: `sku` / `barcode` (opcional, único por loja) para o leitor.
- **Papéis**: acrescentar `caixa` a `ROLES` (fase 2).
- **Auditoria**: `pos.sale`, `cash.open`, `cash.close`, `cash.movement`,
  `pos.refund` — no mesmo padrão do `AuditService` atual.

## Pagamentos no balcão

- **Dinheiro** — informa valor recebido, sistema calcula o troco; entra na
  conferência de caixa.
- **Pix** — reusa o BR Code "copia e cola"/QR já gerado; confirmação manual do
  atendente (o comprovante aparece no app do banco).
- **Cartão** — passado na **maquininha da loja** e apenas **registrado** no
  pedido. Integração TEF/pinpad (confirmação automática) é grande e fica para
  depois, provavelmente junto do fiscal.
- **Dividido** — soma das formas tem que bater com o total.

## Relatórios

- Vendas por **origem** (PDV × online), por **operador** e por **forma de
  pagamento** — recorte novo sobre os pedidos, reusando o dashboard de métricas.
- **Conferência de caixa** por sessão/turno (esperado × contado × diferença).

## Multi-tenant & plano

Recurso **por loja**, candidato natural a **plano pago / add-on**: PDV é
capacidade de "loja física", coerente com a régua de empacotamento do
[`PACKAGING_ROADMAP.md`](PACKAGING_ROADMAP.md). O papel `caixa` respeita o mesmo
escopo de tenant do resto do sistema.

## Decisões a tomar (recomendações)

1. **Caixa no v1 ou v2?** → Recomendo **v2**. No v1, registrar forma de
   pagamento + troco já entrega venda no balcão; o controle de caixa completo
   vem logo depois.
2. **Papel `caixa` separado?** → **Sim, na fase 2** (operador de balcão sem
   acesso ao painel inteiro).
3. **Cartão integrado (TEF) ou registrado?** → **Registrado** no início
   (maquininha externa). TEF depois, com o fiscal.
4. **SKU/código de barras já?** → Adicionar o **campo agora** (barato), leitor
   quando houver demanda.
5. **Impressora** → **impressão do navegador** (layout 80mm) primeiro; ESC/POS +
   gaveta depois.

## Fora de escopo do v1 (explícito)

- Emissão fiscal (NFC-e) — ver `FISCAL_ROADMAP.md`.
- TEF/pinpad integrado.
- Operação **offline** de verdade (local-first) — o MVP exige conectividade, com
  reenvio idempotente para tolerar quedas curtas.
